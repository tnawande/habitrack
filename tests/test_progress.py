from datetime import datetime, timedelta, timezone

TODAY = datetime.now(timezone.utc).date()
MONDAY = TODAY - timedelta(days=TODAY.weekday())


def add(client, name, goal, days):
    habit = client.post("/api/habits", json={"name": name, "goal": goal}).get_json()
    for day in days:
        client.put(f"/api/habits/{habit['id']}/days/{day}", json={})
    return habit


def weeks_ago(weeks, *weekdays):
    return [MONDAY - timedelta(weeks=weeks) + timedelta(days=d) for d in weekdays]


def test_no_checkins_gives_empty_lists(user):
    add(user, "Gym", 3, [])
    data = user.get("/api/progress").get_json()
    assert data == {"weeks": [], "months": [], "habits": [], "habit_weeks": [], "days": {}}


def test_missed_weeks_count_and_extra_days_do_not(user):
    # Goal of 2: did 3 three weeks ago, 0 two weeks ago, 1 last week.
    add(user, "Gym", 2, weeks_ago(3, 0, 2, 6) + weeks_ago(1, 4))
    weeks = user.get("/api/progress").get_json()["weeks"]
    assert [(w["done"], w["planned"]) for w in weeks] == [(2, 2), (0, 2), (1, 2), (0, 2)]
    assert weeks[0]["week"] == str(MONDAY - timedelta(weeks=3))


def test_habits_are_ranked_without_this_week(user):
    add(user, "Sometimes", 2, weeks_ago(1, 0) + [TODAY])
    add(user, "Always", 2, weeks_ago(1, 0, 6))
    habits = user.get("/api/progress").get_json()["habits"]
    assert [(h["name"], h["done"], h["planned"]) for h in habits] == [("Always", 2, 2), ("Sometimes", 1, 2)]


def test_months_add_up_to_the_finished_weeks(user):
    add(user, "Read", 7, [d for w in range(1, 9) for d in weeks_ago(w, 0, 3)])
    data = user.get("/api/progress").get_json()
    assert sum(m["done"] for m in data["months"]) == 16
    assert sum(m["planned"] for m in data["months"]) == 8 * 7


def test_heatmap_counts_habits_per_day(user):
    day = MONDAY - timedelta(days=3)
    add(user, "Gym", 3, [day])
    add(user, "Read", 7, [day, day - timedelta(days=1)])
    days = user.get("/api/progress").get_json()["days"]
    assert days == {str(day): 2, str(day - timedelta(days=1)): 1}


def test_progress_is_private(user, client):
    add(user, "Gym", 3, [TODAY])
    assert client.get("/api/progress").status_code == 401
    client.post("/api/signup", json={"username": "someone_else", "password": "long enough"})
    assert client.get("/api/progress").get_json()["weeks"] == []
