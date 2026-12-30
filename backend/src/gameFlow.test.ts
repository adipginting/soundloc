import { beforeEach, describe, expect, it } from 'vitest'

import { clean, integrationTest, jsonHeaders, seedClips } from './test/it.js'

const ctx = integrationTest()
const api = (path: string, init?: RequestInit) => fetch(`${ctx.baseUrl}${path}`, init)

describe('classic game flow', () => {
  beforeEach(async () => {
    await clean(ctx.db)
  })

  it('plays a full classic game', async () => {
    await seedClips(ctx.db, 6)

    const created = await api('/api/games', { method: 'POST', headers: jsonHeaders('dev-1') })
    expect(created.status).toBe(200)
    const createdText = await created.text()
    expect(createdText).not.toContain('latitude')
    expect(createdText).not.toContain('longitude')
    const game = JSON.parse(createdText)
    expect(game.mode).toBe('CLASSIC')
    expect(game.rounds).toHaveLength(5)

    for (let round = 0; round < 5; round++) {
      const response = await api(`/api/games/${game.sessionId}/rounds/${round}/guess`, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ lat: 0, lon: 0 }),
      })
      expect(response.status).toBe(200)
      const result = await response.json()
      expect(typeof result.actual.lat).toBe('number')
      if (round === 4) expect(result.finished).toBe(true)
    }

    const summaryResponse = await api(`/api/games/${game.sessionId}`)
    const summary = await summaryResponse.json()
    expect(summary.status).toBe('FINISHED')
    expect(summary.totalScore).toBeGreaterThanOrEqual(0)
    expect(summary.finishedAt).not.toBeNull()
    expect(summary.rounds).toHaveLength(5)
  })

  it('rejects a game when there are not enough clips', async () => {
    await seedClips(ctx.db, 2)
    const response = await api('/api/games', { method: 'POST', headers: jsonHeaders('dev-1') })
    expect(response.status).toBe(409)
  })

  it('rejects a duplicate guess', async () => {
    await seedClips(ctx.db, 5)
    const created = await api('/api/games', { method: 'POST', headers: jsonHeaders('dev-1') })
    const game = await created.json()
    const guess = (lat: number, lon: number) =>
      api(`/api/games/${game.sessionId}/rounds/0/guess`, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ lat, lon }),
      })

    expect((await guess(1, 1)).status).toBe(200)
    expect((await guess(2, 2)).status).toBe(409)
  })
})
