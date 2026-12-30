import crypto from 'node:crypto'
import type pg from 'pg'

import type { Db } from '../config/db.js'

export interface User {
  id: string
  email: string
  displayName: string
  passwordHash: string
  createdAt: Date
}

interface UserRow {
  id: string
  email: string
  display_name: string
  password_hash: string
  created_at: Date
}

const COLUMNS = 'id, email, display_name, password_hash, created_at'

function rowToUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    passwordHash: row.password_hash,
    createdAt: new Date(row.created_at),
  }
}

export class UserRepository {
  constructor(private readonly db: Db | pg.PoolClient) {}

  async findById(id: string): Promise<User | null> {
    const result = await this.db.query(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id])
    return result.rows.length > 0 ? rowToUser(result.rows[0]) : null
  }

  async findByEmailIgnoreCase(email: string): Promise<User | null> {
    const result = await this.db.query(`SELECT ${COLUMNS} FROM users WHERE LOWER(email) = LOWER($1)`, [email])
    return result.rows.length > 0 ? rowToUser(result.rows[0]) : null
  }

  async existsByEmailIgnoreCase(email: string): Promise<boolean> {
    const result = await this.db.query('SELECT 1 FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1', [email])
    return result.rows.length > 0
  }

  async findByIds(ids: string[]): Promise<User[]> {
    if (ids.length === 0) return []
    const result = await this.db.query(`SELECT ${COLUMNS} FROM users WHERE id = ANY($1::uuid[])`, [ids])
    return result.rows.map(rowToUser)
  }

  async insert(input: { email: string; displayName: string; passwordHash: string }): Promise<User> {
    const result = await this.db.query(
      `INSERT INTO users (id, email, display_name, password_hash)
       VALUES ($1, $2, $3, $4)
       RETURNING ${COLUMNS}`,
      [crypto.randomUUID(), input.email, input.displayName, input.passwordHash],
    )
    return rowToUser(result.rows[0])
  }

  async deleteAll(): Promise<void> {
    await this.db.query('DELETE FROM users')
  }
}
