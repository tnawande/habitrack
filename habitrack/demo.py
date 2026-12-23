"""Sample habits for the demo account."""
import random
from datetime import timedelta

from .streaks import week_start

# name, goal, weekdays it usually happens on (Monday is 0), chance of doing it, seed.
# The seeds were picked so each habit has a current streak and a few misses.
SAMPLES = [
    ("Read 20 pages", 7, range(7), 0.93, 3),
    ("Gym", 4, (0, 1, 3, 4, 5), 0.86, 9),
    ("Practice SQL", 3, (0, 2, 3, 6), 0.85, 2),
    ("Bed by midnight", 5, (0, 1, 2, 3, 4, 6), 0.88, 4),
    ("Cook dinner", 2, (1, 3, 6), 0.8, 3),
    ("Call home", 1, (6,), 0.88, 0),
]
WEEKS = 38


def add_demo_habits(db, user_id, today):
    first = week_start(today) - timedelta(weeks=WEEKS - 1)
    for color, (name, goal, weekdays, chance, seed) in enumerate(SAMPLES):
        rng = random.Random(seed)
        habit = db.execute(
            "INSERT INTO habits (user_id, name, goal, color) VALUES (%s, %s, %s, %s) RETURNING id",
            (user_id, name, goal, color),
        ).fetchone()
        # Stops at yesterday, so today is left for the visitor to fill in.
        days = [first + timedelta(days=n) for n in range((today - first).days)]
        done = [d for d in days if d.weekday() in weekdays and rng.random() < chance]
        # One insert for the whole list, instead of a trip to the database per day.
        db.execute(
            "INSERT INTO checkins (habit_id, day) SELECT %s, unnest(%s::date[])", (habit["id"], done)
        )
