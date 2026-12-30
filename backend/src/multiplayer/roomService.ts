import crypto from 'node:crypto'
import type { FastifyBaseLogger } from 'fastify'

import { ClipRepository } from '../clip/clipRepository.js'
import type { Db } from '../config/db.js'
import type { Properties } from '../config/properties.js'
import { score as scoreForDistance } from '../game/scoring.js'
import { toClipAudio, toRevealLocation } from '../game/views.js'
import { haversineKm } from '../geo/geo.js'
import { Room, RoomPlayer } from './room.js'
import type { ClientConnection, RoomStatus, ServerMessage } from './types.js'

const MAX_PLAYERS = 4
const MIN_PLAYERS = 2
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/**
 * Ephemeral, in-memory real-time rooms. State lives in this process only, so
 * multiplayer works with a single backend instance. Disconnected players keep
 * their seat for a grace period and can rejoin with their reconnect token.
 */
export class RoomService {
  private readonly rooms = new Map<string, Room>()

  constructor(
    private readonly db: Db,
    private readonly properties: Properties,
    private readonly log: FastifyBaseLogger,
  ) {}

  async create(connection: ClientConnection, requestedName: string | null): Promise<void> {
    applyRequestedName(connection, requestedName)
    const code = this.generateCode()
    const host = new RoomPlayer(crypto.randomUUID(), connection)
    const room = new Room(code, host.id)
    room.addPlayer(host)
    this.rooms.set(code, room)
    connection.roomCode = code
    connection.playerId = host.id

    this.send(connection, this.welcome(host))
    this.send(room, this.roomPayload(room))
  }

  async join(connection: ClientConnection, rawCode: string | null): Promise<void> {
    const code = normalizeCode(rawCode)
    if (code === null) {
      this.error(connection, 'Enter a room code')
      return
    }
    const room = this.rooms.get(code)
    if (room === undefined) {
      this.error(connection, 'No room with that code')
      return
    }
    const outcome = await room.withLock(async () => {
      if (room.status !== 'WAITING') return 'That game has already started'
      if (room.players.length >= MAX_PLAYERS) return 'That room is full'
      const player = new RoomPlayer(crypto.randomUUID(), connection)
      room.addPlayer(player)
      room.touch()
      connection.roomCode = room.code
      connection.playerId = player.id
      return player
    })
    if (typeof outcome === 'string') {
      this.error(connection, outcome)
      return
    }
    this.send(connection, this.welcome(outcome))
    this.send(room, this.roomPayload(room))
  }

  /** Re-attaches a returning player to their seat using their reconnect token. */
  async rejoin(connection: ClientConnection, rawCode: string | null, token: string | null | undefined): Promise<void> {
    if (!token || token.trim() === '') {
      this.error(connection, 'Missing reconnect token')
      return
    }
    const code = normalizeCode(rawCode)
    const room = code === null ? undefined : this.rooms.get(code)
    if (room === undefined) {
      this.error(connection, 'That room no longer exists')
      return
    }
    const player = await room.withLock(async () => {
      const found = room.findByReconnectToken(token)
      if (found === null) return null
      found.reattach(connection)
      connection.roomCode = room.code
      connection.playerId = found.id
      room.touch()
      return found
    })
    if (player === null) {
      this.error(connection, 'Could not rejoin that room')
      return
    }
    this.send(connection, this.welcome(player))
    this.send(room, this.roomPayload(room))
    const state = this.statePayload(room, player)
    if (state !== null) this.send(connection, state)
    this.send(room, { type: 'playerReconnected', playerId: player.id })
  }

  async start(connection: ClientConnection): Promise<void> {
    const room = this.requireRoom(connection)
    if (room === null) return
    const result = await room.withLock(async () => {
      if (room.hostPlayerId !== connection.playerId) return 'Only the host can start the game'
      if (room.status !== 'WAITING') return null
      if (room.connectedCount() < MIN_PLAYERS) return `Need at least ${MIN_PLAYERS} players to start`
      if (!(await this.prepareGame(room))) return 'Not enough clips available to start a game'
      return 'started' as const
    })
    if (result === 'started') {
      this.send(room, this.roundPayload(room, room.currentRound))
    } else if (typeof result === 'string') {
      this.error(connection, result)
    }
  }

  async rematch(connection: ClientConnection): Promise<void> {
    const room = this.requireRoom(connection)
    if (room === null) return
    const result = await room.withLock(async () => {
      if (room.hostPlayerId !== connection.playerId) return 'Only the host can start a rematch'
      if (room.status !== 'FINISHED') return 'The game has not finished yet'
      room.resetToLobby()
      if (room.connectedCount() < MIN_PLAYERS) return `Need at least ${MIN_PLAYERS} players for a rematch`
      if (!(await this.prepareGame(room))) return 'Not enough clips available to start a game'
      return 'started' as const
    })
    if (result === 'started') {
      this.send(room, this.roomPayload(room))
      this.send(room, this.roundPayload(room, room.currentRound))
    } else if (typeof result === 'string') {
      this.error(connection, result)
    }
  }

