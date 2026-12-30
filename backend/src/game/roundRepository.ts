import crypto from 'node:crypto'
import type pg from 'pg'

import type { Clip } from '../clip/clip.js'
import { rowToClip } from '../clip/clip.js'
import type { Db } from '../config/db.js'

export interface Round {
  id: string
  sessionId: string
  clip: Clip
  roundIndex: number
  guessLat: number | null
  guessLon: number | null
  distanceKm: number | null
  score: number | null
  answeredAt: Date | null
}

interface RoundRow {
  id: string
  session_id: string
  round_index: number
  guess_lat: number | null
  guess_lon: number | null
  distance_km: number | null
  score: number | null
  answered_at: Date | null
  clip_id: string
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

const SELECT_ROUNDS = `
  SELECT r.id, r.session_id, r.round_index, r.guess_lat, r.guess_lon, r.distance_km, r.score, r.answered_at,
         c.id AS clip_id, c.title, c.description, c.latitude, c.longitude, c.place_name, c.country,
         c.author, c.license, c.source_url, c.audio_file, c.duration_seconds, c.created_at
  FROM rounds r
  JOIN clips c ON c.id = r.clip_id
`

function rowToRound(row: RoundRow): Round {
  return {
    id: row.id,
    sessionId: row.session_id,
    roundIndex: row.round_index,
    guessLat: row.guess_lat === null ? null : Number(row.guess_lat),
    guessLon: row.guess_lon === null ? null : Number(row.guess_lon),
    distanceKm: row.distance_km === null ? null : Number(row.distance_km),
    score: row.score === null ? null : Number(row.score),
    answeredAt: row.answered_at ? new Date(row.answered_at) : null,
    clip: rowToClip({
      id: row.clip_id,
      title: row.title,
      description: row.description,
      latitude: row.latitude,
      longitude: row.longitude,
      place_name: row.place_name,
      country: row.country,
      author: row.author,
      license: row.license,
      source_url: row.source_url,
      audio_file: row.audio_file,
      duration_seconds: row.duration_seconds,
      created_at: row.created_at,
    }),
  }
}

export class RoundRepository {
  constructor(private readonly db: Db | pg.PoolClient) {}

  async findBySessionIdOrderByRoundIndex(sessionId: string): Promise<Round[]> {
    const result = await this.db.query(
      `${SELECT_ROUNDS} WHERE r.session_id = $1 ORDER BY r.round_index`,
      [sessionId],
    )
    return result.rows.map(rowToRound)
  }

  async findBySessionIdAndRoundIndex(sessionId: string, roundIndex: number): Promise<Round | null> {
    const result = await this.db.query(
      `${SELECT_ROUNDS} WHERE r.session_id = $1 AND r.round_index = $2`,
      [sessionId, roundIndex],
    )
    return result.rows.length > 0 ? rowToRound(result.rows[0]) : null
  }

  async insert(sessionId: string, clipId: string, roundIndex: number): Promise<Round> {
    const result = await this.db.query(
      'INSERT INTO rounds (id, session_id, clip_id, round_index) VALUES ($1, $2, $3, $4) RETURNING id',
      [crypto.randomUUID(), sessionId, clipId, roundIndex],
    )
    const id = result.rows[0].id as string
    const created = await this.db.query(`${SELECT_ROUNDS} WHERE r.id = $1`, [id])
    return rowToRound(created.rows[0])
  }

  async saveGuess(
    id: string,
    guess: { guessLat: number; guessLon: number; distanceKm: number; score: number; answeredAt: Date },
  ): Promise<void> {
    await this.db.query(
      `UPDATE rounds SET guess_lat = $2, guess_lon = $3, distance_km = $4, score = $5, answered_at = $6 WHERE id = $1`,
      [id, guess.guessLat, guess.guessLon, guess.distanceKm, guess.score, guess.answeredAt],
    )
  }

  async deleteAll(): Promise<void> {
    await this.db.query('DELETE FROM rounds')
  }
}
