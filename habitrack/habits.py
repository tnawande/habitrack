"""The habits API. Every query is limited to the logged-in user's own habits."""
from collections import defaultdict

from flask import Blueprint, abort, g, jsonify

from . import streaks
from .auth import login_required
from .db import get_db
from .inputs import client_today, json_body, parse_day

bp = Blueprint("habits", __name__, url_prefix="/api/habits")

COLORS = 6
MAX_HABITS = 30


def find_habit(habit_id):
    habit = get_db().execute(
        "SELECT * FROM habits WHERE id = %s AND user_id = %s", (habit_id, g.user["id"])
    ).fetchone()
    if habit is None:
        abort(404, "That habit doesn't exist.")
    return habit


def days_done(habit_id):
    rows = get_db().execute("SELECT day FROM checkins WHERE habit_id = %s", (habit_id,))
    return [row["day"] for row in rows]


def to_json(habit, days, today):
    reached, total = streaks.goal_record(days, habit["goal"], today)
    return {
        "id": habit["id"],
        "name": habit["name"],
        "goal": habit["goal"],
        "color": habit["color"],
        "streak": streaks.current_streak(days, habit["goal"], today),
        "best_streak": streaks.best_streak(days, habit["goal"]),
        "reached": reached,
        "total": total,
        "days": sorted(d.isoformat() for d in days),
    }


def clean_name(value):
    name = " ".join(value.split()) if isinstance(value, str) else ""
    if not 1 <= len(name) <= 40:
        abort(400, "Give the habit a name of up to 40 characters.")
    return name


def clean_goal(value):
    if type(value) is not int or not 1 <= value <= 7:
        abort(400, "Goals are 1 to 7 days a week.")
    return value


@bp.get("")
@login_required
def list_habits():
    today = client_today()
    db = get_db()
    habits = db.execute(
        "SELECT * FROM habits WHERE user_id = %s ORDER BY id", (g.user["id"],)
    ).fetchall()

    # One query for every check-in, instead of one query per habit.
    days = defaultdict(list)
    for row in db.execute(
        """SELECT c.habit_id, c.day
           FROM checkins c
           JOIN habits h ON h.id = c.habit_id
           WHERE h.user_id = %s""",
        (g.user["id"],),
    ):
        days[row["habit_id"]].append(row["day"])

    return jsonify([to_json(h, days[h["id"]], today) for h in habits])


@bp.post("")
@login_required
def create_habit():
    body = json_body()
    name, goal = clean_name(body.get("name")), clean_goal(body.get("goal"))
    db = get_db()
    colors = [row["color"] for row in db.execute(
        "SELECT color FROM habits WHERE user_id = %s ORDER BY id", (g.user["id"],)
    )]
    if len(colors) >= MAX_HABITS:
        abort(400, f"You can track up to {MAX_HABITS} habits.")

    color = (colors[-1] + 1) % COLORS if colors else 0
    habit = db.execute(
        "INSERT INTO habits (user_id, name, goal, color) VALUES (%s, %s, %s, %s) RETURNING *",
        (g.user["id"], name, goal, color),
    ).fetchone()
    return jsonify(to_json(habit, [], client_today())), 201


@bp.patch("/<int:habit_id>")
@login_required
def update_habit(habit_id):
    habit, body = find_habit(habit_id), json_body()
    name = clean_name(body["name"]) if "name" in body else habit["name"]
    goal = clean_goal(body["goal"]) if "goal" in body else habit["goal"]
    habit = get_db().execute(
        "UPDATE habits SET name = %s, goal = %s WHERE id = %s RETURNING *", (name, goal, habit_id)
    ).fetchone()
    return jsonify(to_json(habit, days_done(habit_id), client_today()))


@bp.delete("/<int:habit_id>")
@login_required
def delete_habit(habit_id):
    find_habit(habit_id)
    get_db().execute("DELETE FROM habits WHERE id = %s", (habit_id,))  # check-ins cascade
    return "", 204


# PUT and DELETE set a day to done or not done. Sending the same request twice
# gives the same result, so a double click can't add two check-ins.
@bp.put("/<int:habit_id>/days/<day>")
@login_required
def check_day(habit_id, day):
    habit, day, today = find_habit(habit_id), parse_day(day), client_today()
    if day > today:
        abort(400, "You can't check off a day that hasn't happened yet.")
    get_db().execute(
        "INSERT INTO checkins (habit_id, day) VALUES (%s, %s) ON CONFLICT DO NOTHING", (habit_id, day)
    )
    return jsonify(to_json(habit, days_done(habit_id), today))


@bp.delete("/<int:habit_id>/days/<day>")
@login_required
def uncheck_day(habit_id, day):
    habit, day, today = find_habit(habit_id), parse_day(day), client_today()
    get_db().execute("DELETE FROM checkins WHERE habit_id = %s AND day = %s", (habit_id, day))
    return jsonify(to_json(habit, days_done(habit_id), today))
