import { describe, expect, it } from 'vitest'

import { clean, integrationTest, jsonHeaders } from './test/it.js'

// The app itself does not seed on build; the seeder is run at startup in main.ts.
// Boot the real server with dev-seed enabled and confirm a fresh instance is playable.
const ctx = integrationTest({ devSeed: { enabled: true } })
const api = (path: string, init?: RequestInit) => fetch(`${ctx.baseUrl}${path}`, init)

describe('dev seed', () => {
  it('seeds clips and audio that a guest can play', async () => {
    await clean(ctx.db)
    const { seedDevClips } = await import('./content/devClipSeeder.js')
    const { loadProperties } = await import('./config/properties.js')
    const properties = loadProperties(process.env, { mediaDir: ctx.mediaDir, devSeed: { enabled: true } })
    await seedDevClips(ctx.db, properties, { info: () => {}, warn: () => {}, debug: () => {}, error: () => {} } as never)

    const created = await api('/api/games', { method: 'POST', headers: jsonHeaders('dev-seed') })
    expect(created.status).toBe(200)
    const game = await created.json()
    expect(game.rounds).toHaveLength(5)
    const audio = await api(game.rounds[0].clip.audioUrl)
    expect(audio.status).toBe(200)
    expect(audio.headers.get('content-type')).toBe('audio/wav')
  })
})
