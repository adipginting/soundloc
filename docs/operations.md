# Operations

## Environment variables

Backend (Spring relaxed binding; `SOUNDLOC_*` map to `soundloc.*`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://localhost:5432/soundloc` | database |
| `SPRING_DATASOURCE_USERNAME` / `_PASSWORD` | `soundloc` / `soundloc` | database |
| `SERVER_PORT` | `8080` | HTTP port |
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
| `SPRING_PROFILES_ACTIVE` | – | `json` enables structured JSON logs |

Multiplayer tuning (`soundloc.multiplayer.*`): `grace-seconds` (120), `room-ttl-minutes`
(30), `reap-interval-ms` (60000).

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
(datasource provisioned). The overlay sets `SPRING_PROFILES_ACTIVE=json`,
`SOUNDLOC_TRACING_SAMPLING=1.0`, and enables OTLP metrics.

| UI | URL |
| --- | --- |
| Jaeger | http://localhost:16686 |
| Grafana | http://localhost:3000 (admin/admin) |
| Prometheus | http://localhost:9090 |
| Collector | 4317 (gRPC) / 4318 (HTTP) / 8889 (Prometheus exporter) |

Config lives in `observability/` (`otel-collector.yaml`, `prometheus.yml`,
`grafana/provisioning/datasources`).

## Observability details

- **Traces:** Micrometer + OTel bridge, OTLP export. Auto-instrumentation covers HTTP
  server requests and JDBC.
- **Metrics:** `/actuator/prometheus` (Prometheus scrape) and optional OTLP push.
- **Logs:** text by default; JSON with `traceId`/`spanId` under the `json` profile
  (`logback-spring.xml` + logstash encoder).
- **Browser logs:** pino → `POST /api/telemetry/logs` → SLF4J (`soundloc.client`).
  This endpoint accepts untrusted input and is not yet rate-limited or size-capped.

## CI/CD

Two pipelines run the same checks.

**GitLab** (`.gitlab-ci.yml`), stages `build → test → package`:

- `backend:build` — `mvn package`
- `backend:test` — `mvn verify` under `docker:27-dind`; set `SKIP_IT=true` to skip
  integration tests on a non-privileged runner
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
- Actuator endpoints (`/actuator/**`) and `/api/telemetry/logs` are currently permitted
  for all. Restrict or remove `prometheus`/`metrics` exposure if the API is public.
- Postgres credentials in compose are dev defaults; change them.
