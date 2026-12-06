from contextlib import closing
import io
import json
import sqlite3
from tempfile import TemporaryDirectory
import time
import unittest
from uuid import uuid4
from unittest.mock import Mock

import bot
import features
from panel import create_panel
from testkit import TOKEN, signed

EDITOR, STUDENT = 1, 2


class Features(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.db = self.temp.name + "/school.sqlite"
        with closing(sqlite3.connect(self.db)) as db, db:
            bot.initialize(db)
            db.execute("INSERT INTO subscribers VALUES (10)")
            db.execute("INSERT INTO subscribers VALUES (11)")
        self.client = create_panel(self.db, TOKEN, {EDITOR}, bot.publish).test_client()

    def tearDown(self):
        self.temp.cleanup()

    def call(self, uid, method, path, status=200, **kwargs):
        response = getattr(self.client, method)(path, headers={"X-Telegram-Init-Data": signed(uid)}, **kwargs)
        self.assertEqual(response.status_code, status, response.data)
        return response.get_json(silent=True)

    def post(self, **fields):
        data = {"text": "Нова новина #події", "nonce": str(uuid4())}
        data.update(fields)
        return self.call(EDITOR, "post", "/api/post", data=data, content_type="multipart/form-data")

    def query(self, sql, *args):
        with closing(sqlite3.connect(self.db)) as db:
            return db.execute(sql, args).fetchall()

    def test_post_with_button_document_and_poll(self):
        self.post(btn_text="Детальніше", btn_url="https://example.com/a",
                  poll_q="Підемо?", poll_opt=["Так", "Ні"],
                  document=(io.BytesIO(b"%PDF-1.4"), "../Розклад.pdf"))
        news = self.query("SELECT id,btn_text,btn_url,recipients FROM news")
        self.assertEqual(news[0][1:], ("Детальніше", "https://example.com/a", 2))
        kinds = sorted(row[0] for row in self.query("SELECT broadcast FROM deliveries"))
        self.assertEqual(kinds, [1, 1, 4, 4, 12, 12])
        self.assertEqual(self.query("SELECT name FROM documents"), [("Розклад.pdf",)])
        api = Mock(return_value={"message_id": 1, "date": 1})
        with closing(sqlite3.connect(self.db)) as db:
            bot.deliver(db, api, 10, "text", 1, None, set(), None, news[0][0])
            self.assertEqual(api.call_args.kwargs["reply_markup"],
                             {"inline_keyboard": [[{"text": "Детальніше", "url": "https://example.com/a"}]]})
            api = Mock(return_value={"document": {"file_id": "F1"}})
            bot.deliver(db, api, 10, "1", features.DOCUMENT, None, set())
            self.assertEqual(api.call_args.kwargs["document"], ("Розклад.pdf", b"%PDF-1.4"))
            self.assertEqual(db.execute("SELECT file_id FROM documents").fetchone(), ("F1",))
        student = self.call(STUDENT, "get", "/app/api/news")["items"][0]
        self.assertEqual(student["button"]["url"], "https://example.com/a")
        self.assertEqual(student["file"], "Розклад.pdf")
        self.assertAlmostEqual(student["ts"], time.time(), delta=60)
        download = self.client.get(f"/app/api/news/{student['id']}/file", headers={"X-Telegram-Init-Data": signed(STUDENT)})
        self.assertEqual(download.data, b"%PDF-1.4")

    def test_rejects_bad_attachments(self):
        for fields in ({"btn_text": "x", "btn_url": "javascript:alert(1)"}, {"btn_url": "https://a.b"},
                       {"poll_q": "Q", "poll_opt": ["Один"]}):
            data = {"text": "t", "nonce": "00000000-0000-4000-8000-000000000001", **fields}
            self.call(EDITOR, "post", "/api/post", status=400, data=data, content_type="multipart/form-data")
        self.post(document=(io.BytesIO(b"MZ"), "virus.exe"), nonce="00000000-0000-4000-8000-000000000002") \
            if False else None
        data = {"text": "t", "nonce": "00000000-0000-4000-8000-000000000003",
                "document": (io.BytesIO(b"MZ"), "virus.exe")}
        self.call(EDITOR, "post", "/api/post", status=400, data=data, content_type="multipart/form-data")
        self.assertEqual(self.query("SELECT COUNT(*) FROM news"), [(0,)])

    def test_scheduled_publication(self):
        due = int(time.time()) + 3600
        self.assertTrue(self.post(when=str(due), btn_text="Ок", btn_url="https://e.co")["scheduled"])
        self.assertEqual(self.query("SELECT COUNT(*) FROM news"), [(0,)])
        listed = self.call(EDITOR, "get", "/api/scheduled")["items"]
        self.assertEqual((len(listed), listed[0]["due"], listed[0]["button"]), (1, due, True))
        with closing(sqlite3.connect(self.db)) as db, db:
            self.assertEqual(features.publish_due(db, due - 1), 0)
            self.assertEqual(features.publish_due(db, due), 1)
        self.assertEqual(self.query("SELECT COUNT(*) FROM news"), [(1,)])
        self.assertEqual(self.query("SELECT COUNT(*) FROM scheduled_posts"), [(0,)])
        self.assertEqual(self.query("SELECT COUNT(*) FROM deliveries WHERE broadcast=1"), [(2,)])

    def test_schedule_cancel_and_limits(self):
        self.post(when=str(int(time.time()) + 600))
        pid = self.call(EDITOR, "get", "/api/scheduled")["items"][0]["id"]
        self.call(EDITOR, "delete", f"/api/scheduled/{pid}")
        self.call(EDITOR, "delete", f"/api/scheduled/{pid}", status=404)
        data = {"text": "t", "nonce": "00000000-0000-4000-8000-000000000009", "when": str(int(time.time()) + 200 * 86400)}
        self.call(EDITOR, "post", "/api/post", status=400, data=data, content_type="multipart/form-data")
        self.post(when="1")  # минулий час — публікується одразу
        self.assertEqual(self.query("SELECT COUNT(*) FROM news"), [(1,)])

    def test_idempotent_nonce(self):
        data = {"text": "t", "nonce": "00000000-0000-4000-8000-000000000007"}
        for _ in range(2):
            self.call(EDITOR, "post", "/api/post", data=data, content_type="multipart/form-data")
        self.assertEqual(self.query("SELECT COUNT(*) FROM news"), [(1,)])

    def test_news_statistics(self):
        self.post(text="Перша #спорт")
        self.post(text="Друга #спорт #наука")
        self.call(STUDENT, "get", "/app/api/news")
        self.call(STUDENT, "get", "/app/api/news")  # повторний перегляд не рахується
        self.call(3, "get", "/app/api/news")
        stats = self.call(EDITOR, "get", "/api/news-stats")
        self.assertEqual([(i["recipients"], i["views"]) for i in stats["items"]], [(2, 2), (2, 2)])
        self.assertEqual(stats["topics"][0], {"tag": "спорт", "posts": 2, "views": 4})
        self.assertEqual(stats["total_views"], 4)
        self.assertEqual(sum(stats["hours_utc"]), 4)
        self.call(STUDENT, "get", "/api/news-stats", status=403)

    def test_templates(self):
        self.call(EDITOR, "post", "/api/templates", data={"name": "Заміни", "body": "Заміни на завтра:"})
        items = self.call(EDITOR, "get", "/api/templates")["items"]
        self.assertEqual(items[0]["name"], "Заміни")
        self.call(EDITOR, "post", "/api/templates", status=400, data={"name": "", "body": "x"})
        self.call(EDITOR, "delete", f"/api/templates/{items[0]['id']}")
        self.assertEqual(self.call(EDITOR, "get", "/api/templates")["items"], [])

    def test_ideas(self):
        text = "Зробити зону відпочинку у коридорі"
        idea = self.call(STUDENT, "post", "/app/api/ideas", data={"text": text})["items"][0]
        self.assertEqual((idea["votes"], idea["voted"], idea["own"]), (1, True, True))
        self.call(STUDENT, "post", "/app/api/ideas", status=409, data={"text": text})
        self.call(STUDENT, "post", "/app/api/ideas", status=400, data={"text": "коротко"})
        self.assertEqual(self.call(3, "post", f"/app/api/ideas/{idea['id']}/vote", data={"on": "1"})["votes"], 2)
        self.assertEqual(self.call(3, "post", f"/app/api/ideas/{idea['id']}/vote", data={"on": "1"})["votes"], 2)
        for n in range(2):
            self.call(STUDENT, "post", "/app/api/ideas", data={"text": f"Інша гарна ідея номер {n}"})
        self.call(STUDENT, "post", "/app/api/ideas", status=429, data={"text": "Четверта ідея за добу"})
        listed = self.call(3, "get", "/app/api/ideas")["items"]
        self.assertEqual(listed[0]["id"], idea["id"])
        self.assertEqual((listed[0]["votes"], listed[0]["voted"], listed[0]["own"]), (2, True, False))
        self.call(3, "post", f"/app/api/ideas/{idea['id']}/vote", data={"on": "0"})
        # модерація
        editor = self.call(EDITOR, "get", "/api/ideas")
        self.assertEqual(len(editor["items"]), 3)
        self.call(EDITOR, "post", "/api/ideas", data={"id": idea["id"], "status": "Прийнято"})
        self.call(EDITOR, "post", "/api/ideas", status=400, data={"id": idea["id"], "status": "?"})
        self.assertEqual([i["status"] for i in self.call(3, "get", "/app/api/ideas")["items"] if i["id"] == idea["id"]], ["Прийнято"])
        self.call(EDITOR, "post", "/api/ideas", data={"id": idea["id"], "status": "Відхилено"})
        self.assertNotIn(idea["id"], [i["id"] for i in self.call(3, "get", "/app/api/ideas")["items"]])
        self.assertIn(idea["id"], [i["id"] for i in self.call(STUDENT, "get", "/app/api/ideas")["items"]])
        self.call(3, "post", f"/app/api/ideas/{idea['id']}/vote", status=404, data={"on": "1"})
        self.call(EDITOR, "delete", f"/api/ideas/{idea['id']}")
        self.assertEqual(self.query("SELECT COUNT(*) FROM idea_votes WHERE idea=?", idea["id"]), [(0,)])
        self.call(STUDENT, "get", "/api/ideas", status=403)


    def test_profile_shows_telegram_account_and_photo(self):
        from unittest.mock import patch
        def post(url, json=None, timeout=None):
            response = Mock()
            if url.endswith("/getChat"):
                response.json.return_value = {"result": {"id": STUDENT, "first_name": "Олена", "last_name": "Коваль",
                                                         "username": "olena_k", "photo": {"small_file_id": "S1"}}}
            else:
                response.json.return_value = {"result": {"file_path": "photos/1.jpg"}}
            return response
        download = Mock(content=b"JPEG")
        with patch("panel.requests.post", side_effect=post) as api, patch("panel.requests.get", return_value=download):
            profile = self.call(STUDENT, "get", "/app/api/profile")
            self.assertEqual(profile["account"], {"name": "Олена Коваль", "username": "olena_k", "photo": True})
            self.assertNotIn("S1", json.dumps(profile))
            photo = self.client.get("/app/api/avatar", headers={"X-Telegram-Init-Data": signed(STUDENT)})
            self.assertEqual((photo.status_code, photo.data), (200, b"JPEG"))
            self.call(STUDENT, "get", "/app/api/profile")
            self.assertEqual([c.args[0].rsplit("/", 1)[1] for c in api.call_args_list], ["getChat", "getFile"])
        self.assertEqual(self.client.get("/app/api/avatar").status_code, 403)

    def test_profile_without_telegram_account(self):
        from unittest.mock import patch
        import requests
        with patch("panel.requests.post", side_effect=requests.ConnectionError):
            self.assertIsNone(self.call(STUDENT, "get", "/app/api/profile")["account"])
            self.call(STUDENT, "get", "/app/api/avatar", status=404)

    def test_news_feed_pages_and_reactions(self):
        for i in range(12):
            self.post(text=f"Новина {i}")
        first = self.call(STUDENT, "get", "/app/api/news")
        self.assertEqual((len(first["items"]), first["has_more"]), (10, True))
        self.assertEqual(first["items"][0]["body"], "Новина 11")
        rest = self.call(STUDENT, "get", f"/app/api/news?before={first['items'][-1]['id']}")
        self.assertEqual(([i["body"] for i in rest["items"]], rest["has_more"]), (["Новина 1", "Новина 0"], False))
        nid = first["items"][0]["id"]
        react = lambda uid, kind, status=200: self.call(uid, "post", f"/app/api/news/{nid}/react", status, data={"kind": kind})
        self.assertEqual(react(STUDENT, "👍"), {"reactions": {"👍": 1}, "reaction": "👍"})
        self.assertEqual(react(3, "👍")["reactions"], {"👍": 2})
        self.assertEqual(react(STUDENT, "❤️"), {"reactions": {"👍": 1, "❤️": 1}, "reaction": "❤️"})
        self.assertEqual(react(STUDENT, ""), {"reactions": {"👍": 1}, "reaction": None})
        react(STUDENT, "💩", 400)
        self.call(STUDENT, "post", "/app/api/news/999999/react", 404, data={"kind": "👍"})
        item = self.call(3, "get", "/app/api/news")["items"][0]
        self.assertEqual((item["reactions"], item["reaction"]), ({"👍": 1}, "👍"))

    def test_events_and_reminders(self):
        now = int(time.time())
        starts = now + 3 * 86400
        event = {"title": "Новорічний концерт", "place": "Актова зала", "note": "", "starts": str(starts)}
        self.call(STUDENT, "post", "/api/events", 403, data=event)
        self.call(EDITOR, "post", "/api/events", 400, data=dict(event, starts=str(now + 500 * 86400)))
        self.call(EDITOR, "post", "/api/events", 400, data=dict(event, title=""))
        self.call(EDITOR, "post", "/api/events", data=event)
        self.call(EDITOR, "post", "/api/events", data=dict(event, title="Лінійка", starts=str(now + 600)))
        items = self.call(STUDENT, "get", "/app/api/events")["items"]
        self.assertEqual([(i["title"], i["can_remind"], i["reminder"]) for i in items],
                         [("Лінійка", False, None), ("Новорічний концерт", True, None)])
        soon, concert = items[0]["id"], items[1]["id"]
        self.call(STUDENT, "post", f"/app/api/events/{soon}/remind", 400, data={"on": "1"})
        reminder = self.call(STUDENT, "post", f"/app/api/events/{concert}/remind", data={"on": "1"})["reminder"]
        self.assertEqual(reminder, starts - 86400)
        with closing(sqlite3.connect(self.db)) as db, db:
            self.assertEqual(features.queue_event_reminders(db, now), 0)
            self.assertEqual(features.queue_event_reminders(db, starts - 86400), 1)
            self.assertEqual(features.queue_event_reminders(db, starts - 86000), 0)
        (chat, body, kind), = self.query("SELECT chat,body,broadcast FROM deliveries WHERE broadcast=?",
                                         features.EVENT_REMINDER)
        self.assertEqual((chat, kind), (STUDENT, features.EVENT_REMINDER))
        self.assertIn("Новорічний концерт", body)
        self.assertIn("Завтра о ", body)
        self.assertIn("📍 Актова зала", body)
        self.assertEqual(self.call(EDITOR, "get", "/api/events")["items"][1]["reminders"], 1)
        self.call(EDITOR, "delete", f"/api/events/{concert}")
        self.call(EDITOR, "delete", f"/api/events/{concert}", 404)
        self.assertEqual(self.query("SELECT COUNT(*) FROM event_reminders"), [(0,)])
        self.call(STUDENT, "post", f"/app/api/events/{concert}/remind", 404, data={"on": "1"})

    def test_kyiv_time_follows_daylight_saving(self):
        import calendar
        self.assertEqual(features.kyiv_time(calendar.timegm((2026, 7, 1, 12, 0, 0))).hour, 15)
        self.assertEqual(features.kyiv_time(calendar.timegm((2026, 12, 1, 12, 0, 0))).hour, 14)
        self.assertEqual(features.kyiv_time(calendar.timegm((2026, 3, 29, 0, 59, 0))).hour, 2)   # ще зимовий
        self.assertEqual(features.kyiv_time(calendar.timegm((2026, 3, 29, 1, 0, 0))).hour, 4)    # уже літній
        self.assertEqual(features.event_when(calendar.timegm((2026, 12, 12, 16, 0, 0)),
                                             calendar.timegm((2026, 12, 6, 10, 0, 0))), "12 грудня о 18:00")

    def test_achievements_in_profile(self):
        from unittest.mock import patch
        import requests
        self.post(text="Новина")
        self.call(STUDENT, "get", "/app/api/news")
        with patch("panel.requests.post", side_effect=requests.ConnectionError):
            badges = {b["id"]: b for b in self.call(STUDENT, "get", "/app/api/profile")["achievements"]}
        self.assertEqual(len(badges), len(features.BADGES))
        self.assertEqual((badges["reader"]["progress"], badges["reader"]["goal"], badges["reader"]["done"]), (1, 10, False))
        self.assertFalse(badges["subscriber"]["done"])
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("INSERT INTO subscribers VALUES (?)", (STUDENT,))
            db.execute("INSERT INTO ideas(author,body,status,created) VALUES (?,?,?,?)", (STUDENT, "Ідея", "Прийнято", 1))
        with patch("panel.requests.post", side_effect=requests.ConnectionError):
            badges = {b["id"]: b for b in self.call(STUDENT, "get", "/app/api/profile")["achievements"]}
        self.assertTrue(badges["subscriber"]["done"] and badges["idea"]["done"] and badges["accepted"]["done"])
        self.assertFalse(badges["support"]["done"])

    def test_event_reminder_opens_calendar(self):
        from unittest.mock import patch
        api = Mock(return_value={"message_id": 1, "date": 1})
        with patch.dict("os.environ", {"MINI_APP_URL": "https://school.example"}), closing(sqlite3.connect(self.db)) as db:
            bot.deliver(db, api, STUDENT, "🔔 Нагадування", features.EVENT_REMINDER, None, set())
        self.assertEqual(api.call_args.kwargs["reply_markup"]["inline_keyboard"][0][0]["web_app"]["url"],
                         "https://school.example/app/?view=events")

if __name__ == "__main__":
    unittest.main()
