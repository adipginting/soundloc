/** A field recording with a known origin. Coordinates are the game's answer. */
export interface Clip {
  id: string
  title: string
  description: string | null
  latitude: number
  longitude: number
  placeName: string | null
  country: string | null
  author: string | null
  license: string | null
  sourceUrl: string | null
  audioFile: string
  durationSeconds: number | null
  createdAt: Date
}

export interface ClipInput {
  title: string
  description?: string | null
  latitude: number
  longitude: number
  placeName?: string | null
  country?: string | null
  author?: string | null
  license?: string | null
  sourceUrl?: string | null
  audioFile: string
  durationSeconds?: number | null
}

interface ClipRow {
  id: string
  title: string
  description: string | null
  latitude: number
  longitude: number
  place_name: string | null
  country: string | null
  author: string | null
  license: string | null
  source_url: string | null
  audio_file: string
  duration_seconds: number | null
  created_at: Date
}

const COLUMNS =
  'id, title, description, latitude, longitude, place_name, country, author, license, source_url, audio_file, duration_seconds, created_at'

export function rowToClip(row: ClipRow): Clip {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    placeName: row.place_name,
    country: row.country,
    author: row.author,
    license: row.license,
    sourceUrl: row.source_url,
    audioFile: row.audio_file,
    durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
    createdAt: new Date(row.created_at),
  }
}
