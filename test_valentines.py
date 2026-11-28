from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch
from uuid import uuid4

import bot
import requests
from panel import create_panel
from test_game import TOKEN, signed
from valentines import INVITE, NEW_MAIL, index_existing_boxes


class Valentines(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.db = Path(temp.name) / "news.db"
        with closing(sqlite3.connect(self.db)) as db:
            bot.initialize(db)
        self.app = create_panel(self.db, TOKEN, set(), None, "school_bot")
        self.handles = {}

        def get_chat(url, *, json, timeout):
            owner = json["chat_id"]
            self.assertIsInstance(owner, int)
            self.assertTrue(url.endswith("/getChat"))
            chat = dict(id=owner, type="private", username=self.handles.get(owner))
            return Mock(status_code=200, json=Mock(return_value=dict(ok=True, result=chat)))

        self.telegram = self.enterContext(patch("valentines.requests.post", side_effect=get_chat))

    def call(self, uid, path="", data=None, status=200):
        url = "/app/api/valentines" + path
        headers = {"X-Telegram-Init-Data": signed(uid)} if uid else {}
        client = self.app.test_client()
        response = client.get(url, headers=headers) if data is None else client.post(url, data=data, headers=headers)
        self.assertEqual(response.status_code, status, response.data)
        return response.get_json()

    def test_send_to_anyone_and_pending_claim(self):
        self.call(None, status=403)
        letter = dict(recipient="@FutureFriend", text="Дякую тобі!", nonce=str(uuid4()))
        self.call(None, "/send", letter, 403)
        # Send to a user who has never opened the bot yet — succeeds and waits for them.
        with ThreadPoolExecutor(max_workers=2) as pool:
            res = list(pool.map(lambda _: self.call(23, "/send", letter), range(2)))
        self.assertFalse(res[0]["delivered"])
        # Sender sees it in sent list as pending.
        sent = self.call(23)["sent"]
        self.assertEqual(len(sent), 1)
        self.assertEqual(sent[0]["to"], "@FutureFriend")
        self.assertFalse(sent[0]["delivered"])
        # Later, user 12 opens valentines with username FutureFriend — automatically claims it!
        self.handles[12] = "FutureFriend"
        inbox = self.call(12)
        self.assertEqual(len(inbox["items"]), 1)
        self.assertEqual(inbox["items"][0]["text"], "Дякую тобі!")
        self.assertTrue(inbox["items"][0]["can_reply"])
        # Sender now sees it as delivered.
        self.assertTrue(self.call(23)["sent"][0]["delivered"])
        # Self-send is rejected.
        self.call(12, "/send", dict(recipient="@futurefriend", text="Привіт", nonce=str(uuid4())), 400)

    def test_anonymous_replies_both_directions(self):
        self.handles[12] = "Olena_86"
        self.call(12)  # auto-registers user 12
        res = self.call(23, "/send", dict(recipient="@olena_86", text="Гарного дня!", nonce=str(uuid4())))
        self.assertTrue(res["delivered"])
        letter_id = self.call(12)["items"][0]["id"]

        # Unrelated user cannot reply.
        self.call(99, "/reply", dict(letter_id=letter_id, text="Хто тут?", nonce=str(uuid4())), 404)

        # Recipient replies anonymously (idempotent with same nonce).
        reply_nonce = str(uuid4())
        r1 = self.call(12, "/reply", dict(letter_id=letter_id, text="Дякую дуже!", nonce=reply_nonce))
        r2 = self.call(12, "/reply", dict(letter_id=letter_id, text="Дякую дуже!", nonce=reply_nonce))
        self.assertEqual(r1["reply"]["id"], r2["reply"]["id"])
        self.assertTrue(r1["reply"]["mine"])

        # Original sender sees the reply on their sent card and can reply back.
        sent = self.call(23)["sent"]
        self.assertEqual(len(sent[0]["replies"]), 1)
        self.assertEqual(sent[0]["replies"][0]["text"], "Дякую дуже!")
        self.assertFalse(sent[0]["replies"][0]["mine"])
        self.call(23, "/reply", dict(letter_id=letter_id, text="Нема за що!", nonce=str(uuid4())))

        # Recipient sees both messages in order without any sender identity leaked.
        item = self.call(12)["items"][0]
        self.assertEqual(set(item), {"id", "text", "created", "can_reply", "replies"})
        self.assertEqual([r["text"] for r in item["replies"]], ["Дякую дуже!", "Нема за що!"])
        self.assertEqual([r["mine"] for r in item["replies"]], [True, False])

        # Notifications queued for both participants.
        with closing(sqlite3.connect(self.db)) as db:
            chats = {c for c, b in db.execute("SELECT chat,broadcast FROM deliveries").fetchall() if b == NEW_MAIL}
            self.assertEqual(chats, {12, 23})

    def test_telegram_invitation_and_notification(self):
        box = self.call(12)
        self.assertEqual(box["link"], "https://t.me/school_bot?start=val_" + box["code"])
        with closing(sqlite3.connect(self.db)) as db, patch("bot.panel_url", return_value="https://school.example"):
            bot.handle(db, {"message": {"chat": {"id": 23, "type": "private"}, "text": "/start val_" + box["code"]}}, set())
            chat, body, kind = db.execute("SELECT chat,body,broadcast FROM deliveries").fetchone()
            self.assertEqual((chat, body, kind), (23, box["code"], INVITE))
            for kind, query in ((INVITE, "&to=" + box["code"]), (NEW_MAIL, "")):
                api = Mock()
                bot.deliver(db, api, chat, body, kind, None, set())
                button = api.call_args.kwargs["reply_markup"]["inline_keyboard"][0][0]
                self.assertEqual(button["web_app"]["url"], "https://school.example/app/?view=valentines" + query)

    def test_inbox_pagination_and_validation(self):
        box = self.call(1)
        for text in ("  ", "я" * 1001):
            self.call(2, "/send", dict(code=box["code"], text=text, nonce=str(uuid4())), 400)
        for index in range(21):
            self.call(2, "/send", dict(code=box["code"], text=str(index), nonce=str(uuid4())))
        first = self.call(1)
        self.assertTrue(first["more"])
        self.assertEqual(len(first["items"]), 20)
        tail = self.call(1, "?before=" + str(first["items"][-1]["id"]))
        self.assertFalse(tail["more"])
        self.assertEqual([i["text"] for i in tail["items"]], ["0"])

    def test_username_reassignment_and_bot_handle_registration(self):
        self.handles[12] = "Lada_86"
        self.assertEqual(self.call(12)["username"], "Lada_86")
        letter = dict(recipient="@lAdA_86", text="Гарного дня!", nonce=str(uuid4()))
        self.call(23, "/send", letter)
        self.assertEqual(len(self.call(12)["items"]), 1)
        # User 12 changes handle; new valentine to @Lada_86 waits for new owner 40.
        self.handles[12] = "NewName"
        self.call(23, "/send", dict(recipient="@Lada_86", text="Новому власнику", nonce=str(uuid4())))
        self.handles[40] = "Lada_86"
        self.assertEqual([i["text"] for i in self.call(40)["items"]], ["Новому власнику"])
        # Bot /start also registers username and claims pending valentines.
        self.call(23, "/send", dict(recipient="@botuser", text="Через бота!", nonce=str(uuid4())))
        with closing(sqlite3.connect(self.db)) as db:
            bot.handle(db, {"message": {"chat": {"id": 55, "type": "private"}, "from": {"id": 55, "username": "botuser"}, "text": "/start"}}, set())
        self.handles[55] = "botuser"
        self.assertEqual([i["text"] for i in self.call(55)["items"]], ["Через бота!"])

    def test_legacy_migration_and_outage(self):
        with closing(sqlite3.connect(self.db)) as db:
            db.execute("DROP TABLE val_boxes")
            db.execute("DROP TABLE val_letters")
            db.execute("CREATE TABLE val_boxes(owner INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE)")
            db.execute("CREATE TABLE val_letters(id INTEGER PRIMARY KEY, recipient INTEGER NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL, receipt TEXT NOT NULL UNIQUE)")
            db.execute("INSERT INTO val_boxes VALUES (12,'0123456789AB')")
            db.execute("INSERT INTO val_letters VALUES (1,12,'Стара валентинка',1700000000,'legacy-receipt')")
            db.commit()
        self.app = create_panel(self.db, TOKEN, set(), None, "school_bot")
        self.handles[12] = "old_box"
        index_existing_boxes(self.db, TOKEN)
        self.assertFalse(self.call(12)["items"][0]["can_reply"])
        letter = dict(recipient="@old_box", text="Привіт!", nonce=str(uuid4()))
        self.telegram.side_effect = requests.Timeout()
        self.call(23, "/send", letter, 503)
        self.call(23, "/send", dict(letter, recipient="0123456789AB"))
        self.assertEqual(len(self.call(12)["items"]), 2)
