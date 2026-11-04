import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { useMultiplayerStore } from './multiplayer'

const clip = { id: 'c1', title: 'Clip', audioUrl: '/media/a', attribution: {} }

describe('multiplayer store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('follows the room lifecycle through to a rematch-able finish', () => {
    const store = useMultiplayerStore()

    store.handleMessage({ type: 'welcome', playerId: 'p1', name: 'Ada', reconnectToken: 'tok' })
    expect(store.playerId).toBe('p1')
    expect(store.reconnectToken).toBe('tok')

    store.handleMessage({
      type: 'room',
      code: 'ABCD',
      hostPlayerId: 'p1',
      status: 'WAITING',
      totalRounds: 0,
      players: [{ playerId: 'p1', name: 'Ada', totalScore: 0, connected: true }],
    })
    expect(store.phase).toBe('waiting')
    expect(store.code).toBe('ABCD')

    store.handleMessage({ type: 'round', roundIndex: 0, totalRounds: 5, clip })
    expect(store.phase).toBe('playing')
    expect(store.clip?.id).toBe('c1')
    expect(store.guessLocked).toBe(false)

    store.handleMessage({
      type: 'reveal',
      roundIndex: 0,
      actual: { lat: 1, lon: 2 },
      results: [
        {
          playerId: 'p1',
          name: 'Ada',
          guessLat: 0,
          guessLon: 0,
          distanceKm: 5,
          score: 100,
          totalScore: 100,
        },
      ],
    })
    expect(store.phase).toBe('revealing')
    expect(store.myTotal).toBe(100)

    store.handleMessage({
      type: 'finished',
      scores: [{ rank: 1, playerId: 'p1', name: 'Ada', totalScore: 100 }],
      winnerPlayerId: 'p1',
    })
    expect(store.phase).toBe('finished')
    expect(store.canRematch).toBe(true)
  })

  it('tracks player presence changes', () => {
    const store = useMultiplayerStore()
    store.handleMessage({
      type: 'room',
      code: 'ABCD',
      hostPlayerId: 'p1',
      status: 'WAITING',
      totalRounds: 0,
      players: [
        { playerId: 'p1', name: 'Ada', totalScore: 0, connected: true },
        { playerId: 'p2', name: 'Bob', totalScore: 0, connected: true },
      ],
    })

    store.handleMessage({ type: 'playerDisconnected', playerId: 'p2' })
    expect(store.players.find((player) => player.playerId === 'p2')?.connected).toBe(false)

    store.handleMessage({ type: 'playerReconnected', playerId: 'p2' })
    expect(store.players.find((player) => player.playerId === 'p2')?.connected).toBe(true)
  })

  it('records socket and server errors', () => {
    const store = useMultiplayerStore()

    store.handleMessage({ type: 'error', message: 'No room with that code' })
    expect(store.error).toBe('No room with that code')

    store.handleMessage({ type: 'gameAborted', reason: 'Not enough connected players' })
    expect(store.error).toBe('Not enough connected players')
  })
})
