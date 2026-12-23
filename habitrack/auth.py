"""Sign up, log in, log out, and the no-signup demo."""
import functools
import re
import secrets

from flask import Blueprint, abort, g, jsonify, session
from psycopg.errors import UniqueViolation
from werkzeug.security import check_password_hash, generate_password_hash

from .db import get_db
from .demo import add_demo_habits
from .inputs import client_today, json_body

bp = Blueprint("auth", __name__, url_prefix="/api")

MAX_DEMOS = 300  # keeps someone from filling the database with sample charts
USERNAME = re.compile(r"[A-Za-z0-9_]{3,20}")


def load_user():
    g.user = None
    if "user_id" in session:
        g.user = get_db().execute(
            "SELECT id, username, is_demo FROM users WHERE id = %s", (session["user_id"],)
        ).fetchone()


def login_required(view):
    @functools.wraps(view)
    def wrapped(*args, **kwargs):
        if g.user is None:
            abort(401, "Log in first.")
        return view(*args, **kwargs)

    return wrapped


def start_session(user_id):
    session.clear()
    session["user_id"] = user_id


def credentials():
    body = json_body()
    username, password = body.get("username"), body.get("password")
    if not isinstance(username, str) or not isinstance(password, str):
        abort(400, "Enter a username and password.")
    return username.strip(), password


@bp.post("/signup")
def signup():
    username, password = credentials()
    if not USERNAME.fullmatch(username):
        abort(400, "Usernames are 3 to 20 letters, numbers or underscores.")
    if not 8 <= len(password) <= 200:
        abort(400, "Passwords need at least 8 characters.")

    try:
        user = get_db().execute(
            "INSERT INTO users (username, password_hash) VALUES (%s, %s) RETURNING id",
            (username, generate_password_hash(password)),
        ).fetchone()
    except UniqueViolation:
        abort(409, "That username is taken.")
    start_session(user["id"])
    return jsonify(username=username), 201


@bp.post("/login")
def login():
    username, password = credentials()
    user = get_db().execute(
        "SELECT id, username, password_hash FROM users WHERE lower(username) = lower(%s) AND NOT is_demo",
        (username,),
    ).fetchone()
    if user is None or not check_password_hash(user["password_hash"], password):
        abort(401, "Wrong username or password.")
    start_session(user["id"])
    return jsonify(username=user["username"])


@bp.post("/demo")
def demo():
    """Give the visitor a private throwaway account that already has data."""
    today = client_today()
    db = get_db()
    with db.transaction():  # all of it saves, or none of it does
        db.execute("DELETE FROM users WHERE is_demo AND created_at < now() - interval '1 day'")
        if db.execute("SELECT count(*) FROM users WHERE is_demo").fetchone()["count"] >= MAX_DEMOS:
            abort(503, "Too many sample charts are open right now. Try again later, or make an account.")
        user = db.execute(
            "INSERT INTO users (username, is_demo) VALUES (%s, TRUE) RETURNING id",
            (f"demo-{secrets.token_hex(6)}",),
        ).fetchone()
        add_demo_habits(db, user["id"], today)
    start_session(user["id"])
    return jsonify(username="demo"), 201


@bp.post("/logout")
def logout():
    session.clear()
    return "", 204
