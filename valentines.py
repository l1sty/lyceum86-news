from contextlib import closing
import hmac
import re
import secrets
import sqlite3
import time
from uuid import UUID

import requests
from flask import g, jsonify, request


INVITE = 9
NEW_MAIL = 10
USERNAME = re.compile(r"[A-Za-z0-9_]{1,32}")
UNAVAILABLE = "Не вдалося перевірити ім’я в Telegram. Спробуйте ще раз."


def init_tables(db):
    db.executescript("""
        CREATE TABLE IF NOT EXISTS val_boxes(owner INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE);
        CREATE TABLE IF NOT EXISTS val_letters(id INTEGER PRIMARY KEY, recipient INTEGER NOT NULL,
            body TEXT NOT NULL, created INTEGER NOT NULL, receipt TEXT NOT NULL UNIQUE);
        CREATE INDEX IF NOT EXISTS val_inbox ON val_letters(recipient,id DESC);
        CREATE TABLE IF NOT EXISTS val_replies(id INTEGER PRIMARY KEY, letter_id INTEGER NOT NULL,
            author INTEGER NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL, receipt TEXT NOT NULL UNIQUE);
        CREATE INDEX IF NOT EXISTS val_replies_letter ON val_replies(letter_id,id ASC);
    """)
    box_cols = {r[1] for r in db.execute("PRAGMA table_info(val_boxes)")}
    if "username" not in box_cols:
        db.execute("ALTER TABLE val_boxes ADD COLUMN username TEXT COLLATE NOCASE")
    db.execute("CREATE UNIQUE INDEX IF NOT EXISTS val_username ON val_boxes(username COLLATE NOCASE)")
    letter_cols = {r[1] for r in db.execute("PRAGMA table_info(val_letters)")}
    if "sender" not in letter_cols:
        db.execute("ALTER TABLE val_letters ADD COLUMN sender INTEGER")
    if "recipient_username" not in letter_cols:
        db.execute("ALTER TABLE val_letters ADD COLUMN recipient_username TEXT COLLATE NOCASE")
    db.execute("CREATE INDEX IF NOT EXISTS val_sender ON val_letters(sender,id DESC)")
    db.execute("CREATE INDEX IF NOT EXISTS val_pending ON val_letters(recipient,recipient_username COLLATE NOCASE)")


def telegram_username(token, owner):
    """Read the current handle by numeric private chat id. Never trust a typed owner id."""
    try:
        response = requests.post(f"https://api.telegram.org/bot{token}/getChat",
                                 json={"chat_id": owner}, timeout=(2, 4))
        if response.status_code in (400, 403):
            return None
        response.raise_for_status()
        chat = response.json()["result"]
        if chat["id"] != owner or chat["type"] != "private":
            raise ValueError
        username = chat.get("username")
        return username if username and USERNAME.fullmatch(username) else None
    except (requests.RequestException, ValueError, KeyError, TypeError):
        raise ConnectionError(UNAVAILABLE) from None


def claim_pending(db, owner, username):
    if not username or not USERNAME.fullmatch(username):
        return 0
    return db.execute(
        "UPDATE val_letters SET recipient=? WHERE recipient=0 AND recipient_username=? COLLATE NOCASE AND (sender IS NULL OR sender<>?)",
        (owner, username, owner),
    ).rowcount


def register_username(db, owner, username):
    """Ensure a user has a mailbox record and claim any pending valentines for their @username."""
    if not username or not USERNAME.fullmatch(username):
        return
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='val_boxes'").fetchone():
        return
    while not db.execute("SELECT 1 FROM val_boxes WHERE owner=?", (owner,)).fetchone():
        db.execute("INSERT OR IGNORE INTO val_boxes(owner,code) VALUES (?,?)", (owner, secrets.token_hex(6).upper()))
    db.execute("UPDATE val_boxes SET username=NULL WHERE username=? AND owner<>?", (username, owner))
    db.execute("UPDATE val_boxes SET username=? WHERE owner=?", (username, owner))
    claim_pending(db, owner, username)


def ensure_box(db, owner, known_username=None):
    if not db.execute("SELECT 1 FROM val_boxes WHERE owner=?", (owner,)).fetchone():
        with db:
            db.execute("BEGIN IMMEDIATE")
            while not db.execute("SELECT 1 FROM val_boxes WHERE owner=?", (owner,)).fetchone():
                db.execute("INSERT OR IGNORE INTO val_boxes(owner,code) VALUES (?,?)", (owner, secrets.token_hex(6).upper()))
    if known_username and USERNAME.fullmatch(known_username):
        with db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("UPDATE val_boxes SET username=NULL WHERE username=? AND owner<>?", (known_username, owner))
            db.execute("UPDATE val_boxes SET username=? WHERE owner=?", (known_username, owner))
            claim_pending(db, owner, known_username)


