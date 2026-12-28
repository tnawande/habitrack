# HabiTrack

A habit tracker with a REST API, a PostgreSQL database and automated tests. It works like a paper habit chart: give each habit a goal, colour in the days you do it, and it keeps count of your streaks.

**Live: [habitrack-eight.vercel.app](https://habitrack-eight.vercel.app)**. Click **Open the sample chart** to look around without signing up.

![One week of six habits, with the weeks on either side peeking in](docs/chart.png)

There are three ways to look at it: **Week** is a panel you swipe through one week at a time, **Month** puts the whole month on one chart and **Year** shows every habit's last 52 weeks.

The first version was a project at the SpurHacks hackathon. This is a full rebuild from December 2026 that adds accounts, the API, the database and the tests.

**Built with:** Python, Flask, PostgreSQL, Docker, JavaScript, HTML, CSS and pytest. The frontend has no framework. It runs on Vercel with a Neon database, and GitHub Actions runs the tests and starts the Docker version on every push.

## Run it with Docker

```
docker compose up
```

Then open http://localhost:8000. This starts the app and a PostgreSQL database in two containers, so [Docker](https://www.docker.com/products/docker-desktop/) is the only thing to install. Your habits are kept when you stop it.

The [`Dockerfile`](Dockerfile) is the recipe for the app's container, and [`compose.yaml`](compose.yaml) connects it to the database.

## Run it without Docker

Needs Python 3.9 or newer and a PostgreSQL database.

```
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env        # then put your database URL in .env
flask init-db               # creates the tables
flask run --port 8000
```

Then open http://127.0.0.1:8000.

The tests empty the database they run on, so give them their own:

```
createdb habitrack_test
python -m pytest
```

## How streaks work

- A goal of every day counts **days** in a row.
- A goal of 1 to 6 days a week counts **weeks** in a row that reached the goal. Weeks start on Monday.
- Today isn't over yet, so a streak only ends after a full day (or week) is missed.

The math is in [`streaks.py`](habitrack/streaks.py), separate from the web and database code so it can be tested on its own.

## Progress page

![Completion rates, a week by week chart and a yearly heatmap](docs/progress.png)

The rates, the ranking and the heatmap counts are worked out in SQL, in [`progress.py`](habitrack/progress.py). The query lists every week since a habit started with `generate_series`, then `LEFT JOIN`s the check-ins, so weeks with nothing done still count as misses.

## API

All requests and responses are JSON. Everything under `/api/habits` and `/api/progress` needs a login.

| Method | Path | What it does |
|---|---|---|
| POST | `/api/signup` | Create an account |
| POST | `/api/login` | Log in |
| POST | `/api/logout` | Log out |
| POST | `/api/demo` | Start a demo account |
| GET | `/api/habits` | List your habits with their days and streaks |
| POST | `/api/habits` | Add a habit |
| PATCH | `/api/habits/<id>` | Change its name or goal |
| DELETE | `/api/habits/<id>` | Delete it and its check-ins |
| PUT | `/api/habits/<id>/days/<date>` | Mark a day done |
| DELETE | `/api/habits/<id>/days/<date>` | Mark a day not done |
| GET | `/api/progress` | Weekly and monthly rates, habits ranked by consistency, and habits done per day |

## Design decisions

- **Streaks are drawn as lines.** Days next to each other join into one marker stroke, so a missed day is a gap you can see. Each stroke is an SVG path from [`marker.js`](public/static/marker.js), with a wobble worked out from the habit and the date so it keeps its shape.
- **PUT for check-ins.** Marking a day done twice has the same result as doing it once, so a double click can't count a day twice. The primary key on `(habit_id, day)` enforces it in the database too.
- **The browser sends its own date.** At 9 pm in Waterloo it's already tomorrow in UTC, so a server clock would put evening check-ins on the wrong day. The server rejects dates more than a day away from its own.
- **Every query checks the owner.** Asking for someone else's habit gives a 404, the same as one that doesn't exist.
- **Passwords are hashed** with a separate salt for each user.

## Limits

- There's no password reset, because accounts don't have an email address.
- Failed logins aren't rate limited.