  async guess(
    connection: ClientConnection,
    roundIndex: number | undefined,
    lat: number | undefined,
    lon: number | undefined,
  ): Promise<void> {
    const room = this.requireRoom(connection)
    if (room === null) return
    if (roundIndex === undefined || lat === undefined || lon === undefined) {
      this.error(connection, 'Malformed guess')
      return
    }
    const targetRound = roundIndex
    const player = room.findPlayer(connection.playerId)
    if (player === null) return

    const outcome = await room.withLock(async () => {
      if (room.status !== 'PLAYING' || targetRound !== room.currentRound) return { error: 'That round is not open' }
      if (player.guesses.has(targetRound)) return { error: 'You have already guessed this round' }
      const clip = room.clips[targetRound]
      const distanceKm = haversineKm(lat, lon, clip.latitude, clip.longitude)
      const score = scoreForDistance(distanceKm, this.properties.maxRoundPoints, this.properties.scoreScaleKm)
      player.guesses.set(targetRound, { lat, lon, distanceKm, score })
      player.addScore(score)
      room.touch()
      const allGuessed = this.allConnectedGuessed(room, targetRound)
      if (allGuessed) room.status = 'REVEALING'
      return { allGuessed }
    })
    if ('error' in outcome) {
      this.error(connection, outcome.error as string)
      return
    }

    this.send(connection, { type: 'guessed', roundIndex })
    if (outcome.allGuessed) {
      this.send(room, this.revealPayload(room, roundIndex))
    }
  }

  async next(connection: ClientConnection): Promise<void> {
    const room = this.requireRoom(connection)
    if (room === null) return
    const player = room.findPlayer(connection.playerId)
    if (player === null) return

    const outcome = await room.withLock(async () => {
      if (room.status !== 'REVEALING') return { kind: 'none' as const }
      player.nextAcks.add(room.currentRound)
      room.touch()
      const allReady = room
        .connectedPlayers()
        .every((p) => p.nextAcks.has(room.currentRound))
      if (!allReady) return { kind: 'none' as const }
      if (room.currentRound + 1 >= room.totalRounds) {
        room.status = 'FINISHED'
        return { kind: 'finished' as const }
      }
      room.currentRound += 1
      room.status = 'PLAYING'
      return { kind: 'next' as const }
    })

    if (outcome.kind === 'finished') {
      this.send(room, this.finishedPayload(room))
    } else if (outcome.kind === 'next') {
      this.send(room, this.roundPayload(room, room.currentRound))
    }
  }

  async disconnect(connection: ClientConnection): Promise<void> {
    const code = connection.roomCode
    if (code === null) return
    const room = this.rooms.get(code)
    if (room === undefined) return
    const marked = await room.withLock(async () => {
      const player = room.findPlayer(connection.playerId)
      // Ignore the stale socket if the player already reconnected elsewhere.
      if (player !== null && player.connection === connection) {
        player.markDisconnected()
        room.touch()
        return true
      }
      return false
    })
    if (marked) {
      this.send(room, { type: 'playerDisconnected', playerId: connection.playerId })
      this.send(room, this.roomPayload(room))
    }
  }

  /** Drops long-disconnected players and reaps idle rooms. */
  async reap(): Promise<void> {
    const now = Date.now()
    const graceMs = this.properties.multiplayer.graceSeconds * 1000
    const ttlMs = this.properties.multiplayer.roomTtlMinutes * 60_000

    for (const room of [...this.rooms.values()]) {
      const outcome = await room.withLock(async () => {
        let removeRoom = false
        let aborted = false
        for (const player of [...room.players]) {
          if (player.disconnectedAt !== null && player.disconnectedAt + graceMs < now) {
            room.removePlayer(player)
          }
        }
        if (room.players.length === 0) {
          removeRoom = true
        } else {
          if (room.findPlayer(room.hostPlayerId) === null) {
            room.hostPlayerId = room.players[0].id
          }
          const inGame = room.status === 'PLAYING' || room.status === 'REVEALING'
          if (inGame && room.connectedCount() < MIN_PLAYERS) {
            room.resetToLobby()
            aborted = true
          }
          if (room.connectedCount() === 0 && room.lastActivityAt + ttlMs < now) {
            removeRoom = true
          }
        }
        if (removeRoom) this.rooms.delete(room.code)
        return { removeRoom, aborted }
      })
      if (outcome.removeRoom) {
        this.log.debug({ code: room.code }, 'Reaped stale room')
        continue
      }
      this.send(room, this.roomPayload(room))
      if (outcome.aborted) {
        this.send(room, { type: 'gameAborted', reason: 'Not enough connected players' })
      }
    }
  }

  // ------------------------------------------------------------- broadcasting

  private roundPayload(room: Room, index: number): ServerMessage {
    const clip = room.clips[index]
    return {
      type: 'round',
      roundIndex: index,
      totalRounds: room.totalRounds,
      clip: toClipAudio(clip),
    }
  }