def sync_username(db, token, owner):
    row = db.execute("SELECT code,username FROM val_boxes WHERE owner=?", (owner,)).fetchone()
    if not row:
        return None
    try:
        username = telegram_username(token, owner)
    except ConnectionError:
        return row[1]
    code, previous = row
    with db:
        db.execute("BEGIN IMMEDIATE")
        if previous != username and db.execute(
            "SELECT 1 FROM val_boxes WHERE owner=? AND code=? AND username IS ?",
            (owner, code, previous),
        ).fetchone():
            if username:
                db.execute("UPDATE val_boxes SET username=NULL WHERE username=? AND owner<>?", (username, owner))
            db.execute("UPDATE val_boxes SET username=? WHERE owner=?", (username, owner))
        if username:
            claim_pending(db, owner, username)
    return username


def index_existing_boxes(database, token):
    with closing(sqlite3.connect(database, timeout=15)) as db:
        has_audience = db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='audience'").fetchone()
        if has_audience:
            owners = db.execute("SELECT owner FROM val_boxes UNION SELECT chat FROM audience").fetchall()
        else:
            owners = db.execute("SELECT owner FROM val_boxes").fetchall()
        for owner, in owners:
            ensure_box(db, owner)
            sync_username(db, token, owner)
            time.sleep(0.2)


def _load_replies(db, letter_ids, viewer):
    if not letter_ids:
        return {}
    placeholders = ",".join("?" for _ in letter_ids)
    rows = db.execute(
        f"SELECT id,letter_id,author,body,created FROM val_replies WHERE letter_id IN ({placeholders}) ORDER BY id ASC",
        letter_ids,
    ).fetchall()
    grouped = {}
    for rid, lid, author, body, created in rows:
        grouped.setdefault(lid, []).append(dict(id=rid, text=body, created=created, mine=author == viewer))
    return grouped


