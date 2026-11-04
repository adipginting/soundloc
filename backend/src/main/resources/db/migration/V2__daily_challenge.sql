ALTER TABLE game_sessions
    ADD COLUMN mode VARCHAR(16) NOT NULL DEFAULT 'CLASSIC';

ALTER TABLE game_sessions
    ADD COLUMN daily_date DATE;

CREATE INDEX game_sessions_daily_date_idx ON game_sessions (daily_date);

-- One daily attempt per device (anonymous players without a device id are exempt).
CREATE UNIQUE INDEX game_sessions_daily_device_key
    ON game_sessions (daily_date, device_id)
    WHERE daily_date IS NOT NULL AND device_id IS NOT NULL;

CREATE INDEX game_sessions_leaderboard_idx
    ON game_sessions (mode, daily_date, status, total_score DESC);
