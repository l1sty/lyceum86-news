"""Розширення редакції: відкладені публікації, вкладення, статистика новин, ідеї учнів."""
from contextlib import closing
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