def register(app, database, token, bot_username):
    with closing(sqlite3.connect(database)) as db:
        init_tables(db)

    def mailbox(db):
        row = db.execute("SELECT code,username FROM val_boxes WHERE owner=?", (g.student,)).fetchone()
        code = row[0] if row else None
        link = f"https://t.me/{bot_username}?start=val_{code}" if bot_username and code else None
        return dict(code=code, link=link, username=row[1] if row else None)

    @app.get("/app/api/valentines")
    def inbox():
        before = min(2**63 - 1, max(0, request.args.get("before", 2**63 - 1, type=int)))
        with closing(sqlite3.connect(database, timeout=15)) as db:
            known = getattr(g, "student_username", None)
            ensure_box(db, g.student, known)
            if "before" not in request.args:
                sync_username(db, token, g.student)
            box = mailbox(db)
            rows = db.execute(
                """SELECT id,body,created,sender FROM val_letters
                   WHERE recipient=? AND id<? ORDER BY id DESC LIMIT 21""",
                (g.student, before),
            ).fetchall()
            received_rows = rows[:20]
            sent_rows = []
            if "before" not in request.args:
                sent_rows = db.execute(
                    """SELECT id,recipient,recipient_username,body,created FROM val_letters
                       WHERE sender=? ORDER BY id DESC LIMIT 20""",
                    (g.student,),
                ).fetchall()
            all_ids = [r[0] for r in received_rows] + [r[0] for r in sent_rows]
            replies = _load_replies(db, all_ids, g.student)
            items = [
                dict(id=i, text=t, created=at, can_reply=sender is not None, replies=replies.get(i, []))
                for i, t, at, sender in received_rows
            ]
            sent = [
                dict(id=i, to=("@" + uname if uname else "Отримувач"), text=t, created=at,
                     delivered=rec > 0, replies=replies.get(i, []))
                for i, rec, uname, t, at in sent_rows
            ]
            return jsonify(**box, items=items, sent=sent, more=len(rows) > 20)

    @app.post("/app/api/valentines/send")
    def send_letter():
        address = request.form.get("recipient", request.form.get("code", "")).strip()
        is_code = bool(re.fullmatch(r"[A-Fa-f0-9]{12}", address))
        username = None if is_code else address.removeprefix("@")
        if username is not None and not USERNAME.fullmatch(username):
            return jsonify(error="Перевірте ім’я користувача після @."), 400
        code = address.upper()
        body = request.form.get("text", "").strip()
        if not 1 <= len(body) <= 1000:
            return jsonify(error="Введіть текст валентинки до 1000 символів."), 400
        try:
            nonce = UUID(request.form.get("nonce", ""))
        except ValueError:
            return jsonify(error="Не вдалося підтвердити запит. Відкрийте форму ще раз."), 400
        receipt = hmac.digest(token.encode(), f"valentine:{g.student}:{nonce}".encode(), "sha256").hex()
        with closing(sqlite3.connect(database, timeout=15)) as db, db:
            known = getattr(g, "student_username", None)
            if username is not None and known and known.lower() == username.lower():
                return jsonify(error="Не можна надіслати валентинку самому собі."), 400
            existing = db.execute("SELECT recipient FROM val_letters WHERE receipt=?", (receipt,)).fetchone()
            if existing:
                return jsonify(ok=True, delivered=bool(existing[0]))

            target_owner = 0
            target_username = username
            stale_owner = None
            stale_current = None
            if username is not None:
                candidate = db.execute("SELECT owner,code FROM val_boxes WHERE username=?", (username,)).fetchone()
                if candidate:
                    if candidate[0] == g.student:
                        return jsonify(error="Не можна надіслати валентинку самому собі."), 400
                    try:
                        current = telegram_username(token, candidate[0])
                    except ConnectionError:
                        return jsonify(error=UNAVAILABLE), 503
                    if current and current.lower() == username.lower():
                        target_owner = candidate[0]
                        target_username = current
                    else:
                        stale_owner, stale_current = candidate[0], current
            else:
                row = db.execute("SELECT owner,username FROM val_boxes WHERE code=?", (code,)).fetchone()
                if not row:
                    return jsonify(error="Отримувача за цим кодом не знайдено."), 404
                if row[0] == g.student:
                    return jsonify(error="Не можна надіслати валентинку самому собі."), 400
                target_owner, target_username = row[0], row[1]

            db.execute("BEGIN IMMEDIATE")
            if stale_owner is not None:
                if stale_current:
                    db.execute("UPDATE val_boxes SET username=NULL WHERE username=? AND owner<>?", (stale_current, stale_owner))
                db.execute("UPDATE val_boxes SET username=? WHERE owner=?", (stale_current, stale_owner))
            existing = db.execute("SELECT recipient FROM val_letters WHERE receipt=?", (receipt,)).fetchone()
            if existing:
                return jsonify(ok=True, delivered=bool(existing[0]))
            db.execute(
                "INSERT INTO val_letters(recipient,body,created,receipt,sender,recipient_username) VALUES (?,?,?,?,?,?)",
                (target_owner, body, int(time.time()), receipt, g.student, target_username),
            )
            if target_owner:
                db.execute(
                    """INSERT INTO deliveries(chat,body,broadcast)
                       SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM deliveries WHERE chat=? AND broadcast=?)""",
                    (target_owner, "Вам надійшла нова анонімна валентинка.", NEW_MAIL, target_owner, NEW_MAIL),
                )
            return jsonify(ok=True, delivered=bool(target_owner))

    @app.post("/app/api/valentines/reply")
    def reply_letter():
        letter_id = request.form.get("letter_id", type=int)
        if not letter_id or letter_id <= 0:
            return jsonify(error="Валентинку не знайдено."), 404
        body = request.form.get("text", "").strip()
        if not 1 <= len(body) <= 1000:
            return jsonify(error="Введіть текст відповіді до 1000 символів."), 400
        try:
            nonce = UUID(request.form.get("nonce", ""))
        except ValueError:
            return jsonify(error="Не вдалося підтвердити запит. Спробуйте ще раз."), 400
        receipt = hmac.digest(token.encode(), f"val-reply:{g.student}:{letter_id}:{nonce}".encode(), "sha256").hex()
        with closing(sqlite3.connect(database, timeout=15)) as db, db:
            db.execute("BEGIN IMMEDIATE")
            existing = db.execute(
                "SELECT id,body,created FROM val_replies WHERE receipt=?", (receipt,)
            ).fetchone()
            if existing:
                return jsonify(ok=True, reply=dict(id=existing[0], text=existing[1], created=existing[2], mine=True))
            row = db.execute(
                "SELECT recipient,sender FROM val_letters WHERE id=?", (letter_id,)
            ).fetchone()
            if not row or row[1] is None or g.student not in (row[0], row[1]):
                return jsonify(error="Не вдалося відповісти на цю валентинку."), 404
            recipient, sender = row
            now = int(time.time())
            rid = db.execute(
                "INSERT INTO val_replies(letter_id,author,body,created,receipt) VALUES (?,?,?,?,?)",
                (letter_id, g.student, body, now, receipt),
            ).lastrowid
            other = sender if g.student == recipient else recipient
            if other:
                db.execute(
                    """INSERT INTO deliveries(chat,body,broadcast)
                       SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM deliveries WHERE chat=? AND broadcast=?)""",
                    (other, "На вашу валентинку надійшла відповідь.", NEW_MAIL, other, NEW_MAIL),
                )
            return jsonify(ok=True, reply=dict(id=rid, text=body, created=now, mine=True))
