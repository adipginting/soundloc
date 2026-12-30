# Development

## Prerequisites

- Node 22 + npm 10+
- Docker (for PostgreSQL via Compose and for the integration test container)

## Backend

```bash
docker compose up -d db          # PostgreSQL on :5432
cd backend
npm install
npm run dev                      # :8080 (tsx watch)

npm run typecheck                # tsc --noEmit
npm test                         # unit + integration tests (Vitest)
npm run build                    # tsc -> dist/
npm start                        # node dist/main.js
```

Integration tests boot the real server against a shared `postgres:16-alpine` container
(`soundloc-it-postgres`, on port 5439) and exercise the HTTP API, WebSocket flows, the
content pipeline and the dev seeder. Set `SKIP_IT=true` in CI to run only
`src/unit.test.ts` on runners without Docker.

## Frontend

```bash
cd frontend
npm ci
npm run dev        # :5173, proxies /api, /media, /ws to :8080
npm test           # Vitest (19 tests)
npm run build      # vue-tsc --noEmit && vite build
```

## Playable without real audio

`SOUNDLOC_DEV_SEED=true` generates eight short synthetic WAV ambiences into the media
directory (hand-rolled WAV writer, no audio libraries) and seeds one clip each. It only
creates files that do not exist and is safe to re-run.

```bash
cd backend
SOUNDLOC_DEV_SEED=true npm run dev
# or
SOUNDLOC_DEV_SEED=true docker compose up --build
```

## Content pipeline

Real clips are described by `data/manifest.yml` and imported by `ManifestImporter`.
Audio lives in `data/clips/` (gitignored). `audioFile` is relative to `SOUNDLOC_MEDIA_DIR`.

```bash
cd backend
SOUNDLOC_IMPORT_ENABLED=true npm run dev
```

The importer upserts by `audioFile`, validates coordinates, and fails if a referenced
audio file is missing. Each entry carries `lat`/`lon`, place, country, author, license,
and source URL for attribution.

## Map tiles

The tile source is delivered at runtime via `GET /api/config`, so you can switch maps
without rebuilding the frontend. To self-host, put an XYZ tree in `data/tiles/` and set:

```bash
SOUNDLOC_MAP_TILES_DIR=./data/tiles
SOUNDLOC_MAP_TILE_URL=/tiles/{z}/{x}/{y}.png
SOUNDLOC_MAP_ATTRIBUTION=Your attribution
SOUNDLOC_MAP_MAX_ZOOM=19
```

Otherwise public OpenStreetMap tiles are used (respect their tile usage policy).

## Repo scripts / entry points

- `backend/package.json` — `dev`, `build`, `start`, `typecheck`, `test`.
- `frontend/package.json` — `dev`, `build`, `preview`, `test`, `test:watch`.
- `backend/src/config/properties.ts` — all tunables (environment variables).
- `backend/sql/` — versioned SQL migrations.
- `data/manifest.yml` — example clip manifest.
