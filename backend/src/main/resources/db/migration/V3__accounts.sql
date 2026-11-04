CREATE TABLE users (
    id            UUID PRIMARY KEY,
    email         VARCHAR(320) NOT NULL,
    display_name  VARCHAR(100) NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX users_email_key ON users (LOWER(email));

ALTER TABLE game_sessions
    ADD COLUMN user_id UUID REFERENCES users (id);

CREATE INDEX game_sessions_user_id_idx ON game_sessions (user_id);

-- All-time leaderboard: best finished score per account.
CREATE INDEX game_sessions_user_best_idx
    ON game_sessions (user_id, total_score DESC)
    WHERE user_id IS NOT NULL AND status = 'FINISHED';

-- One daily attempt per account, regardless of device.
CREATE UNIQUE INDEX game_sessions_daily_user_key
    ON game_sessions (daily_date, user_id)
    WHERE daily_date IS NOT NULL AND user_id IS NOT NULL;
