"""Розширення: відкладені публікації, вкладення, статистика новин, ідеї учнів,
реакції на новини, календар подій з нагадуваннями та досягнення учнів."""
import calendar
from contextlib import closing
from datetime import datetime, timedelta, timezone
import io
import json
import re
import sqlite3
import time
from pathlib import PurePath
from uuid import UUID

from flask import Blueprint, g, jsonify, request, send_file

DOCUMENT = 12
ALLOWED_DOCS = {"pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "csv"}
MAX_DOC = 8 * 1024 * 1024
MAX_SCHEDULE = 90 * 86400
IDEA_STATUSES = ("На розгляді", "Прийнято", "Виконано", "Відхилено")
IDEAS_PER_DAY = 3
EVENT_REMINDER = 13
REACTIONS = ("👍", "❤️", "🔥", "😂")
MONTHS = ("січня", "лютого", "березня", "квітня", "травня", "червня",
          "липня", "серпня", "вересня", "жовтня", "листопада", "грудня")
# (id, назва, умова, 3D-об'єкт, лічильник, мета)
BADGES = (
    ("subscriber", "На зв’язку", "Підписатися на новини", "bell", "subscribed", 1),
    ("reader", "Читач", "Прочитати 10 новин у застосунку", "news", "news", 10),
    ("first_vote", "Перший голос", "Проголосувати в опитуванні", "polls", "polls", 1),
    ("voter", "Голос ліцею", "Проголосувати в 10 опитуваннях", "trophy", "polls", 10),
    ("reactions", "Емоції", "Поставити 10 реакцій на новини", "heart", "reactions", 10),
    ("idea", "Ідейний", "Запропонувати ідею", "cap", "ideas", 1),
    ("accepted", "Ідею прийнято", "Редакція прийняла вашу ідею", "star", "accepted", 1),
    ("support", "Підтримка", "Підтримати 5 ідей однокласників", "community", "supported", 5),
    ("planner", "Планувальник", "Увімкнути 3 нагадування про події", "calendar", "reminders", 3),
)


def initialize(db):
    db.executescript("""
        CREATE TABLE IF NOT EXISTS documents (id INTEGER PRIMARY KEY, name TEXT NOT NULL, data BLOB, file_id TEXT);
        CREATE TABLE IF NOT EXISTS scheduled_posts (
            id INTEGER PRIMARY KEY, editor INTEGER, due INTEGER NOT NULL, body TEXT NOT NULL,
            photo INTEGER, doc INTEGER, btn_text TEXT, btn_url TEXT, poll_q TEXT, poll_opts TEXT);
        CREATE INDEX IF NOT EXISTS scheduled_due ON scheduled_posts(due);
        CREATE TABLE IF NOT EXISTS news_views (news INTEGER, viewer INTEGER, ts INTEGER NOT NULL,
            PRIMARY KEY(news, viewer));
        CREATE TABLE IF NOT EXISTS post_templates (id INTEGER PRIMARY KEY, name TEXT NOT NULL, body TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS ideas (id INTEGER PRIMARY KEY, author INTEGER NOT NULL, body TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'На розгляді', created INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS idea_votes (idea INTEGER, voter INTEGER, PRIMARY KEY(idea, voter));
        CREATE TABLE IF NOT EXISTS news_reactions (news INTEGER, voter INTEGER, kind TEXT NOT NULL,
            PRIMARY KEY(news, voter));
        CREATE INDEX IF NOT EXISTS news_reactions_voter ON news_reactions(voter);
        CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, title TEXT NOT NULL,
            place TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', starts INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS events_starts ON events(starts);
        CREATE TABLE IF NOT EXISTS event_reminders (event INTEGER, chat INTEGER, remind_at INTEGER NOT NULL,
            sent INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(event, chat));
        CREATE INDEX IF NOT EXISTS event_reminders_due ON event_reminders(sent, remind_at);
    """)
    columns = {
        "news": ("ts INTEGER", "recipients INTEGER", "btn_text TEXT", "btn_url TEXT", "doc INTEGER"),
        "deliveries": ("news INTEGER",),
    }
    for table, definitions in columns.items():
        have = {row[1] for row in db.execute(f"PRAGMA table_info({table})")}
        for definition in definitions:
            if definition.split()[0] not in have:
                db.execute(f"ALTER TABLE {table} ADD COLUMN {definition}")


def create_poll(db, question, options):
    pid = db.execute("INSERT INTO polls(question,options) VALUES (?,?)", (question, json.dumps(options))).lastrowid
    db.execute("INSERT INTO deliveries(chat,body,broadcast) SELECT chat,?,4 FROM subscribers", (str(pid),))
    return pid


def publish_post(db, text, photo_id=None, button=None, doc_id=None, poll=None, now=None):
    """Публікує новину: стрічка, розсилка, за потреби файл, кнопка й опитування."""
    now = int(time.time() if now is None else now)
    body = "📰 86 News\n\n" + text
    recipients = db.execute("SELECT COUNT(*) FROM subscribers").fetchone()[0]
    button = button or (None, None)
    news = db.execute("INSERT INTO news(body,photo,ts,recipients,btn_text,btn_url,doc) VALUES (?,?,?,?,?,?,?)",
                      (body, photo_id, now, recipients, button[0], button[1], doc_id)).lastrowid
    db.execute("INSERT INTO deliveries(chat,body,broadcast,photo,news) SELECT chat,?,1,?,? FROM subscribers",
               (body, photo_id, news))
    if doc_id:
        db.execute("INSERT INTO deliveries(chat,body,broadcast) SELECT chat,?,? FROM subscribers",
                   (str(doc_id), DOCUMENT))
    if poll:
        create_poll(db, *poll)
    return news


def publish_due(db, now=None):
    now = int(time.time() if now is None else now)
    rows = db.execute("SELECT id,body,photo,doc,btn_text,btn_url,poll_q,poll_opts FROM scheduled_posts "
                      "WHERE due<=? ORDER BY due,id LIMIT 5", (now,)).fetchall()
    for pid, body, photo, doc, btn_text, btn_url, poll_q, poll_opts in rows:
        button = (btn_text, btn_url) if btn_url else None
        poll = (poll_q, json.loads(poll_opts)) if poll_q else None
        publish_post(db, body, photo, button, doc, poll, now)
        db.execute("DELETE FROM scheduled_posts WHERE id=?", (pid,))
    return len(rows)


# ---------- Реакції ----------
def news_reactions(db, ids, uid):
    """{news_id: (лічильники за емодзі, реакція учня або None)}"""
    result = {i: ({}, None) for i in ids}
    if not ids:
        return result
    marks = ",".join("?" * len(ids))
    for news, kind, count in db.execute(f"SELECT news,kind,COUNT(*) FROM news_reactions WHERE news IN ({marks}) "
                                        "GROUP BY news,kind", ids):
        result[news][0][kind] = count
    for news, kind in db.execute(f"SELECT news,kind FROM news_reactions WHERE voter=? AND news IN ({marks})",
                                 (uid, *ids)):
        result[news] = (result[news][0], kind)
    return result


# ---------- Календар подій ----------
def kyiv_time(ts):
    """Час у Києві без tzdata: UTC+2, влітку UTC+3 (з останньої неділі березня до останньої неділі жовтня, 01:00 UTC)."""
    year = time.gmtime(ts).tm_year

    def switch(month):
        last = calendar.monthrange(year, month)[1]
        day = last - (calendar.weekday(year, month, last) + 1) % 7
        return calendar.timegm((year, month, day, 1, 0, 0))
    offset = 3 if switch(3) <= ts < switch(10) else 2
    return datetime.fromtimestamp(ts, timezone(timedelta(hours=offset)))


def event_when(starts, now):
    moment, today = kyiv_time(starts), kyiv_time(now).date()
    clock = moment.strftime("%H:%M")
    if moment.date() == today:
        return "сьогодні о " + clock
    if moment.date() == today + timedelta(days=1):
        return "завтра о " + clock
    return f"{moment.day} {MONTHS[moment.month - 1]} о {clock}"


def reminder_time(starts, now):
    """Нагадуємо за добу, а якщо вже пізно — за годину. None: подія надто близько."""
    for lead in (86400, 3600):
        if starts - lead > now + 60:
            return starts - lead
    return None


def queue_event_reminders(db, now=None):
    now = int(time.time() if now is None else now)
    rows = db.execute("""SELECT r.event,r.chat,e.title,e.place,e.starts FROM event_reminders r
                         JOIN events e ON e.id=r.event WHERE r.sent=0 AND r.remind_at<=? LIMIT 50""", (now,)).fetchall()
    for event, chat, title, place, starts in rows:
        if starts > now:
            text = f"🔔 Нагадування\n\n{title}\n{event_when(starts, now).capitalize()}" + (f"\n📍 {place}" if place else "")
            db.execute("INSERT INTO deliveries(chat,body,broadcast) VALUES (?,?,?)", (chat, text, EVENT_REMINDER))
        db.execute("UPDATE event_reminders SET sent=1 WHERE event=? AND chat=?", (event, chat))
    return len(rows)


def parse_event(form, now):
    title = form.get("title", "").strip()
    place = form.get("place", "").strip()
    note = re.sub(r"\n{3,}", "\n\n", form.get("note", "").strip())
    starts = form.get("starts", "").strip()
    if not 1 <= len(title) <= 120 or len(place) > 120 or len(note) > 500:
        raise ValueError("Назва до 120 знаків, місце до 120, опис до 500.")
    if not starts.isdecimal() or len(starts) > 12 or not now - 86400 <= int(starts) <= now + 400 * 86400:
        raise ValueError("Вкажіть дату й час події (не пізніше ніж через рік).")
    return title, place, note, int(starts)


# ---------- Досягнення ----------
def achievements(db, uid):
    counts = dict(zip(("subscribed", "news", "polls", "reactions", "ideas", "accepted", "supported", "reminders"),
                      db.execute("""SELECT
        EXISTS(SELECT 1 FROM subscribers WHERE chat=:u),
        (SELECT COUNT(*) FROM news_views WHERE viewer=:u),
        (SELECT COUNT(*) FROM votes WHERE voter=:u),
        (SELECT COUNT(*) FROM news_reactions WHERE voter=:u),
        (SELECT COUNT(*) FROM ideas WHERE author=:u),
        (SELECT COUNT(*) FROM ideas WHERE author=:u AND status IN ('Прийнято','Виконано')),
        (SELECT COUNT(*) FROM idea_votes v JOIN ideas i ON i.id=v.idea WHERE v.voter=:u AND i.author!=:u),
        (SELECT COUNT(*) FROM event_reminders WHERE chat=:u)""", {"u": uid}).fetchone()))
    return [dict(id=key, title=title, text=text, object=kind, goal=goal,
                 progress=min(counts[counter], goal), done=counts[counter] >= goal)
            for key, title, text, kind, counter, goal in BADGES]


def document_name(raw):
    name = PurePath((raw or "").replace("\\", "/")).name.strip()
    name = re.sub(r"[^\w.\- ()]", "_", name)[:80]
    return name if "." in name and name.rsplit(".", 1)[1].lower() in ALLOWED_DOCS else None


def hashtags(text):
    return {tag.lower() for tag in re.findall(r"#(\w{2,40})", text)}


def news_stats(db):
    rows = db.execute("""
        SELECT n.id, n.body, n.ts, n.recipients, (SELECT COUNT(*) FROM news_views v WHERE v.news=n.id)
        FROM news n ORDER BY n.id DESC LIMIT 30""").fetchall()
    items = [dict(id=i, title=body.removeprefix("📰 86 News\n\n").split("\n")[0][:80], ts=ts,
                  recipients=recipients, views=views) for i, body, ts, recipients, views in rows]
    topics = {}
    for (i, body, *_), item in zip(rows, items):
        for tag in hashtags(body):
            entry = topics.setdefault(tag, dict(tag=tag, posts=0, views=0))
            entry["posts"] += 1
            entry["views"] += item["views"]
    hours = [0] * 24
    for hour, count in db.execute("SELECT (ts/3600)%24, COUNT(*) FROM news_views GROUP BY 1"):
        hours[hour] = count
    top = sorted(topics.values(), key=lambda t: (-t["views"], -t["posts"], t["tag"]))[:5]
    return dict(items=items[:10], topics=top, hours_utc=hours,
                total_views=db.execute("SELECT COUNT(*) FROM news_views").fetchone()[0])


def parse_button(form):
    text = form.get("btn_text", "").strip()
    url = form.get("btn_url", "").strip()
    if not text and not url:
        return None
    if not (1 <= len(text) <= 40) or not url.startswith("https://") or len(url) > 500 or re.search(r"\s", url):
        raise ValueError("Кнопка: введіть назву до 40 знаків і посилання https://…")
    return text, url


def parse_poll(form):
    question = form.get("poll_q", "").strip()
    options = [s.strip() for s in form.getlist("poll_opt") if s.strip()]
    if not question and not options:
        return None
    if not 1 <= len(question) <= 300 or not 2 <= len(options) <= 10 or any(len(s) > 80 for s in options) \
            or len({s.casefold() for s in options}) != len(options):
        raise ValueError("Опитування: запитання та від 2 до 10 різних варіантів (до 80 знаків).")
    return question, options


def register(app, database, token, prepare_photo):
    api = Blueprint("features", __name__)

    def connect():
        return sqlite3.connect(database, timeout=15)

    def cursor():
        return max(0, min(request.args.get("before", 2**63 - 1, type=int), 2**63 - 1))

    # ---------- Редактор: публікація ----------
    @api.post("/api/post")
    def post():
        text = request.form.get("text", "").strip()
        photo_file, doc_file = request.files.get("photo"), request.files.get("document")
        limit = 1000 if photo_file is not None else 4000
        if not text or len(text.encode("utf-16-le")) // 2 > limit:
            return jsonify(error=f"Введіть текст до {limit} знаків."), 400
        try:
            nonce = str(UUID(request.form.get("nonce", "")))
        except ValueError:
            return jsonify(error="Невірний номер запиту. Відкрийте редакцію знову."), 400
        try:
            button, poll = parse_button(request.form), parse_poll(request.form)
        except ValueError as error:
            return jsonify(error=str(error)), 400
        photo = None
        if photo_file is not None:
            from PIL import Image, UnidentifiedImageError
            try:
                photo = prepare_photo(photo_file.stream)
            except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
                return jsonify(error="Оберіть фото JPG, PNG або WebP до 24 Мп зі співвідношенням сторін до 20:1."), 400
        doc = None
        if doc_file is not None and doc_file.filename:
            name = document_name(doc_file.filename)
            data = doc_file.read(MAX_DOC + 1)
            if not name or not data or len(data) > MAX_DOC:
                return jsonify(error="Файл: PDF, Word, Excel, PowerPoint, TXT або CSV до 8 МБ."), 400
            doc = (name, data)
        when = request.form.get("when", "").strip()
        now = int(time.time())
        due = None
        if when:
            if not when.isdecimal() or len(when) > 12:
                return jsonify(error="Некоректний час публікації."), 400
            due = int(when)
            if due > now + MAX_SCHEDULE:
                return jsonify(error="Заплановану публікацію можна відкласти не більше ніж на 90 днів."), 400
            if due < now + 30:
                due = None
        with closing(connect()) as db, db:
            if not db.execute("INSERT OR IGNORE INTO submissions VALUES (?,?)", (g.editor, nonce)).rowcount:
                return jsonify(ok=True, scheduled=bool(due))
            photo_id = db.execute("INSERT INTO photos(data) VALUES (?)", (photo,)).lastrowid if photo else None
            doc_id = db.execute("INSERT INTO documents(name,data) VALUES (?,?)", doc).lastrowid if doc else None
            if due:
                db.execute("INSERT INTO scheduled_posts(editor,due,body,photo,doc,btn_text,btn_url,poll_q,poll_opts) "
                           "VALUES (?,?,?,?,?,?,?,?,?)",
                           (g.editor, due, text, photo_id, doc_id, *(button or (None, None)),
                            poll and poll[0], poll and json.dumps(poll[1])))
            else:
                publish_post(db, text, photo_id, button, doc_id, poll, now)
        return jsonify(ok=True, scheduled=bool(due))

    @api.get("/api/scheduled")
    def scheduled():
        with closing(connect()) as db:
            rows = db.execute("SELECT id,due,body,photo IS NOT NULL,doc IS NOT NULL,btn_url IS NOT NULL,"
                              "poll_q IS NOT NULL FROM scheduled_posts ORDER BY due,id LIMIT 50").fetchall()
        return jsonify(items=[dict(id=i, due=due, body=body, photo=bool(p), document=bool(d),
                                   button=bool(b), poll=bool(q)) for i, due, body, p, d, b, q in rows])

    @api.delete("/api/scheduled/<int:pid>")
    def unschedule(pid):
        with closing(connect()) as db, db:
            row = db.execute("SELECT photo,doc FROM scheduled_posts WHERE id=?", (pid,)).fetchone()
            if not row:
                return jsonify(error="Публікацію не знайдено. Можливо, її вже опубліковано."), 404
            db.execute("DELETE FROM scheduled_posts WHERE id=?", (pid,))
            if row[0]:
                db.execute("DELETE FROM photos WHERE id=?", (row[0],))
            if row[1]:
                db.execute("DELETE FROM documents WHERE id=?", (row[1],))
        return jsonify(ok=True)

    # ---------- Редактор: шаблони ----------
    @api.route("/api/templates", methods=["GET", "POST"])
    def templates():
        with closing(connect()) as db, db:
            if request.method == "POST":
                name, body = request.form.get("name", "").strip(), request.form.get("body", "").strip()
                if not 1 <= len(name) <= 40 or not 1 <= len(body) <= 4000:
                    return jsonify(error="Введіть назву шаблону до 40 знаків і текст до 4000."), 400
                if db.execute("SELECT COUNT(*) FROM post_templates").fetchone()[0] >= 30:
                    return jsonify(error="Можна зберегти до 30 шаблонів. Видаліть непотрібні."), 400
                db.execute("INSERT INTO post_templates(name,body) VALUES (?,?)", (name, body))
            rows = db.execute("SELECT id,name,body FROM post_templates ORDER BY id DESC").fetchall()
        return jsonify(items=[dict(id=i, name=n, body=b) for i, n, b in rows])

    @api.delete("/api/templates/<int:tid>")
    def delete_template(tid):
        with closing(connect()) as db, db:
            db.execute("DELETE FROM post_templates WHERE id=?", (tid,))
        return jsonify(ok=True)

    # ---------- Редактор: статистика новин ----------
    @api.get("/api/news-stats")
    def stats():
        with closing(connect()) as db:
            return jsonify(news_stats(db))

    # ---------- Редактор: ідеї ----------
    @api.route("/api/ideas", methods=["GET", "POST"])
    def editor_ideas():
        with closing(connect()) as db, db:
            if request.method == "POST":
                status = request.form.get("status")
                if status not in IDEA_STATUSES:
                    return jsonify(error="Невідомий статус ідеї."), 400
                if not db.execute("UPDATE ideas SET status=? WHERE id=?", (status, request.form.get("id"))).rowcount:
                    return jsonify(error="Ідею не знайдено."), 404
                return jsonify(ok=True)
            rows = db.execute("""SELECT i.id,i.body,i.status,i.created,
                                        (SELECT COUNT(*) FROM idea_votes v WHERE v.idea=i.id)
                                 FROM ideas i WHERE i.id<? ORDER BY i.id DESC LIMIT 21""", (cursor(),)).fetchall()
        return jsonify(items=[dict(id=i, body=b, status=s, created=c, votes=v) for i, b, s, c, v in rows[:20]],
                       has_more=len(rows) > 20, statuses=IDEA_STATUSES)

    @api.delete("/api/ideas/<int:iid>")
    def delete_idea(iid):
        with closing(connect()) as db, db:
            if not db.execute("DELETE FROM ideas WHERE id=?", (iid,)).rowcount:
                return jsonify(error="Ідею не знайдено."), 404
            db.execute("DELETE FROM idea_votes WHERE idea=?", (iid,))
        return jsonify(ok=True)

    # ---------- Редактор: календар подій ----------
    @api.route("/api/events", methods=["GET", "POST"])
    def editor_events():
        now = int(time.time())
        with closing(connect()) as db, db:
            if request.method == "POST":
                try:
                    event = parse_event(request.form, now)
                except ValueError as error:
                    return jsonify(error=str(error)), 400
                if db.execute("SELECT COUNT(*) FROM events WHERE starts>?", (now,)).fetchone()[0] >= 200:
                    return jsonify(error="Забагато запланованих подій. Видаліть непотрібні."), 400
                db.execute("INSERT INTO events(title,place,note,starts) VALUES (?,?,?,?)", event)
            rows = db.execute("""SELECT e.id,e.title,e.place,e.note,e.starts,
                                        (SELECT COUNT(*) FROM event_reminders r WHERE r.event=e.id)
                                 FROM events e WHERE e.starts>? ORDER BY e.starts,e.id LIMIT 100""",
                              (now - 30 * 86400,)).fetchall()
        return jsonify(items=[dict(id=i, title=t, place=p, note=n, starts=s, reminders=r)
                              for i, t, p, n, s, r in rows])

    @api.delete("/api/events/<int:eid>")
    def delete_event(eid):
        with closing(connect()) as db, db:
            if not db.execute("DELETE FROM events WHERE id=?", (eid,)).rowcount:
                return jsonify(error="Подію не знайдено."), 404
            db.execute("DELETE FROM event_reminders WHERE event=?", (eid,))
        return jsonify(ok=True)

    # ---------- Учні: календар подій ----------
    @api.get("/app/api/events")
    def student_events():
        now = int(time.time())
        with closing(connect()) as db:
            rows = db.execute("""SELECT e.id,e.title,e.place,e.note,e.starts,r.remind_at
                                 FROM events e LEFT JOIN event_reminders r ON r.event=e.id AND r.chat=?
                                 WHERE e.starts>? ORDER BY e.starts,e.id LIMIT 60""",
                              (g.student, now - 3 * 3600)).fetchall()
        return jsonify(items=[dict(id=i, title=t, place=p, note=n, starts=s, reminder=r,
                                   can_remind=reminder_time(s, now) is not None)
                              for i, t, p, n, s, r in rows])

    @api.post("/app/api/events/<int:eid>/remind")
    def remind_event(eid):
        now = int(time.time())
        on = request.form.get("on") == "1"
        with closing(connect()) as db, db:
            row = db.execute("SELECT starts FROM events WHERE id=?", (eid,)).fetchone()
            if not row:
                return jsonify(error="Подію не знайдено."), 404
            if not on:
                db.execute("DELETE FROM event_reminders WHERE event=? AND chat=? AND sent=0", (eid, g.student))
                return jsonify(reminder=None)
            remind_at = reminder_time(row[0], now)
            if remind_at is None:
                return jsonify(error="Подія вже скоро — нагадування не встигне."), 400
            db.execute("""INSERT INTO event_reminders(event,chat,remind_at) VALUES (?,?,?)
                          ON CONFLICT(event,chat) DO UPDATE SET remind_at=excluded.remind_at, sent=0""",
                       (eid, g.student, remind_at))
        return jsonify(reminder=remind_at)

    # ---------- Учні: реакції на новини ----------
    @api.post("/app/api/news/<int:news_id>/react")
    def react(news_id):
        kind = request.form.get("kind", "")
        if kind and kind not in REACTIONS:
            return jsonify(error="Невідома реакція."), 400
        with closing(connect()) as db, db:
            if not db.execute("SELECT 1 FROM news WHERE id=?", (news_id,)).fetchone():
                return jsonify(error="Новину не знайдено."), 404
            if kind:
                db.execute("""INSERT INTO news_reactions VALUES (?,?,?)
                              ON CONFLICT(news,voter) DO UPDATE SET kind=excluded.kind""", (news_id, g.student, kind))
            else:
                db.execute("DELETE FROM news_reactions WHERE news=? AND voter=?", (news_id, g.student))
            counts, mine = news_reactions(db, [news_id], g.student)[news_id]
        return jsonify(reactions=counts, reaction=mine)

    # ---------- Учні: файли новин ----------
    @api.get("/app/api/news/<int:news_id>/file")
    def student_file(news_id):
        with closing(connect()) as db:
            row = db.execute("SELECT d.name,d.data,d.file_id FROM news n JOIN documents d ON n.doc=d.id WHERE n.id=?",
                             (news_id,)).fetchone()
        if not row:
            return "", 404
        name, data, file_id = row
        if not data and file_id:
            import requests
            try:
                meta = requests.post(f"https://api.telegram.org/bot{token}/getFile",
                                     json={"file_id": file_id}, timeout=10)
                meta.raise_for_status()
                path = meta.json()["result"]["file_path"]
                fetched = requests.get(f"https://api.telegram.org/file/bot{token}/{path}", timeout=20)
                fetched.raise_for_status()
                data = fetched.content
            except (requests.RequestException, KeyError, ValueError):
                return "", 502
        response = send_file(io.BytesIO(data), mimetype="application/octet-stream", as_attachment=True,
                             download_name=name)
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    # ---------- Учні: ідеї ----------
    @api.route("/app/api/ideas", methods=["GET", "POST"])
    def student_ideas():
        now = int(time.time())
        with closing(connect()) as db, db:
            if request.method == "POST":
                text = re.sub(r"\n{3,}", "\n\n", request.form.get("text", "").strip())
                if not 10 <= len(text) <= 500:
                    return jsonify(error="Опишіть ідею від 10 до 500 знаків."), 400
                db.execute("BEGIN IMMEDIATE")
                if db.execute("SELECT 1 FROM ideas WHERE author=? AND body=?", (g.student, text)).fetchone():
                    return jsonify(error="Ви вже надсилали таку ідею."), 409
                if db.execute("SELECT COUNT(*) FROM ideas WHERE author=? AND created>?",
                              (g.student, now - 86400)).fetchone()[0] >= IDEAS_PER_DAY:
                    return jsonify(error=f"Можна надсилати до {IDEAS_PER_DAY} ідей на добу. Спробуйте завтра."), 429
                iid = db.execute("INSERT INTO ideas(author,body,created) VALUES (?,?,?)",
                                 (g.student, text, now)).lastrowid
                db.execute("INSERT INTO idea_votes VALUES (?,?)", (iid, g.student))
            rows = db.execute("""
                SELECT i.id,i.body,i.status,i.author=?,
                       (SELECT COUNT(*) FROM idea_votes v WHERE v.idea=i.id),
                       EXISTS(SELECT 1 FROM idea_votes v WHERE v.idea=i.id AND v.voter=?)
                FROM ideas i WHERE i.status!='Відхилено' OR i.author=?
                ORDER BY 5 DESC, i.id DESC LIMIT 50""", (g.student, g.student, g.student)).fetchall()
        return jsonify(items=[dict(id=i, body=b, status=s, own=bool(o), votes=v, voted=bool(m))
                              for i, b, s, o, v, m in rows])

    @api.post("/app/api/ideas/<int:iid>/vote")
    def vote_idea(iid):
        on = request.form.get("on") == "1"
        with closing(connect()) as db, db:
            if not db.execute("SELECT 1 FROM ideas WHERE id=? AND status!='Відхилено'", (iid,)).fetchone():
                return jsonify(error="Ідею не знайдено."), 404
            if on:
                db.execute("INSERT OR IGNORE INTO idea_votes VALUES (?,?)", (iid, g.student))
            else:
                db.execute("DELETE FROM idea_votes WHERE idea=? AND voter=?", (iid, g.student))
            votes = db.execute("SELECT COUNT(*) FROM idea_votes WHERE idea=?", (iid,)).fetchone()[0]
        return jsonify(votes=votes, voted=on)

    app.register_blueprint(api)
