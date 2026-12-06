import sqlite3
from pathlib import Path

from flask import Blueprint, send_from_directory

# Спільні ресурси (шрифти, motion, three) для студентської панелі та Мафії.
ASSETS = Path(__file__).with_name("assets")


def connect(database):
    return sqlite3.connect(database, timeout=8)


def register(app):
    api = Blueprint("shared_assets", __name__)

    @api.get("/game/assets/<path:name>")
    def asset(name):
        return send_from_directory(ASSETS, name)

    app.register_blueprint(api)
