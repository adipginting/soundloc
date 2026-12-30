import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import type { FastifyInstance } from 'fastify'
import type { Pool } from 'pg'
import { afterAll, beforeAll } from 'vitest'

import { buildApp } from '../app.js'
import { ClipRepository } from '../clip/clipRepository.js'
import { createPool, runMigrations } from '../config/db.js'
import { loadProperties, type PropertyOverrides } from '../config/properties.js'
import { GameSessionRepository } from '../game/gameSessionRepository.js'
import { RoundRepository } from '../game/roundRepository.js'
import { UserRepository } from '../user/userRepository.js'

export const TEST_CONTAINER = 'soundloc-it-postgres'
export const TEST_PORT = 5439

export interface TestContext {
  app: FastifyInstance
  db: Pool
  baseUrl: string
  mediaDir: string
}

function dockerAvailable(): boolean {
  try {
    execFileSync('docker', ['info'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

async function waitForPostgres(port: number, timeoutMs = 30000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  let lastError: unknown
  while (Date.now() < deadline) {
    const pool = createPool(
      loadProperties(process.env, {
        database: {
          connectionString: '',
          host: '127.0.0.1',
          port,
          database: 'soundloc_test',
          user: 'soundloc',
          password: 'soundloc',
          ssl: false,
        },
      }),
    )
    try {
      await pool.query('SELECT 1')
      await pool.end()
      return
    } catch (error) {
      lastError = error
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`PostgreSQL did not become ready: ${String(lastError)}`)
}

async function ensurePostgres(): Promise<number> {
  if (!dockerAvailable()) {
    throw new Error('Docker is required for integration tests (PostgreSQL container)')
  }
  const status = execFileSync(
    'docker',
    ['ps', '-a', '--filter', `name=^/${TEST_CONTAINER}$`, '--format', '{{.State}}:{{.Status}}'],
    { encoding: 'utf8' },
  ).trim()
  const state = status.split(':')[0]
  if (state === '') {
    execFileSync('docker', [
      'run',
      '-d',
      '--rm',
      '--name',
      TEST_CONTAINER,
      '-e',
      'POSTGRES_DB=soundloc_test',
      '-e',
      'POSTGRES_USER=soundloc',
      '-e',
      'POSTGRES_PASSWORD=soundloc',
      '-p',
      `${TEST_PORT}:5432`,
      'postgres:16-alpine',
    ])
  } else if (state !== 'running' && state !== 'restarting') {
    execFileSync('docker', ['start', TEST_CONTAINER])
  }
  await waitForPostgres(TEST_PORT)
  return TEST_PORT
}

/** Boots the full app against a real PostgreSQL container, like the old *IT suites. */
export function integrationTest(overrides: PropertyOverrides = {}): TestContext {
  const ctx = {} as TestContext

  beforeAll(async () => {
    const port = await ensurePostgres()
    const mediaDir = mkdtempSync(path.join(os.tmpdir(), 'soundloc-it-media-'))
    const properties = loadProperties(process.env, {
      mediaDir,
      manifest: path.join(mediaDir, '..', 'soundloc-it-manifest.yml'),
      importer: { enabled: false },
      devSeed: { enabled: false },
      logLevel: process.env.DEBUG_IT ? 'error' : 'silent',
      logJson: true,
      corsOrigins: ['http://localhost:5173'],
      database: {
        connectionString: '',
        host: '127.0.0.1',
        port,
        database: 'soundloc_test',
        user: 'soundloc',
        password: 'soundloc',
        ssl: false,
      },
      security: {
        jwtSecret: 'integration-test-secret-that-is-long-enough-1234567890',
        tokenTtlDays: 30,
      },
      ...overrides,
    })
    ctx.mediaDir = mediaDir
    ctx.db = createPool(properties)
    await runMigrations(ctx.db)
    await clean(ctx.db)
    ctx.app = await buildApp({ properties, db: ctx.db })
    await ctx.app.listen({ port: 0, host: '127.0.0.1' })
    const address = ctx.app.server.address()
    if (address === null || typeof address === 'string') throw new Error('No listen address')
    ctx.baseUrl = `http://127.0.0.1:${address.port}`
  })

  afterAll(async () => {
    if (ctx.app) await ctx.app.close()
  })

  return ctx
}

export async function clean(db: Pool): Promise<void> {
  await new RoundRepository(db).deleteAll()
  await new GameSessionRepository(db).deleteAll()
  await new ClipRepository(db).deleteAll()
  await new UserRepository(db).deleteAll()
}

export async function seedClips(db: Pool, count: number): Promise<void> {
  const repo = new ClipRepository(db)
  for (let i = 0; i < count; i++) {
    await repo.upsertByAudioFile({
      title: `Clip ${i}`,
      audioFile: `it-${i}.wav`,
      latitude: -60 + i * 30,
      longitude: -150 + i * 60,
      placeName: `Place ${i}`,
      country: `Country ${i}`,
      author: `Author ${i}`,
      license: 'CC0 1.0',
      durationSeconds: 15,
    })
  }
}

export function jsonHeaders(deviceId?: string): Record<string, string> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (deviceId) headers['x-device-id'] = deviceId
  return headers
}

export function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` }
}