  private revealPayload(room: Room, roundIndex: number): ServerMessage {
    const clip = room.clips[roundIndex]
    const results = []
    for (const player of room.players) {
      const guess = player.guesses.get(roundIndex)
      if (guess === undefined) continue
      results.push({
        playerId: player.id,
        name: player.name,
        guessLat: guess.lat,
        guessLon: guess.lon,
        distanceKm: guess.distanceKm,
        score: guess.score,
        totalScore: player.totalScore,
      })
    }
    return { type: 'reveal', roundIndex, actual: toRevealLocation(clip), results }
  }

  private finishedPayload(room: Room): ServerMessage {
    const sorted = room.playersByScoreDescending()
    const scores = sorted.map((player, index) => ({
      rank: index + 1,
      playerId: player.id,
      name: player.name,
      totalScore: player.totalScore,
    }))
    const payload: ServerMessage = { type: 'finished', scores }
    if (sorted.length > 0) payload.winnerPlayerId = sorted[0].id
    return payload
  }

  private roomPayload(room: Room): ServerMessage {
    return {
      type: 'room',
      code: room.code,
      hostPlayerId: room.hostPlayerId,
      status: room.status satisfies RoomStatus,
      totalRounds: room.totalRounds,
      players: room.players.map((player) => ({
        playerId: player.id,
        name: player.name,
        totalScore: player.totalScore,
        connected: player.connected,
      })),
    }
  }

  private statePayload(room: Room, _player: RoomPlayer): ServerMessage | null {
    switch (room.status) {
      case 'PLAYING':
        return this.roundPayload(room, room.currentRound)
      case 'REVEALING':
        return this.revealPayload(room, room.currentRound)
      case 'FINISHED':
        return this.finishedPayload(room)
      default:
        return null
    }
  }

  private send(target: ClientConnection | Room, payload: ServerMessage): void {
    if ('session' in target) {
      this.sendToConnection(target as ClientConnection, payload)
      return
    }
    this.broadcast(target as Room, payload)
  }

  private broadcast(room: Room, payload: ServerMessage): void {
    for (const player of room.players) {
      this.sendToConnection(player.connection, payload)
    }
  }

  private sendToConnection(connection: ClientConnection, payload: ServerMessage): void {
    try {
      if (connection.session.readyState === connection.session.OPEN) {
        connection.session.send(JSON.stringify(payload))
      }
    } catch (error) {
      this.log.debug({ playerId: connection.playerId, err: String(error) }, 'Failed to send WebSocket message')
    }
  }

  private error(connection: ClientConnection, message: string): void {
    this.send(connection, { type: 'error', message })
  }

  private welcome(player: RoomPlayer): ServerMessage {
    return {
      type: 'welcome',
      playerId: player.id,
      name: player.name,
      reconnectToken: player.reconnectToken,
    }
  }

  private async prepareGame(room: Room): Promise<boolean> {
    const pool = await new ClipRepository(this.db).findAll()
    const rounds = this.properties.roundsPerGame
    if (pool.length < rounds) return false
    shuffle(pool)
    room.clips = pool.slice(0, rounds)
    room.totalRounds = rounds
    room.currentRound = 0
    room.status = 'PLAYING'
    room.touch()
    return true
  }

  private allConnectedGuessed(room: Room, roundIndex: number): boolean {
    const connected = room.connectedPlayers()
    return connected.length > 0 && connected.every((player) => player.guesses.has(roundIndex))
  }

  private requireRoom(connection: ClientConnection): Room | null {
    if (connection.roomCode === null) {
      this.error(connection, 'You are not in a room')
      return null
    }
    const room = this.rooms.get(connection.roomCode)
    if (room === undefined) {
      this.error(connection, 'That room no longer exists')
      return null
    }
    return room
  }

  private generateCode(): string {
    let code: string
    do {
      let builder = ''
      for (let i = 0; i < 4; i++) {
        builder += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]
      }
      code = builder
    } while (this.rooms.has(code))
    return code
  }
}

// ------------------------------------------------------------------ helpers

function applyRequestedName(connection: ClientConnection, requestedName: string | null): void {
  // A signed-in account's display name always wins over a client-supplied one.
  if (connection.userId !== null) return
  if (requestedName !== null && requestedName.trim() !== '') {
    connection.name = sanitizeName(requestedName)
  }
}

export function sanitizeName(value: string | null | undefined): string {
  if (value === undefined || value === null || value.trim() === '') return 'Player'
  const cleaned = value.trim().replace(/[\u0000-\u001f\u007f]/g, '')
  return cleaned.length > 30 ? cleaned.slice(0, 30) : cleaned
}

function normalizeCode(rawCode: string | null | undefined): string | null {
  if (rawCode === undefined || rawCode === null || rawCode.trim() === '') return null
  return rawCode.trim().toUpperCase()
}

function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1)
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}
