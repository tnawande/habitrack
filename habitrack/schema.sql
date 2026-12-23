CREATE TABLE IF NOT EXISTS users (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username      TEXT NOT NULL,
    password_hash TEXT,                           -- NULL for sample charts
    is_demo       BOOLEAN NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Makes "Sam" and "sam" the same username.
CREATE UNIQUE INDEX IF NOT EXISTS users_username ON users (lower(username));

CREATE TABLE IF NOT EXISTS habits (
    id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name    TEXT NOT NULL,
    goal    INTEGER NOT NULL CHECK (goal BETWEEN 1 AND 7),  -- days per week
    color   INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS habits_by_user ON habits (user_id);

-- One row per habit per day it was done. The primary key stops the same day
-- from being counted twice.
CREATE TABLE IF NOT EXISTS checkins (
    habit_id BIGINT NOT NULL REFERENCES habits (id) ON DELETE CASCADE,
    day      DATE NOT NULL,
    PRIMARY KEY (habit_id, day)
);
