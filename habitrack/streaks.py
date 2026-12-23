"""Streak and progress math. No Flask or database code, so it is easy to test.

A habit's goal is the number of days per week it should be done.
- Goal 7 (every day): the streak counts days in a row.
- Goal 1 to 6: the streak counts weeks in a row that reached the goal.
Weeks start on Monday.
"""
from collections import Counter
from datetime import timedelta

DAY = timedelta(days=1)
WEEK = timedelta(days=7)


def week_start(day):
    return day - timedelta(days=day.weekday())


def successes(days, goal):
    """The days (goal 7) or week starts (goal 1 to 6) that count for a streak."""
    if goal == 7:
        return set(days)
    per_week = Counter(week_start(d) for d in set(days))
    return {week for week, count in per_week.items() if count >= goal}


def current_streak(days, goal, today):
    hits = successes(days, goal)
    step = DAY if goal == 7 else WEEK
    period = today if goal == 7 else week_start(today)

    # Today (or this week) isn't over, so not being done yet doesn't end a streak.
    if period not in hits:
        period -= step

    streak = 0
    while period in hits:
        streak += 1
        period -= step
    return streak


def best_streak(days, goal):
    hits = successes(days, goal)
    step = DAY if goal == 7 else WEEK
    best = 0
    for period in hits:
        if period - step in hits:
            continue  # not the start of a run
        length = 1
        while period + step * length in hits:
            length += 1
        best = max(best, length)
    return best


def goal_record(days, goal, today):
    """How often the goal was reached since the first check-in: (reached, total).

    Counts days for an everyday goal and weeks for the rest. The current day or
    week only counts once it's done, so an unfinished one isn't a miss.
    """
    if not days:
        return 0, 0
    hits = successes(days, goal)
    step = DAY if goal == 7 else WEEK
    first = min(days) if goal == 7 else week_start(min(days))
    current = today if goal == 7 else week_start(today)
    total = (current - first) // step + (current in hits)
    return len(hits), total
