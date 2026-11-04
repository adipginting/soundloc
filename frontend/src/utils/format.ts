export function formatNumber(value: number): string {
  return value.toLocaleString('en-US')
}

export function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.round(km * 1000)} m`
  }
  return `${Math.round(km).toLocaleString('en-US')} km`
}

export function formatCoords(lat: number, lon: number): string {
  const latHemisphere = lat >= 0 ? 'N' : 'S'
  const lonHemisphere = lon >= 0 ? 'E' : 'W'
  return `${Math.abs(lat).toFixed(2)}°${latHemisphere} · ${Math.abs(lon).toFixed(2)}°${lonHemisphere}`
}
