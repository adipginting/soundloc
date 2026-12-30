import { describe, expect, it } from 'vitest'

import { haversineKm } from './geo/geo.js'
import { score } from './game/scoring.js'
import { hashPassword, verifyPassword } from './auth/passwords.js'

describe('scoring', () => {
  it('awards the maximum for a near-perfect guess', () => {
    expect(score(0, 5000, 1500)).toBe(5000)
    expect(score(0.05, 5000, 1500)).toBe(5000)
  })

  it('decays exponentially with distance', () => {
    const expected = Math.round(5000 * Math.exp(-1500 / 1500))
    expect(score(1500, 5000, 1500)).toBe(expected)
    expect(score(20_000, 5000, 1500)).toBeLessThan(10)
  })
})

describe('geo', () => {
  it('computes great-circle distance', () => {
    const parisToLondon = haversineKm(48.8566, 2.3522, 51.5074, -0.1278)
    expect(parisToLondon).toBeGreaterThan(330)
    expect(parisToLondon).toBeLessThan(350)
    expect(haversineKm(10, 20, 10, 20)).toBe(0)
  })
})

describe('passwords', () => {
  it('hashes and verifies with scrypt', async () => {
    const stored = await hashPassword('supersecret')
    expect(stored.startsWith('scrypt$')).toBe(true)
    expect(await verifyPassword('supersecret', stored)).toBe(true)
    expect(await verifyPassword('wrong', stored)).toBe(false)
  })
})
