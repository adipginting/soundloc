import { readFile, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

import pg from 'pg'

import type { Properties } from './properties.js'

const { Pool } = pg

export type Db = pg.Pool
export type Queryable = pg.Pool | pg.PoolClient

/**
 * Creates the PostgreSQL pool. Settings accept either a single `DATABASE_URL`
 * or individual `PG*` variables (defaults match docker-compose).
 */
export function createPool(props: Properties): Db {
  const { database } = props
  const config: pg.PoolConfig = database.connectionString
    ? { connectionString: database.connectionString }
    : {
        host: database.host,
        port: database.port,
        database: database.database,
        user: database.user,
        password: database.password,
      }
  if (database.ssl) {
    config.ssl = { rejectUnauthorized: false }
  }
  return new Pool(config)
}

/** Applies the versioned SQL migrations in `sql/` (replaces Flyway). */
export async function runMigrations(db: Db, sqlDir?: string): Promise<string[]> {
  const dir = sqlDir ?? defaultMigrationsDir()
  const files = (await readdir(dir)).filter((file) => file.endsWith('.sql')).sort(byVersion)
  await db.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version    VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `)
  const applied = new Set(
    (await db.query<{ version: string }>('SELECT version FROM schema_migrations')).rows.map((row) => row.version),
  )
  const freshlyApplied: string[] = []
  for (const file of files) {
    const version = file.replace(/\.sql$/, '')
    if (applied.has(version)) continue
    const sql = await readFile(path.join(dir, file), 'utf8')
    const client = await db.connect()
    try {
      await client.query('BEGIN')
      await client.query(sql)
      await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [version])
      await client.query('COMMIT')
      freshlyApplied.push(version)
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }
  return freshlyApplied
}

function defaultMigrationsDir(): string {
  // dist/config/db.js -> backend/sql ; src/config/db.ts -> backend/sql
  const here = path.dirname(fileURLToPath(import.meta.url))
  return path.resolve(here, '..', '..', 'sql')
}

function byVersion(a: string, b: string): number {
  const num = (name: string) => Number.parseInt(name.match(/^V(\d+)/)?.[1] ?? '0', 10)
  return num(a) - num(b)
}

export async function inTransaction<T>(db: Db, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await db.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
