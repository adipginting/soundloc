import { beforeEach, describe, expect, it } from 'vitest'

import { clean, integrationTest, jsonHeaders, seedClips } from './test/it.js'

const ctx = integrationTest()
const api = (path: string, init?: RequestInit) => fetch(`${ctx.baseUrl}${path}`, init)

async function daily(deviceId: string) {
  const response = await api('/api/daily', { method: 'POST', headers: jsonHeaders(deviceId) })
  expect(response.status).toBe(200)
  return response.json()
}

describe('daily challenge', () => {
  beforeEach(async () => {
    await clean(ctx.db)
  })

  it('shares the same seed and is idempotent per device', async () => {
    await seedClips(ctx.db, 6)
    const first = await daily('device-a')
    const second = await daily('device-a')
    const other = await daily('device-b')

    expect(first.mode).toBe('DAILY')
    expect(first.rounds).toHaveLength(5)
    expect(first.sessionId).toBe(second.sessionId)
    expect(first.sessionId).not.toBe(other.sessionId)
    const ids = (game: { rounds: Array<{ clip: { id: string } }> }) =>
      game.rounds.map((round) => round.clip.id)
    expect(ids(first)).toEqual(ids(other))
  })

  it('shows finished daily games on the leaderboard', async () => {
    await seedClips(ctx.db, 6)
    const game = await daily('device-a')

    for (let round = 0; round < 5; round++) {
      await api(`/api/games/${game.sessionId}/rounds/${round}/guess`, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ lat: 0, lon: 0 }),
      })
    }

    const response = await api('/api/daily/leaderboard')
    expect(response.status).toBe(200)
    const leaderboard = await response.json()
    expect(leaderboard.entries.length).toBeGreaterThan(0)
    expect(leaderboard.entries[0].totalScore).toBeGreaterThanOrEqual(0)
  })
})
