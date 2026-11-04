import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/api/client', () => ({
  api: {
    createGame: vi.fn(),
    createDaily: vi.fn(),
    submitGuess: vi.fn(),
    getGame: vi.fn(),
  },
}))

import { api } from '@/api/client'
import { useGameStore } from './game'

const gameView = {
  sessionId: 's1',
  mode: 'CLASSIC',
  totalRounds: 2,
  maxRoundPoints: 5000,
  rounds: [{ roundIndex: 0, clip: { id: 'c1', title: 'Clip', audioUrl: '/media/a', attribution: {} } }],
}

describe('game store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('starts a classic game and resets state', async () => {
    vi.mocked(api.createGame).mockResolvedValue(gameView as never)
    const store = useGameStore()

    await store.startGame()

    expect(store.session?.sessionId).toBe('s1')
    expect(store.currentRound).toBe(0)
    expect(store.error).toBe('')
    expect(store.isDaily).toBe(false)
  })

  it('records an error when starting fails', async () => {
    vi.mocked(api.createGame).mockRejectedValue(new Error('Not enough clips'))
    const store = useGameStore()

    await store.startGame()

    expect(store.session).toBeNull()
    expect(store.error).toBe('Not enough clips')
  })

  it('submits a guess and tracks the running score', async () => {
    vi.mocked(api.createGame).mockResolvedValue(gameView as never)
    vi.mocked(api.submitGuess).mockResolvedValue({
      roundIndex: 0,
      distanceKm: 12,
      score: 4990,
      totalScore: 4990,
      finished: false,
      actual: { lat: 1, lon: 2 },
      attribution: {},
    } as never)
    const store = useGameStore()
    await store.startGame()

    await store.submitGuess(1, 2)

    expect(api.submitGuess).toHaveBeenCalledWith('s1', 0, 1, 2)
    expect(store.lastGuess).toEqual({ lat: 1, lon: 2 })
    expect(store.runningScore).toBe(4990)
  })

  it('advances to the next round and clears the last result', async () => {
    vi.mocked(api.createGame).mockResolvedValue(gameView as never)
    const store = useGameStore()
    await store.startGame()

    store.advanceRound()

    expect(store.currentRound).toBe(1)
    expect(store.lastResult).toBeNull()
    expect(store.lastGuess).toBeNull()
  })

  it('starts a daily game with the daily flag set', async () => {
    vi.mocked(api.createDaily).mockResolvedValue({ ...gameView, mode: 'DAILY' } as never)
    const store = useGameStore()

    await store.startDaily()

    expect(store.isDaily).toBe(true)
  })
})
