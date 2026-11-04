# SoundLoc

A geography game in the spirit of GeoGuessr — but you locate the world by **sound**.
Listen to a real field recording, drop a pin on the map, and find out how close you got.

- **Backend:** Java 21, Spring Boot 3, PostgreSQL, Flyway
- **Frontend:** Vue 3, TypeScript, Vite, Pinia, Vue Router, Leaflet + OpenStreetMap
- **Audio:** Creative Commons field recordings, served from a media volume with HTTP range support

## Core principle

The backend is the only source of truth. A clip's coordinates are **never** sent to the
client until a guess has been submitted, so the game cannot be cheated from the browser.
All scoring is computed server-side.

## Documentation

See [`docs/`](docs/README.md) for the hand-off notes: architecture, development,
operations, design (Penpot), the decision log, and the roadmap.

## How a game works

1. `POST /api/games` — the server picks N random clips and returns their metadata **without coordinates**.
2. The player listens, drops a pin, and submits.
3. `POST /api/games/{sessionId}/rounds/{roundIndex}/guess` — the server computes the
   great-circle distance, awards points, reveals the answer, and returns the running total.
4. After the last round the game is marked finished and the full summary is available.

Scoring uses exponential decay:

```
points = round(maxRoundPoints * exp(-distanceKm / scoreScaleKm))
```

Defaults: `maxRoundPoints = 5000`, `scoreScaleKm = 1500`, `roundsPerGame = 5`.
A perfect guess scores the maximum.

## Daily challenge

`POST /api/daily` returns a game whose clips are seeded by the current UTC date, so every
player hears the same recordings and scores are comparable. Each device may play once per
day — repeat calls return the same session. Finishing the challenge adds you to
`GET /api/daily/leaderboard`, which ranks today's finished games by score.

## Dev seeder

`SOUNDLOC_DEV_SEED=true` generates eight short synthetic WAV ambiences into the media
directory and seeds one clip per file, so a fresh checkout is playable without sourcing
any audio. It only creates files that do not already exist and is safe to re-run.
These are deliberately abstract soundscapes, not real recordings.

```bash
cd backend
SOUNDLOC_DEV_SEED=true mvn spring-boot:run
```

## Quick start (Docker Compose)

```bash
cp .env.example .env
docker compose up --build
```

- Frontend: http://localhost:8081
- API: http://localhost:8080/api/health
- Postgres: localhost:5432

The game needs clips. Either:

- **Just want to try it?** Start with synthetic placeholder ambiences:
  `SOUNDLOC_DEV_SEED=true docker compose up --build`
