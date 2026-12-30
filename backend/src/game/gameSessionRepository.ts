import crypto from 'node:crypto'
import type pg from 'pg'

import type { Db } from '../config/db.js'

export type GameMode = 'CLASSIC' | 'DAILY'
export type GameStatus = 'IN_PROGRESS' | 'FINISHED'

export interface GameSession {
  id: string
  deviceId: string | null
  userId: string | null
  mode: GameMode
  dailyDate: string | null
  status: GameStatus
  totalScore: number
  startedAt: Date
  finishedAt: Date | null
}

interface SessionRow {
  id: string
  device_id: string | null
  user_id: string | null
  mode: GameMode
  daily_date: string | Date | null
  status: GameStatus
  total_score: number
  started_at: Date
  finished_at: Date | null
}

const COLUMNS =
  'id, device_id, user_id, mode, daily_date, status, total_score, started_at, finished_at'

function toDateOnly(value: string | Date | null): string | null {
  if (value === null) return null
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return value
}

function rowToSession(row: SessionRow): GameSession {
  return {
    id: row.id,
    deviceId: row.device_id,
    userId: row.user_id,
    mode: row.mode,
    dailyDate: toDateOnly(row.daily_date),
    status: row.status,
    totalScore: Number(row.total_score),
    startedAt: new Date(row.started_at),
    finishedAt: row.finished_at ? new Date(row.finished_at) : null,
  }
}

export interface UserBestScore {
  userId: string
  bestScore: number | null
}

export class GameSessionRepository {
  constructor(private readonly db: Db | pg.PoolClient) {}

  async findById(id: string): Promise<GameSession | null> {
    const result = await this.db.query(`SELECT ${COLUMNS} FROM game_sessions WHERE id = $1`, [id])
    return result.rows.length > 0 ? rowToSession(result.rows[0]) : null
  }

  async insert(input: {
    mode: GameMode
    deviceId: string | null
    userId: string | null
    dailyDate: string | null
    status: GameStatus
  }): Promise<GameSession> {
    const result = await this.db.query(
      `INSERT INTO game_sessions (id, mode, device_id, user_id, daily_date, status, total_score)
       VALUES ($1, $2, $3, $4, $5, $6, 0)
       RETURNING ${COLUMNS}`,
      [crypto.randomUUID(), input.mode, input.deviceId, input.userId, input.dailyDate, input.status],
    )
    return rowToSession(result.rows[0])
  }

  async update(session: GameSession): Promise<void> {
    await this.db.query(
      `UPDATE game_sessions SET status = $2, total_score = $3, finished_at = $4 WHERE id = $1`,
      [session.id, session.status, session.totalScore, session.finishedAt],
    )
  }

  async findByModeAndDailyDateAndDeviceId(
    mode: GameMode,
    dailyDate: string,
    deviceId: string,
  ): Promise<GameSession | null> {
    const result = await this.db.query(
      `SELECT ${COLUMNS} FROM game_sessions WHERE mode = $1 AND daily_date = $2 AND device_id = $3 LIMIT 1`,
      [mode, dailyDate, deviceId],
    )
    return result.rows.length > 0 ? rowToSession(result.rows[0]) : null
  }

  async findByModeAndDailyDateAndUserId(
    mode: GameMode,
    dailyDate: string,
    userId: string,
  ): Promise<GameSession | null> {
    const result = await this.db.query(
      `SELECT ${COLUMNS} FROM game_sessions WHERE mode = $1 AND daily_date = $2 AND user_id = $3 LIMIT 1`,
      [mode, dailyDate, userId],
    )
    return result.rows.length > 0 ? rowToSession(result.rows[0]) : null
  }

  async findTopDaily(mode: GameMode, dailyDate: string, status: GameStatus, limit: number): Promise<GameSession[]> {
    const result = await this.db.query(
      `SELECT ${COLUMNS} FROM game_sessions
       WHERE mode = $1 AND daily_date = $2 AND status = $3
       ORDER BY total_score DESC
       LIMIT $4`,
      [mode, dailyDate, status, limit],
    )
    return result.rows.map(rowToSession)
  }

  async countByUserIdAndStatus(userId: string, status: GameStatus): Promise<number> {
    const result = await this.db.query(
      'SELECT COUNT(*)::int AS count FROM game_sessions WHERE user_id = $1 AND status = $2',
      [userId, status],
    )
    return Number(result.rows[0].count)
  }

  async findRecentFinished(userId: string, status: GameStatus, limit: number): Promise<GameSession[]> {
    const result = await this.db.query(
      `SELECT ${COLUMNS} FROM game_sessions
       WHERE user_id = $1 AND status = $2
       ORDER BY finished_at DESC
       LIMIT $3`,
      [userId, status, limit],
    )
    return result.rows.map(rowToSession)
  }

  async bestScore(userId: string, status: GameStatus): Promise<number> {
    const result = await this.db.query(
      'SELECT COALESCE(MAX(total_score), 0)::int AS best FROM game_sessions WHERE user_id = $1 AND status = $2',
      [userId, status],
    )
    return Number(result.rows[0].best)
  }

  async averageScore(userId: string, status: GameStatus): Promise<number> {
    const result = await this.db.query(
      'SELECT COALESCE(AVG(total_score), 0)::double precision AS avg FROM game_sessions WHERE user_id = $1 AND status = $2',
      [userId, status],
    )
    return Number(result.rows[0].avg)
  }

  async findBestScores(limit: number): Promise<UserBestScore[]> {
    const result = await this.db.query(
      `SELECT user_id AS "userId", MAX(total_score) AS "bestScore"
       FROM game_sessions
       WHERE user_id IS NOT NULL AND status = 'FINISHED'
       GROUP BY user_id
       ORDER BY "bestScore" DESC
       LIMIT $1`,
      [limit],
    )
    return result.rows.map((row) => ({
      userId: row.userId as string,
      bestScore: row.bestScore === null ? null : Number(row.bestScore),
    }))
  }

  async deleteAll(): Promise<void> {
    await this.db.query('DELETE FROM game_sessions')
  }
}
