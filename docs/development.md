# Development

## Prerequisites

- Java 21, Maven 3.9+
- Node 22 + npm 10+
- Docker (for PostgreSQL via Compose and for Testcontainers integration tests)

## Backend

```bash
docker compose up -d db          # PostgreSQL on :5432
cd backend
mvn spring-boot:run              # :8080

mvn test                         # unit tests only (none yet)
mvn verify                       # integration tests (*IT) via Testcontainers
mvn -DskipTests package          # build the jar without Docker
```

### Docker API version

Some newer daemons (e.g. Docker 29) reject the API version Testcontainers negotiates
(`client version 1.32 is too old`). The build pins `api.version=1.43` via the failsafe
plugin; override for older daemons:

```bash
mvn verify -Dtestcontainers.docker.api.version=1.41
```

Integration tests are named `*IT` and run under the Maven **failsafe** plugin, so
`mvn package` stays Docker-free. The suite boots a shared `postgres:16-alpine`
container and exercises the HTTP API and WebSocket flows.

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
SOUNDLOC_DEV_SEED=true mvn spring-boot:run
# or
SOUNDLOC_DEV_SEED=true docker compose up --build
```

## Content pipeline

Real clips are described by `data/manifest.yml` and imported by `ManifestImporter`.
Audio lives in `data/clips/` (gitignored). `audioFile` is relative to `SOUNDLOC_MEDIA_DIR`.

```bash
cd backend
SOUNDLOC_IMPORT_ENABLED=true mvn spring-boot:run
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

- `backend/pom.xml` — failsafe + surefire; Testcontainers deps; OTel/Prometheus;
  logstash encoder.
- `frontend/package.json` — `dev`, `build`, `preview`, `test`, `test:watch`.
- `backend/src/main/resources/application.yml` — all tunables.
- `data/manifest.yml` — example clip manifest.
