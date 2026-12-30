# Architecture

## Stack

- **Backend:** Node.js 22, TypeScript, Fastify, PostgreSQL 16 (`pg`), SQL migrations
  (`backend/sql`), JWT (HS256, `jsonwebtoken`), scrypt password hashing,
  `@fastify/websocket` multiplayer, Prometheus metrics (`prom-client`), pino logs.
- **Frontend:** Vue 3 + TypeScript, Vite, Pinia, Vue Router, Leaflet (OSM tiles),
  pino (browser logging), Vitest.
- **Infra:** Docker Compose (db, backend, frontend), an observability overlay, and CI
  on GitLab and GitHub.

## Core invariant

The backend is the only source of truth. A clip's coordinates are **never** sent to a
client before a guess is submitted, and all scoring is computed server-side. The
`ClipAudio` DTO (what clients see) deliberately has no coordinates.

## Repository layout

```
backend/      Node.js + TypeScript API (Fastify)
frontend/     Vue 3 SPA
data/         manifest.yml + clips/ + tiles/ (audio and tiles are gitignored)
observability/ OTel collector, Prometheus, Grafana provisioning
docs/         this documentation
docker-compose.yml
docker-compose.observability.yml
```

## Backend modules (`backend/src`)

| Folder | Responsibility |
| --- | --- |
| `clip/` | `Clip` types + repository (recording + true coordinates) |
| `game/` | Sessions, rounds, scoring, classic + daily + leaderboards, view mapping |
| `user/` | Accounts, profile stats |
| `auth/` | JWT issue/verify, auth helpers, scrypt passwords, register/login |
| `multiplayer/` | In-memory rooms + WebSocket handler |
| `content/` | Manifest importer + synthetic dev seeder |
| `config/` | Env properties, PostgreSQL pool + SQL migration runner |
| `common/` | HTTP errors + validation error handler |
| `geo/` | Haversine distance |
| `telemetry.ts` | Health, Prometheus metrics, browser log ingest |

## Data model (SQL migrations)

- `V1__init.sql`: `clips`, `game_sessions`, `rounds`.
- `V2__daily_challenge.sql`: `game_sessions.mode`, `daily_date`; per-device daily uniqueness.
- `V3__accounts.sql`: `users`, `game_sessions.user_id`; per-account daily uniqueness;
  best-score index.

Key entities:

- `Clip` — title, description, lat/lon, place, country, attribution, `audio_file`,
  duration.
- `GameSession` — device id, optional user id, `mode` (CLASSIC/DAILY), optional
  `daily_date`, `status`, `total_score`, timestamps.
- `Round` — session, clip, index, guess lat/lon, distance, score, answered-at.
- `User` — email (unique, case-insensitive), display name, scrypt hash.

The schema is owned by the SQL files in `backend/sql/` (`V1__init.sql`,
`V2__daily_challenge.sql`, `V3__accounts.sql`), applied at startup and tracked in
`schema_migrations`.

## Scoring

```
points = round(maxRoundPoints * exp(-distanceKm / scoreScaleKm))
```

Defaults: `maxRoundPoints = 5000`, `scoreScaleKm = 1500`, `roundsPerGame = 5`
(environment variables read by `backend/src/config/properties.ts`).

## HTTP API

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/api/health` | – | liveness |
| GET | `/api/config` | – | runtime config (map tiles + game constants) |
| POST | `/api/games` | optional | classic game; returns rounds without coordinates |
| POST | `/api/games/{id}/rounds/{i}/guess` | optional | `{lat,lon}` → distance, score, answer |
| GET | `/api/games/{id}` | – | full summary (powers result + share views) |
| POST | `/api/daily` | optional | today's shared challenge; idempotent per account/device |
| GET | `/api/daily/leaderboard` | – | today's finished scores |
| GET | `/api/leaderboard` | – | all-time best score per account |
| POST | `/api/auth/register` · `/api/auth/login` | – | returns JWT |
| GET | `/api/auth/me` | Bearer | current account |
| GET | `/api/me` | Bearer | profile: best/average score, games played, recent games |
| POST | `/api/telemetry/logs` | – | browser log ingest (untrusted) |
| GET | `/media/{file}` | – | audio (HTTP range supported) |
| GET | `/tiles/{z}/{x}/{y}.png` | – | optional self-hosted tiles |
| GET | `/actuator/{health,prometheus}` | – | ops endpoints |

Optional header `X-Device-Id` scopes anonymous play. A valid
`Authorization: Bearer <jwt>` attributes new games to the account.

## Multiplayer WebSocket (`/ws/game`)

Handshake query params: `name`, `deviceId`, optional `token` (JWT). An account display
name overrides `name`.

Client → server: `create`, `join {code}`, `rejoin {code, token}`, `start`, `rematch`,
`guess {roundIndex, lat, lon}`, `next`, `leave`.

Server → client: `welcome {playerId, name, reconnectToken}`, `room`, `round`, `reveal`,
`finished`, `playerDisconnected`, `playerReconnected`, `gameAborted`, `error`.

Behaviour:

- 2–4 players. Clips chosen once at `start`; the reveal is simultaneous.
- Coordinates stay server-side until all **connected** players have guessed.
- A disconnected player keeps their seat for a grace period and can `rejoin` with their
  token; the server replays current state.
- A `@Scheduled` reaper drops long-disconnected players, aborts games below two connected
  players, reassigns host, and removes idle rooms (`soundloc.multiplayer.*`).
- **In-memory only** → single instance. Multiple replicas need sticky sessions or a shared store.

## Frontend structure

- `api/client.ts` — fetch wrapper, device id, bearer token, pino warnings.
- `api/multiplayer.ts` — JSON WebSocket wrapper with `onMessage`/`onClose`.
- `api/config.ts` — cached `GET /api/config` (tile source) with OSM fallback.
- `stores/` — `game`, `auth`, `multiplayer` (Pinia).
- `views/` — Landing, Game, Result, Final, Leaderboard, Login, Profile, Multiplayer,
  Share.
- `components/` — `AppHeader`, `MapPanel` (Leaflet, supports arbitrary markers),
  `AudioPlayer`, `Waveform`.
- `lib/logger.ts` — pino; `warn+` shipped best-effort to `/api/telemetry/logs`.

Routing: `/`, `/play`, `/result`, `/final`, `/leaderboard`, `/login`, `/profile`,
`/multiplayer`, `/share/:sessionId`.
