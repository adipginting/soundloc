# SoundLoc — project notes & resume guide

A geography game in the spirit of GeoGuessr, but you locate the world by **sound**:
listen to a field recording, drop a pin, and see how close you got.

This `docs/` folder is the hand-off context for picking the project up after a pause.

## Status snapshot

| Area | State |
| --- | --- |
| Backend build / tests | `mvn verify` → **16/16 integration tests pass** (Testcontainers Postgres) |
| Frontend build / tests | `npm test` → **19/19 pass**; `npm run build` clean |
| Git | repo initialised on `main`, **zero commits** — nothing has been committed |
| Penpot design | project `soundloc`, 5 screens (see `design.md`) |
| CI | GitLab + GitHub workflows authored; cannot run until the first push |
| Observability | OTel/Prometheus/pino wired; self-hosted overlay available |
| Deployment | **undecided** — no deploy stage yet |

> ⚠️ Because there are no commits yet, the CI pipelines have never executed. The very
> first step on resuming is usually `git add` + first commit + push (see `roadmap.md`).

## Documentation index

- [`architecture.md`](architecture.md) — components, data model, API + WebSocket protocol, invariants
- [`design.md`](design.md) — the Penpot screens and how they map to Vue views
- [`development.md`](development.md) — prerequisites, running locally, testing, content pipeline, map tiles
- [`operations.md`](operations.md) — environment variables, Docker Compose, observability stack, CI/CD
- [`decisions.md`](decisions.md) — decisions and assumptions made so far (incl. the grilling session)
- [`roadmap.md`](roadmap.md) — done / pending / open questions

## Fast resume

```bash
# 1. Backend (needs Docker for the integration tests)
cd backend && mvn verify

# 2. Frontend
cd frontend && npm ci && npm test && npm run build

# 3. Playable locally, no real audio needed
cd .. && SOUNDLOC_DEV_SEED=true docker compose up --build   # http://localhost:8081
```

If `mvn verify` cannot find Docker on a newer daemon, use
`mvn verify -Dtestcontainers.docker.api.version=1.41` (see `development.md`).

## What exists today

- Classic games (5 rounds, pin-drop, distance scoring), the daily shared challenge, and
  live head-to-head rooms over WebSocket.
- Anonymous play + optional accounts (JWT), a profile page, daily + all-time leaderboards.
- Content pipeline: YAML manifest importer and a synthetic dev seeder.
- Self-hostable map tiles, observability stack, CI for GitLab and GitHub, Docker Hub publishing.

## Known caveats

- Multiplayer rooms are **in memory** — single backend instance only.
- JWT is stored in `localStorage` (treated like a session credential).
- `/api/telemetry/logs` accepts untrusted browser input and is not rate-limited yet.
- Actuator endpoints are exposed; tighten before a public deployment.
- Daily clip selection assumes a stable clip set (ordered by `id`).
