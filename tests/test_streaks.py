from datetime import date, timedelta

from habitrack.streaks import best_streak, current_streak, goal_record

WED = date(2026, 12, 23)  # the week started Monday, December 21


def days_ago(*numbers):
    return [WED - timedelta(days=n) for n in numbers]


def test_no_checkins_means_no_streak():
    assert current_streak([], 7, WED) == 0
    assert best_streak([], 3) == 0


def test_daily_streak_counts_back_from_today():
    assert current_streak(days_ago(0, 1, 2), 7, WED) == 3


def test_daily_streak_survives_until_today_is_over():
    assert current_streak(days_ago(1, 2), 7, WED) == 2


def test_missing_a_full_day_resets_a_daily_streak():
    assert current_streak(days_ago(2, 3, 4), 7, WED) == 0


def test_daily_streak_crosses_a_new_year():
    days = [date(2026, 12, 30), date(2026, 12, 31), date(2027, 1, 1)]
    assert current_streak(days, 7, date(2027, 1, 1)) == 3


def test_same_day_twice_counts_once():
    assert current_streak(days_ago(0, 0), 7, WED) == 1
    assert current_streak(days_ago(0, 0), 2, WED) == 0


def test_weekly_streak_ignores_the_unfinished_week():
    # 0 of 2 so far this week, 2 of 2 in each of the last two weeks
    assert current_streak(days_ago(3, 5, 10, 12), 2, WED) == 2


def test_weekly_streak_includes_this_week_once_the_goal_is_met():
    assert current_streak(days_ago(0, 1, 3, 5), 2, WED) == 2


def test_missing_a_week_resets_a_weekly_streak():
    assert current_streak(days_ago(10, 12), 2, WED) == 0


def test_sunday_and_monday_are_different_weeks():
    sunday, monday = date(2026, 12, 20), date(2026, 12, 21)
    assert current_streak([sunday, monday], 2, WED) == 0
    assert current_streak([sunday, monday], 1, WED) == 2


def test_best_streak_remembers_an_older_longer_run():
    assert best_streak(days_ago(0, 1, 10, 11, 12, 13), 7) == 4


def test_goal_record_counts_days_since_the_first_checkin():
    assert goal_record(days_ago(0, 1, 4), 7, WED) == (3, 5)
    assert goal_record([], 7, WED) == (0, 0)


def test_goal_record_leaves_out_a_week_in_progress():
    # Two weeks ago reached the goal, last week didn't, this week isn't over.
    days = days_ago(0, 3, 10, 12)
    assert goal_record(days, 2, WED) == (1, 2)
    assert goal_record(days + days_ago(1), 2, WED) == (2, 3)
