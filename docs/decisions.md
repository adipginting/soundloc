# Decisions & assumptions

Chronological log. "Assumed" means a default was chosen without an explicit confirmation
and can be revisited.

## Product (grilling round 1)

| # | Decision |
| --- | --- |
| 1 | Pin-drop on a world map, Haversine distance → score, 5 rounds. |
| 2 | Curated Creative Commons field recordings with known coordinates; **no user uploads** for the MVP. |
| 3 | Single-player MVP, designed so async play drops in cheaply. |
| 4 | FOSS, self-hostable, portfolio-grade; no accounts required to play. |
| 5 | Docker Compose distribution; static frontend + API backend. |
| 6 | Leaflet + OpenStreetMap raster tiles (no API key). |

## Architecture (grilling round 2)

| # | Decision |
| --- | --- |
| 1 | Backend is the sole authority; coordinates never reach the client before a guess. |
| 2 | Audio as pre-encoded files on a media volume, served with HTTP range support (not DB blobs). |
| 3 | PostgreSQL + versioned SQL migrations (not SQLite). |
| 4 | Monorepo: `backend/` + `frontend/` (Vite + Vue 3 + TypeScript + Pinia + Router). |
| 5 | Anonymous play with a device id; *assumed* accounts are optional and nullable-`user_id`-ready. |
| 6 | Manifest + importer CLI for content (not manual inserts / admin UI / Freesound sync). |

## Later decisions

- **Auth:** local email + password (scrypt), stateless **HS256 JWT**, token in
  `localStorage`. Chosen for simplicity across a separately-served SPA; documented as a
  trade-off.
- **Daily challenge:** deterministic clip selection seeded by the UTC date; idempotent per
  account (across devices) and per device. Requires a stable clip set ordered by `id`.
- **Multiplayer:** raw JSON **WebSocket** at `/ws/game` (not STOMP/SockJS), **in-memory
  rooms**, 2–4 players. Single-instance only.
- **Multiplayer resilience:** reconnect via a token with a grace period; rematch by host;
  scheduled reaper. Only *connected* players gate round advance.
- **Observability:** self-hosted compose overlay (Collector + Jaeger + Prometheus +
  Grafana); tracing off by default; browser logs via pino into the backend.
- **Backend in TypeScript:** the Java/Spring Boot API was ported to Node.js + TypeScript
  (Fastify, `pg`, `jsonwebtoken`, `@fastify/websocket`) so the whole stack is TS. APIs,
  schema and WS protocol are unchanged.
- **JSON logs:** structured logs via pino with `LOG_JSON=true`.
- **CI/CD:** the repo lives on a **local GitLab**; also target **GitHub Actions**; images
  publish to **Docker Hub**.
- **Map tiles:** runtime-configurable via `GET /api/config` with an OSM fallback and an
  optional `/tiles/**` local source.


## Assumptions to confirm later

- **Q4 (from grilling):** local GitLab runners are assumed able to run `docker:27-dind`.
  `SKIP_IT=true` is the fallback on a non-privileged runner.
- **Q5:** self-hosted observability was assumed (matches the FOSS/self-host goal); OTLP
  endpoints are configurable so managed SaaS is a drop-in.
- **Q6:** pino ships `warn+` to the backend; server logs became JSON-with-trace-ids.
  Rate-limiting / PII policy for the ingest endpoint is **not** done.
- **Deployment target:** never decided — no deploy stage exists yet.

## Deliberately deferred

- Persisting multiplayer rooms (Redis) for multi-instance scale-out.
- Real-time matchmaking beyond room codes.
- OpenAPI/spec generation and shared API types.
- Content moderation (only relevant if user uploads are ever added).
