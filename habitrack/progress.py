"""The numbers behind the Progress page, worked out in SQL.

A week's rate is days done out of days planned. Someone with a goal of 4 who
goes 5 times gets 4 of 4, so extra days on one habit can't hide a miss on another.
"""
from datetime import timedelta

from flask import Blueprint, g, jsonify

from .auth import login_required
from .db import get_db
from .inputs import client_today
from .streaks import week_start

bp = Blueprint("progress", __name__, url_prefix="/api/progress")

# One row per habit per week, from the week of its first check-in to this one.
# Weeks with nothing done have to be in there too, or missed weeks wouldn't
# count. So generate_series lists every week first, and check-ins are LEFT JOINed.
HABIT_WEEKS = """
WITH done AS (
    SELECT c.habit_id,
           date_trunc('week', c.day)::date AS week,  -- the Monday of that week
           COUNT(*) AS days
    FROM checkins c
    JOIN habits h ON h.id = c.habit_id
    WHERE h.user_id = %(user)s AND c.day <= %(today)s
    GROUP BY c.habit_id, week
),
starts AS (
    SELECT habit_id, MIN(week) AS first_week FROM done GROUP BY habit_id
),
habit_weeks AS (
    SELECT habit_id, generate_series(first_week, %(this_week)s, interval '7 days')::date AS week
    FROM starts
),
totals AS (
    SELECT hw.habit_id, hw.week, h.goal AS planned, LEAST(COALESCE(d.days, 0), h.goal)::int AS done
    FROM habit_weeks hw
    JOIN habits h ON h.id = hw.habit_id
    LEFT JOIN done d ON d.habit_id = hw.habit_id AND d.week = hw.week
)
"""

BY_WEEK = HABIT_WEEKS + """
SELECT week::text, SUM(done) AS done, SUM(planned) AS planned
FROM totals
GROUP BY week
ORDER BY week
"""

# A week belongs to the month its Monday is in. This week isn't over, so it's left out.
BY_MONTH = HABIT_WEEKS + """
SELECT to_char(week, 'YYYY-MM') AS month, SUM(done) AS done, SUM(planned) AS planned
FROM totals
WHERE week < %(this_week)s
GROUP BY month
ORDER BY month
"""

# Most consistent first.
BY_HABIT = HABIT_WEEKS + """
SELECT h.id, h.name, h.goal, h.color, SUM(t.done) AS done, SUM(t.planned) AS planned
FROM totals t
JOIN habits h ON h.id = t.habit_id
WHERE t.week < %(this_week)s
GROUP BY h.id
ORDER BY 1.0 * SUM(t.done) / SUM(t.planned) DESC, h.id
"""

EACH_WEEK = HABIT_WEEKS + """
SELECT habit_id, week::text, done
FROM totals
WHERE week >= %(chart_start)s
"""

BY_DAY = """
SELECT c.day::text, COUNT(*) AS habits
FROM checkins c
JOIN habits h ON h.id = c.habit_id
WHERE h.user_id = %(user)s AND c.day BETWEEN %(year_start)s AND %(today)s
GROUP BY c.day
"""


@bp.get("")
@login_required
def progress():
    today = client_today()
    this_week = week_start(today)
    values = {
        "user": g.user["id"],
        "today": today,
        "this_week": this_week,
        "chart_start": this_week - timedelta(weeks=39),
        "year_start": this_week - timedelta(weeks=51),
    }

    def rows(query):
        return get_db().execute(query, values).fetchall()

    return jsonify(
        weeks=rows(BY_WEEK),
        months=rows(BY_MONTH),
        habits=rows(BY_HABIT),
        habit_weeks=rows(EACH_WEEK),
        days={row["day"]: row["habits"] for row in rows(BY_DAY)},
    )
