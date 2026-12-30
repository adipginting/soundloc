import type { FastifyInstance } from 'fastify'
import type { IncomingMessage } from 'node:http'
import type { FastifyBaseLogger } from 'fastify'
import type { WebSocket } from 'ws'

import { userFromAuthorization, type AuthContext } from '../auth/authenticate.js'
import { RoomService, sanitizeName } from './roomService.js'
import type { ClientConnection, ClientMessage } from './types.js'

export class GameSocketHandler {
  private readonly connections = new Map<WebSocket, ClientConnection>()

  constructor(
    private readonly roomService: RoomService,
    private readonly auth: AuthContext,
    private readonly log: FastifyBaseLogger,
  ) {}

  /** Returns false when the origin is not allowed (handshake rejected). */
  checkOrigin(request: IncomingMessage, allowedOrigins: string[]): boolean {
    const origin = request.headers.origin
    if (!origin) return true
    return allowedOrigins.includes(origin)
  }

  async onConnection(socket: WebSocket, request: IncomingMessage): Promise<void> {
    const url = new URL(request.url ?? '/ws/game', 'http://localhost')
    const name = sanitizeName(url.searchParams.get('name'))
    const deviceId = url.searchParams.get('deviceId') ?? ''
    const token = url.searchParams.get('token')

    let userId: string | null = null
    let resolvedName = name
    if (token && token.trim() !== '') {
      const user = await userFromAuthorization(`Bearer ${token}`, this.auth)
      if (user !== null) {
        userId = user.id
        resolvedName = user.displayName
      }
    }

    const connection: ClientConnection = {
      session: socket,
      userId,
      deviceId,
      name: resolvedName,
      roomCode: null,
      playerId: null,
    }
    this.connections.set(socket, connection)

    socket.on('message', (data) => {
      void this.handleMessage(connection, data.toString())
    })
    socket.on('close', () => {
      this.connections.delete(socket)
      void this.roomService.disconnect(connection)
    })
  }

  private async handleMessage(connection: ClientConnection, payload: string): Promise<void> {
    let message: ClientMessage
    try {
      message = JSON.parse(payload) as ClientMessage
    } catch {
      return
    }
    if (message === null || typeof message !== 'object' || typeof message.type !== 'string') {
      return
    }
    try {
      switch (message.type) {
        case 'create':
          await this.roomService.create(connection, message.name ?? null)
          break
        case 'join':
          await this.roomService.join(connection, message.code ?? null)
          break
        case 'rejoin':
          await this.roomService.rejoin(connection, message.code ?? null, message.token ?? null)
          break
        case 'start':
          await this.roomService.start(connection)
          break
        case 'rematch':
          await this.roomService.rematch(connection)
          break
        case 'guess':
          await this.roomService.guess(connection, message.roundIndex, message.lat, message.lon)
          break
        case 'next':
          await this.roomService.next(connection)
          break
        case 'leave':
          await this.roomService.disconnect(connection)
          connection.roomCode = null
          connection.playerId = null
          break
        default:
          this.log.debug({ type: message.type }, 'Ignoring unknown WebSocket message type')
      }
    } catch (error) {
      this.log.error({ err: String(error), type: message.type }, 'WebSocket message failed')
    }
  }
}

export function registerWebSocketRoute(
  app: FastifyInstance,
  handler: GameSocketHandler,
  allowedOrigins: string[],
): void {
  app.get('/ws/game', { websocket: true }, (socket, request) => {
    if (!handler.checkOrigin(request.raw, allowedOrigins)) {
      socket.close(1008, 'Origin not allowed')
      return
    }
    void handler.onConnection(socket as unknown as WebSocket, request.raw)
  })
}
