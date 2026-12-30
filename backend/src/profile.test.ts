import { beforeEach, describe, expect, it } from 'vitest'

import { bearer, clean, integrationTest, jsonHeaders, seedClips } from './test/it.js'

const ctx = integrationTest()
const api = (path: string, init?: RequestInit) => fetch(`${ctx.baseUrl}${path}`, init)

async function register(displayName: string, email: string): Promise<string> {
  const response = await api('/api/auth/register', {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ email, displayName, password: 'supersecret' }),
  })
  return (await response.json()).token as string
}

describe('profile', () => {
  beforeEach(async () => {
    await clean(ctx.db)
  })

  it('returns stats and recent games for the signed-in account', async () => {
    await seedClips(ctx.db, 6)
    const token = await register('Ada', 'ada@example.com')
    const created = await api('/api/games', { method: 'POST', headers: { ...jsonHeaders('dev-profile'), ...bearer(token) } })
    const sessionId = (await created.json()).sessionId as string
    for (let round = 0; round < 5; round++) {
      await api(`/api/games/${sessionId}/rounds/${round}/guess`, {
        method: 'POST',
        headers: { ...jsonHeaders(), ...bearer(token) },
        body: JSON.stringify({ lat: 0, lon: 0 }),
      })
    }

    const response = await api('/api/me', { headers: bearer(token) })
    expect(response.status).toBe(200)
    const profile = await response.json()
    expect(profile.displayName).toBe('Ada')
    expect(profile.gamesPlayed).toBe(1)
    expect(profile.recentGames).toHaveLength(1)
    expect(profile.recentGames[0].mode).toBe('CLASSIC')
    expect(profile.bestScore).toBeGreaterThanOrEqual(0)
  })

  it('requires authentication', async () => {
    const response = await api('/api/me')
    expect(response.status).toBe(401)
  })
})