- **Real recordings?** See [Content pipeline](#content-pipeline), then run with
  `SOUNDLOC_IMPORT_ENABLED=true`.

## Local development

**Backend**

```bash
docker compose up -d db
cd backend
mvn spring-boot:run
```

**Frontend**

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173, proxies /api and /media to :8080
```

## Testing

Backend integration tests run against a real PostgreSQL container via Testcontainers
(Docker required). They cover the classic game flow, the daily challenge, accounts/auth,
and a two-player multiplayer round.

```bash
cd backend
mvn verify
```

Failsafe runs the `*IT` suites during `verify`; plain `mvn package` stays Docker-free.
If your daemon rejects the default Docker API version, override it:

```bash
mvn verify -Dtestcontainers.docker.api.version=1.41
```

The frontend has a Vitest suite (utils, stores, components):

```bash
cd frontend
npm test
```

## CI/CD

Two pipelines run the same checks:

- **GitLab** (`.gitlab-ci.yml`): `build` (backend jar + frontend dist), `test`
  (`mvn verify` with Testcontainers under `docker:27-dind`; set `SKIP_IT=true` to skip on
  a runner without Docker), and `publish:dockerhub` on the default branch and tags.
- **GitHub Actions** (`.github/workflows/ci.yml`): `backend` (`mvn verify`), `frontend`
  (`npm ci && npm run build`), and `docker` (buildx + Docker Hub) on `main`/tags.

Images are pushed to Docker Hub as `<namespace>/soundloc-backend` and
`<namespace>/soundloc-frontend`: `latest` on the default branch, the git tag for `v*`,
plus a short-SHA tag.

Credentials (never committed):

- GitLab CI/CD variables: `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN` (masked), optional
  `DOCKERHUB_NAMESPACE`.
- GitHub repository secrets: `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`.

## Observability

- **Backend:** OpenTelemetry tracing (OTLP) via Micrometer, Prometheus metrics at
  `/actuator/prometheus`, health at `/actuator/health`, and `/api/telemetry/logs` for
  browser logs. With the `json` Spring profile, logs are emitted as structured JSON and
  include the current `traceId`/`spanId`, so server logs line up with traces
  (`SPRING_PROFILES_ACTIVE=json`, which the overlay enables).
- **Frontend:** structured logs with pino (`src/lib/logger.ts`); `warn` and above are
  shipped best-effort to the backend, which funnels them into the log stream.
- **Stack:** `docker-compose.observability.yml` runs the OTel Collector, Jaeger,
  Prometheus, and Grafana.

```bash
docker compose -f docker-compose.yml -f docker-compose.observability.yml up --build
# Jaeger     http://localhost:16686
# Grafana    http://localhost:3000   (admin/admin)
# Prometheus http://localhost:9090
```

Tracing is **off by default** (`SOUNDLOC_TRACING_SAMPLING=0.0`); the overlay sets it to
`1.0` and enables OTLP metrics. Point `OTEL_EXPORTER_OTLP_*` at any collector — including
a managed one — to use your own backend.

`/api/telemetry/logs` accepts untrusted browser input: cap and rate-limit it before
exposing the API publicly, and never log precise guess coordinates.

## Content pipeline

Clips are described by a versioned manifest, `data/manifest.yml`, and imported into the
database by a CLI runner:

```yaml
clips:
  - audioFile: example-lofoten.mp3   # path relative to SOUNDLOC_MEDIA_DIR
    title: Coastal wind over a rocky shore
    lat: 68.15
    lon: 13.61
    placeName: Lofoten
    country: Norway
    author: Nordic Soundscapes
    license: CC BY 4.0
    sourceUrl: https://example.org/sounds/lofoten
    durationSeconds: 45
```

1. Drop the audio files into `data/clips/`.
2. Run the importer:

   ```bash
   cd backend
   SOUNDLOC_IMPORT_ENABLED=true mvn spring-boot:run
   ```

The importer upserts by `audioFile`, validates coordinates, and fails loudly if a
referenced audio file is missing. Audio binaries are **not** committed to git.

Supported formats: anything a browser can play. Opus/WebM at ~64–96 kbps with an MP3
fallback is a good default.

## API

| Method | Path | Description |
| --- | --- | --- |
| `GET`  | `/api/health` | Liveness probe |
| `GET`  | `/api/config` | Runtime config (tile source, game constants) |
| `POST` | `/api/telemetry/logs` | Browser log ingest (untrusted input) |
| `POST` | `/api/games` | Start a game; returns rounds without coordinates |
| `POST` | `/api/games/{sessionId}/rounds/{roundIndex}/guess` | Submit `{ lat, lon }`, get distance, score, answer |
| `GET`  | `/api/games/{sessionId}` | Full summary with per-round results |
| `POST` | `/api/daily` | Today's shared challenge (idempotent per account/device) |
| `GET`  | `/api/daily/leaderboard` | Today's finished scores, highest first |
| `POST` | `/api/auth/register` | Create an account; returns a JWT |
| `POST` | `/api/auth/login` | Sign in; returns a JWT |
| `GET`  | `/api/auth/me` | Current account (requires `Authorization: Bearer <token>`) |
| `GET`  | `/api/me` | Profile: best/average score, games played, recent games |
| `GET`  | `/api/leaderboard` | All-time best score per account |
| `WS`   | `/ws/game` | Real-time multiplayer rooms (JSON messages) |
| `GET`  | `/media/{file}` | Audio file (HTTP range requests supported) |

Optional header `X-Device-Id` scopes an anonymous player's history. When a valid
`Authorization: Bearer <token>` is present, new games are attributed to that account.

## Real-time multiplayer

Head-to-head rooms run over a WebSocket at `/ws/game` with a small JSON protocol.

- Client → server: `create`, `join {code}`, `start`, `guess {roundIndex, lat, lon}`, `next`, `leave`
- Server → client: `welcome`, `room`, `round`, `reveal`, `finished`, `error`, `opponentLeft`
- 2–4 players. Clips are chosen once at `start`, so everyone hears the same recordings.
- A round's coordinates stay server-side until every player has guessed, then all guesses
  and distances are revealed at once.
- Auth is optional: append `?token=<jwt>` to the WebSocket URL to play under your account
  name (an account display name overrides the `name` query parameter).

Resilience:

- **Reconnect:** a dropped player keeps their seat for `soundloc.multiplayer.grace-seconds`
  (default 120). The client auto-reconnects and sends `rejoin {code, token}` using the
  token from `welcome`; the server replays the current round, reveal, or final result.
- **Rematch:** after a game the host can send `rematch` to start a fresh set with the same
  players.
- **Reaper:** a scheduled task drops long-disconnected players, aborts games that fall
  below two connected players, and removes idle rooms.

Rooms are **in memory**, which keeps the feature simple but means a single backend
instance. Running multiple replicas would need sticky sessions or a shared room store.

## Self-hosted map tiles

The tile source is delivered at runtime via `GET /api/config`, so you can switch maps
without rebuilding the frontend.

1. Put an XYZ tile tree at `data/tiles/{z}/{x}/{y}.png`.
2. Set the environment:

   ```bash
   SOUNDLOC_MAP_TILES_DIR=./data/tiles          # or /media/tiles in Docker
   SOUNDLOC_MAP_TILE_URL=/tiles/{z}/{x}/{y}.png
   SOUNDLOC_MAP_ATTRIBUTION=Your attribution
   SOUNDLOC_MAP_MAX_ZOOM=19
   ```

3. Restart the backend. `/tiles/**` is served from the directory and the frontend picks
   it up on next load.

Without these settings the app uses public OpenStreetMap tiles — if you point at OSM
directly, respect their tile usage policy.

## Sharing

Every game has a public, read-only scorecard at `/share/{sessionId}`, backed by
`GET /api/games/{sessionId}`. The final screen offers a native share (Web Share API) or
copies the link. Location names sit behind a **spoilers** toggle, since a shared daily
result would otherwise give away today's answers.

## Accounts

Playing is anonymous by default. Registering associates finished games with an account and
places your best score on the all-time leaderboard.

- Passwords are hashed with BCrypt; tokens are HS256 and valid for `SOUNDLOC_JWT_TTL_DAYS`
  (default 30 days).
- Set a strong `SOUNDLOC_JWT_SECRET` (at least 32 bytes) in production — the built-in
  default is for local development only.
- The token is stored in the browser's `localStorage` for simplicity; treat it like a
  session credential.
- The **profile** page (`/profile`) shows best and average score, games played, and the
  20 most recent finished games, backed by `GET /api/me`.

## Repository layout

```
backend/     Spring Boot API (Java 21, Maven)
frontend/    Vue 3 + TypeScript SPA (Vite)
data/        Clip manifest + audio files (audio is gitignored)
docker-compose.yml
```

## Roadmap

- [x] MVP: 5 rounds, pin-drop, distance scoring, round + final results
- [x] Manifest-driven clip importer
- [x] Dev seeder for synthetic placeholder clips
- [x] Daily challenge with a shared, date-seeded clip set
- [x] Daily leaderboard
- [x] Accounts and all-time leaderboard
- [x] Real-time head-to-head rooms
- [ ] Self-hosted map tiles

## License

Code is released under the MIT License. Each recording keeps its own license; attribution
is stored in the manifest and surfaced after each guess.
