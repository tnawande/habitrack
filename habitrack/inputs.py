"""Helpers for reading and checking what the browser sends."""
from datetime import date, datetime, timedelta, timezone

from flask import abort, request


def json_body():
    body = request.get_json()
    if not isinstance(body, dict):
        abort(400, "Send a JSON object.")
    return body


def parse_day(text):
    try:
        day = date.fromisoformat(text)
    except (TypeError, ValueError):
        abort(400, "Dates look like 2026-12-23.")
    return day


def client_today():
    """The user's own date, sent as ?today=YYYY-MM-DD.

    At 9 pm in Waterloo it is already tomorrow in UTC, so the server can't use
    its own clock. Time zones are never more than a day away from UTC, so any
    other date is rejected.
    """
    utc_today = datetime.now(timezone.utc).date()
    if "today" not in request.args:
        return utc_today
    today = parse_day(request.args["today"])
    if abs(today - utc_today) > timedelta(days=1):
        abort(400, "Your device's date looks wrong.")
    return today
