/**
 * Runtime configuration, read from environment variables. Mirrors the old
 * Spring `soundloc.*` properties (and their env overrides) one-to-one.
 */
export interface Properties {
  port: number
  host: string
  mediaDir: string
  manifest: string
  corsOrigins: string[]
  roundsPerGame: number
  maxRoundPoints: number
  scoreScaleKm: number
  importer: { enabled: boolean }
  devSeed: { enabled: boolean }
  security: { jwtSecret: string; tokenTtlDays: number }
  map: { tilesDir: string; tileUrl: string; attribution: string; maxZoom: number }
  multiplayer: { graceSeconds: number; roomTtlMinutes: number; reapIntervalMs: number }
  database: {
    connectionString: string
    host: string
    port: number
    database: string
    user: string
    password: string
    ssl: boolean
  }
  logLevel: string
  logJson: boolean
  tracing: { enabled: boolean; sampling: number }
}

export interface PropertyOverrides {
  [key: string]: unknown
}

type Env = Record<string, string | undefined>

function str(env: Env, name: string, fallback: string): string {
  const value = env[name]
  return value === undefined || value === '' ? fallback : value
}

function bool(env: Env, name: string, fallback: boolean): boolean {
  const value = env[name]
  if (value === undefined || value === '') return fallback
  return value === 'true' || value === '1'
}

function num(env: Env, name: string, fallback: number): number {
  const value = env[name]
  if (value === undefined || value === '') return fallback
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export function loadProperties(
  env: Env = process.env,
  overrides: PropertyOverrides = {},
): Properties {
  const base: Properties = {
    port: num(env, 'PORT', 8080),
    host: str(env, 'HOST', '0.0.0.0'),
    mediaDir: str(env, 'SOUNDLOC_MEDIA_DIR', './data/clips'),
    manifest: str(env, 'SOUNDLOC_MANIFEST', './data/manifest.yml'),
    corsOrigins: str(env, 'SOUNDLOC_CORS_ORIGINS', 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
    roundsPerGame: num(env, 'SOUNDLOC_ROUNDS_PER_GAME', 5),
    maxRoundPoints: num(env, 'SOUNDLOC_MAX_ROUND_POINTS', 5000),
    scoreScaleKm: num(env, 'SOUNDLOC_SCORE_SCALE_KM', 1500),
    importer: { enabled: bool(env, 'SOUNDLOC_IMPORT_ENABLED', false) },
    devSeed: { enabled: bool(env, 'SOUNDLOC_DEV_SEED', false) },
    security: {
      jwtSecret: str(env, 'SOUNDLOC_JWT_SECRET', 'change-me-in-production-please-use-a-long-random-secret-value'),
      tokenTtlDays: num(env, 'SOUNDLOC_JWT_TTL_DAYS', 30),
    },
    map: {
      tilesDir: str(env, 'SOUNDLOC_MAP_TILES_DIR', ''),
      tileUrl: str(env, 'SOUNDLOC_MAP_TILE_URL', 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'),
      attribution: str(env, 'SOUNDLOC_MAP_ATTRIBUTION', '&copy; OpenStreetMap contributors'),
      maxZoom: num(env, 'SOUNDLOC_MAP_MAX_ZOOM', 19),
    },
    multiplayer: {
      graceSeconds: num(env, 'SOUNDLOC_MULTIPLAYER_GRACE_SECONDS', 120),
      roomTtlMinutes: num(env, 'SOUNDLOC_MULTIPLAYER_ROOM_TTL_MINUTES', 30),
      reapIntervalMs: num(env, 'SOUNDLOC_MULTIPLAYER_REAP_INTERVAL_MS', 60000),
    },
    database: {
      connectionString: str(env, 'DATABASE_URL', ''),
      host: str(env, 'PGHOST', 'localhost'),
      port: num(env, 'PGPORT', 5432),
      database: str(env, 'PGDATABASE', 'soundloc'),
      user: str(env, 'PGUSER', 'soundloc'),
      password: str(env, 'PGPASSWORD', 'soundloc'),
      ssl: bool(env, 'PGSSL', false),
    },
    logLevel: str(env, 'LOG_LEVEL', 'info'),
    logJson: bool(env, 'LOG_JSON', false),
    tracing: {
      enabled: bool(env, 'SOUNDLOC_TRACING_ENABLED', false),
      sampling: num(env, 'SOUNDLOC_TRACING_SAMPLING', 0),
    },
  }
  return deepMerge(base, overrides ?? {}) as Properties
}

function deepMerge(base: unknown, overrides: unknown): unknown {
  if (
    base === null ||
    overrides === null ||
    typeof base !== 'object' ||
    typeof overrides !== 'object' ||
    Array.isArray(base) ||
    Array.isArray(overrides)
  ) {
    return overrides === undefined ? base : overrides
  }
  const result: Record<string, unknown> = { ...(base as Record<string, unknown>) }
  for (const [key, value] of Object.entries(overrides as Record<string, unknown>)) {
    result[key] = deepMerge(result[key], value)
  }
  return result
}
