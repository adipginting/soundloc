CREATE TABLE clips (
    id               UUID PRIMARY KEY,
    title            VARCHAR(255)  NOT NULL,
    description      VARCHAR(2000),
    latitude         DOUBLE PRECISION NOT NULL,
    longitude        DOUBLE PRECISION NOT NULL,
    place_name       VARCHAR(255),
    country          VARCHAR(255),
    author           VARCHAR(255),
    license          VARCHAR(255),
    source_url       VARCHAR(1000),
    audio_file       VARCHAR(1000) NOT NULL,
    duration_seconds INTEGER,
    created_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT clips_audio_file_key UNIQUE (audio_file)
);

CREATE TABLE game_sessions (
    id          UUID PRIMARY KEY,
    device_id   VARCHAR(255),
    status      VARCHAR(32) NOT NULL,
    total_score INTEGER     NOT NULL DEFAULT 0,
    started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ
);

CREATE TABLE rounds (
    id          UUID PRIMARY KEY,
    session_id  UUID NOT NULL REFERENCES game_sessions (id) ON DELETE CASCADE,
    clip_id     UUID NOT NULL REFERENCES clips (id),
    round_index INTEGER      NOT NULL,
    guess_lat   DOUBLE PRECISION,
    guess_lon   DOUBLE PRECISION,
    distance_km DOUBLE PRECISION,
    score       INTEGER,
    answered_at TIMESTAMPTZ,
    CONSTRAINT rounds_session_index_key UNIQUE (session_id, round_index)
);

CREATE INDEX rounds_session_id_idx ON rounds (session_id);
