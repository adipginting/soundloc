import crypto from 'node:crypto'

import type pg from 'pg'

import type { Db } from '../config/db.js'
import { type Clip, type ClipInput, rowToClip } from './clip.js'

const COLUMNS =
  'id, title, description, latitude, longitude, place_name, country, author, license, source_url, audio_file, duration_seconds, created_at'

export class ClipRepository {
  constructor(private readonly db: Db | pg.PoolClient) {}

  async findAll(): Promise<Clip[]> {
    const result = await this.db.query(`SELECT ${COLUMNS} FROM clips ORDER BY id`)
    return result.rows.map(rowToClip)
  }

  async findById(id: string): Promise<Clip | null> {
    const result = await this.db.query(`SELECT ${COLUMNS} FROM clips WHERE id = $1`, [id])
    return result.rows.length > 0 ? rowToClip(result.rows[0]) : null
  }

  async findByAudioFile(audioFile: string): Promise<Clip | null> {
    const result = await this.db.query(`SELECT ${COLUMNS} FROM clips WHERE audio_file = $1`, [audioFile])
    return result.rows.length > 0 ? rowToClip(result.rows[0]) : null
  }

  /** Inserts a new clip, or updates the existing row with the same audio file. */
  async upsertByAudioFile(input: ClipInput): Promise<{ clip: Clip; created: boolean }> {
    const existing = await this.findByAudioFile(input.audioFile)
    if (existing) {
      const updated = await this.db.query(
        `UPDATE clips SET
           title = $2, description = $3, latitude = $4, longitude = $5, place_name = $6,
           country = $7, author = $8, license = $9, source_url = $10, duration_seconds = $11
         WHERE id = $1
         RETURNING ${COLUMNS}`,
        [
          existing.id,
          input.title,
          input.description ?? null,
          input.latitude,
          input.longitude,
          input.placeName ?? null,
          input.country ?? null,
          input.author ?? null,
          input.license ?? null,
          input.sourceUrl ?? null,
          input.durationSeconds ?? null,
        ],
      )
      return { clip: rowToClip(updated.rows[0]), created: false }
    }
    const inserted = await this.db.query(
      `INSERT INTO clips (id, title, description, latitude, longitude, place_name, country, author, license, source_url, audio_file, duration_seconds)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING ${COLUMNS}`,
      [
        crypto.randomUUID(),
        input.title,
        input.description ?? null,
        input.latitude,
        input.longitude,
        input.placeName ?? null,
        input.country ?? null,
        input.author ?? null,
        input.license ?? null,
        input.sourceUrl ?? null,
        input.audioFile,
        input.durationSeconds ?? null,
      ],
    )
    return { clip: rowToClip(inserted.rows[0]), created: true }
  }

  async deleteAll(): Promise<void> {
    await this.db.query('DELETE FROM clips')
  }
}
