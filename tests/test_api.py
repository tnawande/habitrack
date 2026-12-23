from datetime import datetime, timedelta, timezone

import pytest

TODAY = datetime.now(timezone.utc).date()


def add_habit(client, name="Gym", goal=7):
    return client.post("/api/habits", json={"name": name, "goal": goal}).get_json()


def check(client, habit, day=TODAY):
    return client.put(f"/api/habits/{habit['id']}/days/{day}", json={})


def uncheck(client, habit, day=TODAY):
    return client.delete(f"/api/habits/{habit['id']}/days/{day}", json={})


# Accounts

def test_signup_logout_login(client):
    account = {"username": "sam", "password": "long enough"}
    assert client.post("/api/signup", json=account).status_code == 201
    assert client.get("/api/habits").status_code == 200
    client.post("/api/logout", json={})
    assert client.get("/api/habits").status_code == 401
    assert client.post("/api/login", json=account).status_code == 200
    assert client.get("/api/habits").status_code == 200


def test_wrong_password_is_rejected(user, client):
    response = client.post("/api/login", json={"username": "tanishk", "password": "wrong"})
    assert response.status_code == 401


def test_usernames_are_unique_ignoring_case(user, client):
    response = client.post("/api/signup", json={"username": "TANISHK", "password": "long enough"})
    assert response.status_code == 409


def test_passwords_are_not_stored_as_text(user, app):
    from habitrack.db import get_db
    with app.app_context():
        stored = get_db().execute("SELECT password_hash FROM users").fetchone()["password_hash"]
    assert "correct horse" not in stored


# Habits

def test_create_edit_delete(user):
    habit = add_habit(user, "  Read   20 pages ", 7)
    assert habit["name"] == "Read 20 pages"

    edited = user.patch(f"/api/habits/{habit['id']}", json={"goal": 3}).get_json()
    assert (edited["name"], edited["goal"]) == ("Read 20 pages", 3)

    assert user.delete(f"/api/habits/{habit['id']}", json={}).status_code == 204
    assert user.get("/api/habits").get_json() == []


@pytest.mark.parametrize("body", [
    {"name": "", "goal": 3},
    {"name": "x" * 41, "goal": 3},
    {"name": "Gym", "goal": 0},
    {"name": "Gym", "goal": 8},
    {"name": "Gym", "goal": "3"},
    {"name": "Gym"},
    ["Gym", 3],
])
def test_bad_habits_are_rejected(user, body):
    assert user.post("/api/habits", json=body).status_code == 400


def test_checking_a_day_updates_the_streak(user):
    habit = add_habit(user)
    check(user, habit, TODAY - timedelta(days=1))
    assert check(user, habit).get_json()["streak"] == 2
    assert uncheck(user, habit).get_json()["streak"] == 1


def test_checking_the_same_day_twice_counts_once(user):
    habit = add_habit(user)
    check(user, habit)
    assert check(user, habit).get_json()["days"] == [TODAY.isoformat()]


def test_future_and_invalid_days_are_rejected(user):
    habit = add_habit(user)
    assert check(user, habit, TODAY + timedelta(days=2)).status_code == 400
    assert check(user, habit, "2026-02-30").status_code == 400


def test_users_cannot_touch_each_others_habits(user, client):
    habit = add_habit(user)
    client.post("/api/signup", json={"username": "someone_else", "password": "long enough"})
    url = f"/api/habits/{habit['id']}"
    assert client.get("/api/habits").get_json() == []
    assert client.patch(url, json={"name": "Mine now"}).status_code == 404
    assert client.delete(url, json={}).status_code == 404
    assert check(client, habit).status_code == 404
    assert user.get("/api/habits").get_json()[0]["name"] == "Gym"


def test_form_posts_from_other_sites_are_blocked(user):
    response = user.post("/api/habits", data={"name": "Forged", "goal": 1})
    assert response.status_code == 415


# Demo and pages

def test_each_demo_is_private_and_leaves_today_open(app):
    first, second = app.test_client(), app.test_client()
    for visitor in (first, second):
        assert visitor.post("/api/demo", json={}).status_code == 201
    habits = first.get("/api/habits").get_json()
    assert len(habits) == 6
    assert all(TODAY.isoformat() not in h["days"] for h in habits)
    assert all(h["streak"] > 0 for h in habits)

    first.delete(f"/api/habits/{habits[0]['id']}", json={})
    assert len(second.get("/api/habits").get_json()) == 6


def test_sample_charts_are_capped(app, client, monkeypatch):
    monkeypatch.setattr("habitrack.auth.MAX_DEMOS", 1)
    assert client.post("/api/demo", json={}).status_code == 201
    assert app.test_client().post("/api/demo", json={}).status_code == 503


def test_pages_redirect_based_on_login(user, client):
    assert client.get("/").status_code == 200
    assert client.get("/habits").location == "/"
    assert user.get("/habits").status_code == 200
    assert user.get("/").location == "/habits"
