import { defineStore } from 'pinia'

import { MultiplayerSocket, type MultiplayerMessage } from '@/api/multiplayer'
import type { ClipAudio, LatLon, RevealLocation } from '@/api/types'

export type MultiplayerPhase = 'idle' | 'waiting' | 'playing' | 'revealing' | 'finished'

interface LobbyPlayer {
  playerId: string
  name: string
  totalScore: number
  connected: boolean
}

interface PlayerResult {
  playerId: string
  name: string
  guessLat: number
  guessLon: number
  distanceKm: number
  score: number
  totalScore: number
}

interface FinalScore {
  rank: number
  playerId: string
  name: string
  totalScore: number
}

interface MultiplayerState {
  phase: MultiplayerPhase
  connecting: boolean
  connectionLost: boolean
  name: string
  playerId: string | null
  reconnectToken: string | null
  code: string
  hostPlayerId: string
  players: LobbyPlayer[]
  roundIndex: number
  totalRounds: number
  clip: ClipAudio | null
  guess: LatLon | null
  guessLocked: boolean
  revealRound: number
  actual: RevealLocation | null
  results: PlayerResult[]
  finalScores: FinalScore[]
  winnerPlayerId: string | null
  myTotal: number
  error: string
}

const MAX_RECONNECT_ATTEMPTS = 6

let socket: MultiplayerSocket | null = null
let listening = false

export const useMultiplayerStore = defineStore('multiplayer', {
  state: (): MultiplayerState => ({
    phase: 'idle',
    connecting: false,
    connectionLost: false,
    name: '',
    playerId: null,
    reconnectToken: null,
    code: '',
    hostPlayerId: '',
    players: [],
    roundIndex: 0,
    totalRounds: 0,
    clip: null,
    guess: null,
    guessLocked: false,
    revealRound: 0,
    actual: null,
    results: [],
    finalScores: [],
    winnerPlayerId: null,
    myTotal: 0,
    error: '',
  }),

  getters: {
    isHost: (state): boolean => state.playerId !== null && state.playerId === state.hostPlayerId,
    canRematch: (state): boolean =>
      state.phase === 'finished' && state.playerId !== null && state.playerId === state.hostPlayerId,
  },

  actions: {
    ensureListener() {
      if (listening) return
      socket = new MultiplayerSocket()
      socket.onMessage((message) => this.handleMessage(message))
      socket.onClose(() => this.handleSocketClose())
      listening = true
    },

    async hostRoom(name: string) {
      await this.open(name)
      socket?.send({ type: 'create', name })
    },

    async joinRoom(code: string, name: string) {
      await this.open(name)
      socket?.send({ type: 'join', code: code.trim().toUpperCase(), name })
    },

    async open(name: string) {
      this.reset()
      this.name = name
      this.connecting = true
      this.ensureListener()
      try {
        await socket?.connect(name)
      } catch (error) {
        this.error = (error as Error).message
      } finally {
        this.connecting = false
      }
    },

    startGame() {
      socket?.send({ type: 'start' })
    },

    rematch() {
      socket?.send({ type: 'rematch' })
    },

    submitGuess(lat: number, lon: number) {
      if (this.guessLocked || !this.clip) return
      this.guess = { lat, lon }
      this.guessLocked = true
      socket?.send({ type: 'guess', roundIndex: this.roundIndex, lat, lon })
    },

    readyForNext() {
      socket?.send({ type: 'next' })
    },

    leave() {
      socket?.send({ type: 'leave' })
      socket?.close()
      this.reset()
    },

    reset() {
      this.phase = 'idle'
      this.connectionLost = false
      this.playerId = null
      this.reconnectToken = null
      this.code = ''
      this.hostPlayerId = ''
      this.players = []
      this.roundIndex = 0
      this.totalRounds = 0
      this.clip = null
      this.guess = null
      this.guessLocked = false
      this.revealRound = 0
      this.actual = null
      this.results = []
      this.finalScores = []
      this.winnerPlayerId = null
      this.myTotal = 0
      this.error = ''
    },

    handleSocketClose() {
      // Intentional leave clears the room code before the socket closes.
      if (!this.code || !this.reconnectToken) return
      this.connectionLost = true
      void this.attemptReconnect(0)
    },

    async attemptReconnect(attempt: number) {
      if (!this.code || !this.reconnectToken) return
      if (attempt >= MAX_RECONNECT_ATTEMPTS) {
        this.error = 'Lost connection to the room.'
        return
      }
      const delay = Math.min(1000 * 2 ** attempt, 8000)
      await new Promise((resolve) => setTimeout(resolve, delay))
      try {
        await socket?.connect(this.name)
        socket?.send({ type: 'rejoin', code: this.code, token: this.reconnectToken })
        this.connectionLost = false
      } catch {
        await this.attemptReconnect(attempt + 1)
      }
    },

    handleMessage(message: MultiplayerMessage) {
      switch (message.type) {
        case 'welcome':
          this.playerId = message.playerId as string
          this.reconnectToken = (message.reconnectToken as string) ?? this.reconnectToken
          break
        case 'room': {
          this.code = message.code as string
          this.hostPlayerId = message.hostPlayerId as string
          this.players = message.players as LobbyPlayer[]
          this.totalRounds = message.totalRounds as number
          if (message.status === 'WAITING') {
            this.phase = 'waiting'
            this.clip = null
            this.guess = null
            this.revealRound = 0
            this.actual = null
            this.results = []
            this.finalScores = []
            this.myTotal = 0
          }
          break
        }
        case 'round':
          this.roundIndex = message.roundIndex as number
          this.totalRounds = message.totalRounds as number
          this.clip = message.clip as ClipAudio
          this.guess = null
          this.guessLocked = false
          this.actual = null
          this.results = []
          this.phase = 'playing'
          break
        case 'reveal': {
          this.revealRound = message.roundIndex as number
          this.actual = message.actual as RevealLocation
          this.results = message.results as PlayerResult[]
          const mine = this.results.find((result) => result.playerId === this.playerId)
          if (mine) {
            this.myTotal = mine.totalScore
          }
          this.phase = 'revealing'
          break
        }
        case 'finished': {
          this.finalScores = message.scores as FinalScore[]
          this.winnerPlayerId = (message.winnerPlayerId as string) ?? null
          const mine = this.finalScores.find((score) => score.playerId === this.playerId)
          if (mine) {
            this.myTotal = mine.totalScore
          }
          this.phase = 'finished'
          break
        }
        case 'playerDisconnected':
        case 'playerReconnected': {
          const playerId = message.playerId as string
          const connected = message.type === 'playerReconnected'
          this.players = this.players.map((player) =>
            player.playerId === playerId ? { ...player, connected } : player,
          )
          break
        }
        case 'gameAborted':
          this.error = (message.reason as string) ?? 'The game was aborted.'
          break
        case 'error':
          this.error = message.message as string
          break
        default:
          break
      }
    },
  },
})
