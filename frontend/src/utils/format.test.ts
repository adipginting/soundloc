import { describe, expect, it } from 'vitest'

import { formatCoords, formatDistance, formatNumber } from './format'

describe('formatNumber', () => {
  it('groups thousands', () => {
    expect(formatNumber(20410)).toBe('20,410')
    expect(formatNumber(42)).toBe('42')
  })
})

describe('formatDistance', () => {
  it('uses metres below one kilometre', () => {
    expect(formatDistance(0.42)).toBe('420 m')
  })

  it('uses kilometres and rounds', () => {
    expect(formatDistance(1284.3)).toBe('1,284 km')
    expect(formatDistance(1)).toBe('1 km')
  })
})

describe('formatCoords', () => {
  it('appends the correct hemisphere', () => {
    expect(formatCoords(68.15, 13.61)).toBe('68.15°N · 13.61°E')
    expect(formatCoords(-3.47, -62.27)).toBe('3.47°S · 62.27°W')
  })
})
