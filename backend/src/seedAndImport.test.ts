import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { ClipRepository } from './clip/clipRepository.js'
import { createPool, runMigrations } from './config/db.js'
import { loadProperties } from './config/properties.js'
import { seedDevClips } from './content/devClipSeeder.js'
import { importManifest } from './content/manifestImporter.js'
import { clean, integrationTest } from './test/it.js'

const ctx = integrationTest()
const api = (path: string, init?: RequestInit) => fetch(`${ctx.baseUrl}${path}`, init)

const silentLog = { info: () => {}, warn: () => {}, debug: () => {}, error: () => {} } as never

describe('content pipeline', () => {
  it('generates playable WAV clips with the dev seeder (and is idempotent)', async () => {
    await clean(ctx.db)
    const dir = mkdtempSync(path.join(os.tmpdir(), 'soundloc-seed-'))
    // Point the running app's media dir at a fresh directory via a dev seed server,
    // and exercise the seeder directly against the same database.
    const props = loadProperties(process.env, { mediaDir: dir, devSeed: { enabled: true } })

    await seedDevClips(ctx.db, props, silentLog)
    const first = await new ClipRepository(ctx.db).findAll()
    expect(first).toHaveLength(8)
    expect(existsSync(path.join(dir, 'dev-01-lofoten.wav'))).toBe(true)

    await seedDevClips(ctx.db, props, silentLog)
    const second = await new ClipRepository(ctx.db).findAll()
    expect(second).toHaveLength(8)
    expect(second.map((clip) => clip.id)).toEqual(first.map((clip) => clip.id))
  })

  it('imports a manifest and serves media with range requests', async () => {
    await clean(ctx.db)
    const dir = mkdtempSync(path.join(os.tmpdir(), 'soundloc-import-'))
    writeFileSync(path.join(dir, 'clip.wav'), Buffer.from('RIFF....WAVEfmt '))
    const manifest = path.join(dir, 'manifest.yml')
    writeFileSync(
      manifest,
      [
        'clips:',
        '  - audioFile: clip.wav',
        '    title: Test clip',
        '    lat: 10.5',
        '    lon: -20.25',
        '    placeName: Somewhere',
        '    country: Nowhere',
        '    author: Tester',
        '    license: CC BY 4.0',
        '    sourceUrl: https://example.org/clip',
        '    durationSeconds: 12',
      ].join('\n'),
    )
    const props = loadProperties(process.env, { mediaDir: dir, manifest })
    await importManifest(ctx.db, props, silentLog)
    const clips = await new ClipRepository(ctx.db).findAll()
    expect(clips).toHaveLength(1)
    expect(clips[0].title).toBe('Test clip')

    // The app's media dir is its own temp dir; write there and fetch with a range.
    const mediaFile = path.join(ctx.mediaDir, 'audio.wav')
    writeFileSync(mediaFile, Buffer.from('0123456789'))
    const full = await api('/media/audio.wav')
    expect(full.status).toBe(200)
    expect(await full.text()).toBe('0123456789')

    const partial = await api('/media/audio.wav', { headers: { range: 'bytes=2-5' } })
    expect(partial.status).toBe(206)
    expect(partial.headers.get('content-range')).toBe('bytes 2-5/10')
    expect(await partial.text()).toBe('2345')

    const missing = await api('/media/nope.wav')
    expect(missing.status).toBe(404)
  })

  it('serves runtime config', async () => {
    const response = await api('/api/config')
    expect(response.status).toBe(200)
    const config = await response.json()
    expect(config.roundsPerGame).toBe(5)
    expect(config.maxRoundPoints).toBe(5000)
    expect(config.tileUrl).toContain('tile')
  })
})
