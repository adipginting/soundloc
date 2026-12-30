import crypto from 'node:crypto'

import type { Clip } from '../clip/clip.js'
import type { ClientConnection, RoomStatus } from './types.js'

export interface Guess {
  lat: number
  lon: number
  distanceKm: number
  score: number
}

export class RoomPlayer {
  readonly reconnectToken = crypto.randomUUID().toString()
  readonly guesses = new Map<number, Guess>()
  readonly nextAcks = new Set<number>()
  connection: ClientConnection
  totalScore = 0
  disconnectedAt: number | null = null

  constructor(
    readonly id: string,
    connection: ClientConnection,
  ) {
    this.connection = connection
  }

  get name(): string {
    return this.connection.name
  }

  get userId(): string | null {
    return this.connection.userId
  }

  get deviceId(): string {
    return this.connection.deviceId
  }

  get connected(): boolean {
    return this.disconnectedAt === null
  }

  markDisconnected(): void {
    this.disconnectedAt = Date.now()
  }

  reattach(connection: ClientConnection): void {
    this.connection = connection
    this.disconnectedAt = null
  }

  addScore(score: number): void {
    this.totalScore += score
  }

  resetProgress(): void {
    this.guesses.clear()
    this.nextAcks.clear()
    this.totalScore = 0
  }
}

/** An ephemeral, in-memory game room. */
export class Room {
  players: RoomPlayer[] = []
  status: RoomStatus = 'WAITING'
  clips: Clip[] = []
  totalRounds = 0
  currentRound = 0
  lastActivityAt = Date.now()
  /** Serialises mutation of this room's state. */
  lock: Promise<void> = Promise.resolve()

  constructor(
    readonly code: string,
    public hostPlayerId: string,
  ) {}

  findPlayer(playerId: string | null): RoomPlayer | null {
    if (playerId === null) return null
    return this.players.find((player) => player.id === playerId) ?? null
  }

  findByReconnectToken(token: string): RoomPlayer | null {
    return this.players.find((player) => player.reconnectToken === token) ?? null
  }

  addPlayer(player: RoomPlayer): void {
    this.players.push(player)
  }

  removePlayer(player: RoomPlayer): void {
    this.players = this.players.filter((p) => p !== player)
  }

  connectedCount(): number {
    return this.players.filter((player) => player.connected).length
  }

  connectedPlayers(): RoomPlayer[] {
    return this.players.filter((player) => player.connected)
  }

  touch(): void {
    this.lastActivityAt = Date.now()
  }

  resetToLobby(): void {
    for (const player of this.players) player.resetProgress()
    this.clips = []
    this.totalRounds = 0
    this.currentRound = 0
    this.status = 'WAITING'
    this.touch()
  }

  playersByScoreDescending(): RoomPlayer[] {
    return [...this.players].sort((a, b) => b.totalScore - a.totalScore)
  }

  /** Runs `work` exclusively for this room, mirroring the old `synchronized (room)`. */
  async withLock<T>(work: () => Promise<T>): Promise<T> {
    const previous = this.lock
    let release!: () => void
    this.lock = new Promise<void>((resolve) => {
      release = resolve
    })
    await previous
    try {
      return await work()
    } finally {
      release()
    }
  }
}
