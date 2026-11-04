export interface AppConfig {
  tileUrl: string
  tileAttribution: string
  tileMaxZoom: number
  localTiles: boolean
  roundsPerGame: number
  maxRoundPoints: number
}

const FALLBACK: AppConfig = {
  tileUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  tileAttribution: '&copy; OpenStreetMap contributors',
  tileMaxZoom: 19,
  localTiles: false,
  roundsPerGame: 5,
  maxRoundPoints: 5000,
}

let cached: AppConfig | null = null
let pending: Promise<AppConfig> | null = null

/**
 * Fetches runtime configuration (notably the map tile source) once and caches it.
 * Falls back to public OpenStreetMap tiles if the backend is unreachable.
 */
export function getAppConfig(): Promise<AppConfig> {
  if (cached) {
    return Promise.resolve(cached)
  }
  if (!pending) {
    pending = fetch('/api/config')
      .then((response) => (response.ok ? (response.json() as Promise<AppConfig>) : FALLBACK))
      .catch(() => FALLBACK)
      .then((config) => {
        cached = config
        return config
      })
  }
  return pending
}
