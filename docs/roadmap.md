# Roadmap

## Completed

- [x] MVP: 5 rounds, pin-drop, distance scoring, round + final results
- [x] Manifest-driven clip importer + synthetic dev seeder
- [x] Docker Compose (db + backend + frontend)
- [x] Self-hosted map tiles with runtime config
- [x] Daily challenge (shared date seed) + daily leaderboard
- [x] Accounts (JWT) + all-time leaderboard + profile page
- [x] Real-time head-to-head rooms (WebSocket, 2–4 players)
- [x] Multiplayer hardening: reconnect (token + grace + state resync), rematch, reaper
- [x] Shareable result page (`/share/:sessionId`) with spoiler gate
- [x] Backend integration tests (Testcontainers Postgres, 16 tests)
- [x] Frontend Vitest suite (19 tests)
- [x] CI/CD: GitLab + GitHub Actions → Docker Hub
- [x] Observability: OTel tracing, Prometheus metrics, pino, compose stack
- [x] Structured JSON logs with `traceId`/`spanId`

## Pending

Priority order from the current todo list.

1. **Initial commit + push to GitLab** *(high)* — the repo has zero commits, so CI has
   never run. First push also needs the GitLab remote URL.
2. **Deployment target + deploy stage** *(medium)* — undecided. Options: a server running
   Compose, a PaaS, or k8s. Add a deploy job once chosen.
3. **Rate-limit / size-cap `/api/telemetry/logs`** *(medium)* — untrusted browser input.
4. **Lint/format config** *(low)* — ESLint + Prettier (frontend), Checkstyle (backend),
   and wire into CI.
5. **Accessibility + responsive polish** *(low)* — focus states, labels, small-screen
   layout for the map/game screens.
6. **Grafana dashboards** *(low)* — provision a starter dashboard (request rate, latency,
   games started/finished, multiplayer rooms).
7. **README screenshots + docs pass** *(low)* — capture the Penpot/Vue screens.

## Open questions

- **Deployment target** — where should CI deploy? (blocks the deploy stage)
- **Multi-instance multiplayer** — is scaling beyond one backend ever needed? If so, move
  rooms to Redis and use sticky sessions or a pub/sub.
- **Managed vs self-hosted observability** — currently self-hosted; OTLP endpoint makes
  managed a drop-in if preferred.
- **Token storage** — `localStorage` is simple but XSS-exposed; consider httpOnly cookies.
- **Daily spoilers via API** — `GET /api/games/{id}` exposes answered locations; the share
  UI gates them but the API does not. Acceptable for now.
