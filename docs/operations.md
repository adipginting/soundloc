# Operations

## Environment variables

Backend (`backend/src/config/properties.ts`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | – | PostgreSQL URI (takes precedence over `PG*`) |
| `PGHOST` / `PGPORT` / `PGDATABASE` / `PGUSER` / `PGPASSWORD` | `localhost` / `5432` / `soundloc` / `soundloc` / `soundloc` | database |
| `PGSSL` | `false` | TLS to PostgreSQL |
| `PORT` / `HOST` | `8080` / `0.0.0.0` | HTTP port / bind address |
| `LOG_LEVEL` | `info` | pino log level |
| `LOG_JSON` | `false` | emit structured JSON logs |
| `SOUNDLOC_CORS_ORIGINS` | `http://localhost:5173` | allowed browser origins |
| `SOUNDLOC_MEDIA_DIR` | `./data/clips` | audio files |
| `SOUNDLOC_MANIFEST` | `./data/manifest.yml` | clip manifest |
| `SOUNDLOC_IMPORT_ENABLED` | `false` | import manifest on startup |
| `SOUNDLOC_DEV_SEED` | `false` | generate synthetic clips |
| `SOUNDLOC_JWT_SECRET` | dev placeholder | HMAC secret (**≥ 32 bytes**) |
| `SOUNDLOC_JWT_TTL_DAYS` | `30` | token lifetime |
| `SOUNDLOC_MAP_TILES_DIR` | `""` | serve `/tiles/**` from here |
| `SOUNDLOC_MAP_TILE_URL` | OSM | tile URL template |
| `SOUNDLOC_MAP_ATTRIBUTION` | OSM | tile attribution |
| `SOUNDLOC_MAP_MAX_ZOOM` | `19` | max zoom |
| `SOUNDLOC_TRACING_SAMPLING` | `0.0` | OTLP trace sampling probability |
| `SOUNDLOC_OTLP_METRICS_ENABLED` | `false` | push metrics over OTLP |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | `http://localhost:4318/v1/traces` | trace collector |
| `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT` | `http://localhost:4318/v1/metrics` | metrics collector |
| `SOUNDLOC_ROUNDS_PER_GAME` / `SOUNDLOC_MAX_ROUND_POINTS` / `SOUNDLOC_SCORE_SCALE_KM` | `5` / `5000` / `1500` | game constants |

Multiplayer tuning: `SOUNDLOC_MULTIPLAYER_GRACE_SECONDS` (120),
`SOUNDLOC_MULTIPLAYER_ROOM_TTL_MINUTES` (30), `SOUNDLOC_MULTIPLAYER_REAP_INTERVAL_MS`
(60000).

Frontend: `VITE_LOG_LEVEL` (`debug`|`info`|`warn`|`error`; default `debug` in dev, `info`
in prod). `warn` and above are shipped to the backend.

See `.env.example` for the annotated list.

## Docker Compose

```bash
docker compose up --build
```

| Service | Host port | Notes |
| --- | --- | --- |
| `db` | 5432 | `postgres:16-alpine`, volume `db-data` |
| `backend` | 8080 | mounts `./data` read-only at `/media` |
| `frontend` | 8081 | nginx serving the built SPA; proxies `/api`, `/media`, `/ws` to backend |

### Observability overlay

```bash
docker compose -f docker-compose.yml -f docker-compose.observability.yml up --build
```

Adds OpenTelemetry Collector, Jaeger (traces), Prometheus (metrics), Grafana
(datasource provisioned). The overlay sets `LOG_JSON=true` and
`SOUNDLOC_TRACING_SAMPLING=1.0`.

| UI | URL |
| --- | --- |
| Jaeger | http://localhost:16686 |
| Grafana | http://localhost:3000 (admin/admin) |
| Prometheus | http://localhost:9090 |
| Collector | 4317 (gRPC) / 4318 (HTTP) / 8889 (Prometheus exporter) |

Config lives in `observability/` (`otel-collector.yaml`, `prometheus.yml`,
`grafana/provisioning/datasources`).

## Observability details

- **Metrics:** `/actuator/prometheus` (Prometheus scrape, `prom-client`); request counts
  are labelled by method, route pattern and status.
- **Logs:** pretty text by default; JSON with `LOG_JSON=true` (pino). Each request gets a
  `reqId` shared with the browser-log ingest.
- **Browser logs:** pino → `POST /api/telemetry/logs` → pino child `client`. This
  endpoint accepts untrusted input and is not yet rate-limited or size-capped.
- **Traces:** the OTel collector / Jaeger services remain in the overlay; adding a trace
  SDK to the Node backend is future work (`SOUNDLOC_TRACING_SAMPLING` is read but unused).

## CI/CD

Two pipelines run the same checks.

**GitLab** (`.gitlab-ci.yml`), stages `build → test → package`:

- `backend:build` — `npm ci && npm run build`
- `backend:test` — `npm test` under `docker:27-dind`; set `SKIP_IT=true` to run only
  `src/unit.test.ts` on a non-privileged runner
- `frontend:build` — `npm ci && npm test && npm run build`
- `publish:dockerhub` — on default branch / tags

**GitHub Actions** (`.github/workflows/ci.yml`): `backend`, `frontend`, and a `docker`
job (buildx + Docker Hub) on `main`/tags.

Images: `<namespace>/soundloc-backend` and `<namespace>/soundloc-frontend`
(`latest` on the default branch, the git tag for `v*`, plus a short SHA).

Secrets (never committed):
- GitLab CI/CD variables: `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, optional `DOCKERHUB_NAMESPACE`
- GitHub repository secrets: `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`

> The repo has no commits yet, so neither pipeline has run. The first push is required
> before CI can execute.

## Security notes (before public deployment)

- Set a strong `SOUNDLOC_JWT_SECRET`.
- Rate-limit / size-cap `/api/telemetry/logs`; never log precise guess coordinates.
- Ops endpoints (`/actuator/prometheus`, `/api/health`) and `/api/telemetry/logs` are
  currently permitted for all. Restrict or remove metrics exposure if the API is public.
- Postgres credentials in compose are dev defaults; change them.
