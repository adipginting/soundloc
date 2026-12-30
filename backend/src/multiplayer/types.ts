import type { IncomingMessage } from 'node:http'
import type { WebSocket } from 'ws'

/** Internal view of one connected WebSocket client. */
export interface ClientConnection {
  session: WebSocket
  userId: string | null
  deviceId: string
  name: string
  roomCode: string | null
  playerId: string | null
}

export interface HandshakeAttributes {
  request: IncomingMessage
  userId: string | null
  deviceId: string
  name: string
}

export interface ClientMessage {
  type?: string
  code?: string
  name?: string
  token?: string
  roundIndex?: number
  lat?: number
  lon?: number
}

export type RoomStatus = 'WAITING' | 'PLAYING' | 'REVEALING' | 'FINISHED'

/** Outbound message envelopes. Extra fields depend on `type`. */
export type ServerMessage = { type: string } & Record<string, unknown>
