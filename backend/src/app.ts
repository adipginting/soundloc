import { existsSync } from 'node:fs'
import { createReadStream, mkdirSync, statSync } from 'node:fs'
import path from 'node:path'

import cors from '@fastify/cors'
import websocket from '@fastify/websocket'
import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from 'fastify'

import { requireUser, userFromAuthorization, type AuthContext } from './auth/authenticate.js'
import { AuthService } from './auth/authService.js'
import { JwtService } from './auth/jwt.js'
import { notFound, registerErrorHandlers, ValidationError } from './common/errors.js'
import { createPool, type Db } from './config/db.js'
import type { Properties } from './config/properties.js'
import type { FastifyBaseLogger as Logger } from 'fastify'
import { GameService } from './game/gameService.js'
import type { AppConfig } from './game/views.js'
import { GameSocketHandler, registerWebSocketRoute } from './multiplayer/socketHandler.js'
import { RoomService } from './multiplayer/roomService.js'
import { registerTelemetryRoutes } from './telemetry.js'
import { ProfileService } from './user/profileService.js'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const DEFAULT_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const DEFAULT_ATTRIBUTION = '&copy; OpenStreetMap contributors'

export interface AppOptions {
  properties: Properties
  db?: Db
}

/** Throws a ValidationError listing the first failing constraint per field. */
function checkField(field: string, checks: Array<[boolean, string]>): void {
  for (const [invalid, message] of checks) {
    if (invalid) throw new ValidationError([{ field, message }])
  }
}

function asRecord(body: unknown): Record<string, unknown> {
  return body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : {}
}

function stringField(body: Record<string, unknown>, field: string): string {
  const value = body[field]
  return typeof value === 'string' ? value : ''
}

function header(request: FastifyRequest, name: string): string | undefined {
  const value = request.headers[name.toLowerCase()]
  return Array.isArray(value) ? value[0] : value
}

/** Builds the Fastify application with every API route wired up. */
export async function buildApp(options: AppOptions): Promise<FastifyInstance> {
  const props = options.properties
  mkdirSync(path.resolve(props.mediaDir), { recursive: true })

  const db = options.db ?? createPool(props)
  const jwt = new JwtService(props)
  const auth: AuthContext = { jwt, db }

  const app = Fastify({
    logger: {
      level: props.logLevel,
      ...(props.logJson
        ? {}
        : {
            transport: {
              target: 'pino-pretty',
              options: { colorize: false, translateTime: 'SYS:standard' },
            },
          }),
    },
    bodyLimit: 1_000_000,
  })

  // The old API allowed POSTs with a JSON content type and no body (e.g. /api/games).
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_request, body, done) => {
    const text = typeof body === 'string' ? body : body.toString('utf8')
    if (text.trim() === '') {
      done(null, undefined)
      return
    }
    try {
      done(null, JSON.parse(text))
    } catch (error) {
      const parseError = error as Error & { statusCode?: number }
      parseError.statusCode = 400
      done(parseError, undefined)
    }
  })

  await app.register(cors, {
    origin: props.corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    credentials: true,
  })
  await app.register(websocket)

  registerErrorHandlers(app)
  registerTelemetryRoutes(app, app.log as Logger)

  const gameService = new GameService(db, props)
  const authService = new AuthService(db, jwt)
  const profileService = new ProfileService(db)

  // ---------------------------------------------------------------- config

  app.get('/api/config', async (): Promise<AppConfig> => {
    const map = props.map
    const localTiles = map.tilesDir.trim() !== '' && existsSync(map.tilesDir)
    return {
      tileUrl: map.tileUrl.trim() === '' ? DEFAULT_TILE_URL : map.tileUrl,
      tileAttribution: map.attribution.trim() === '' ? DEFAULT_ATTRIBUTION : map.attribution,
      tileMaxZoom: map.maxZoom,
      localTiles,
      roundsPerGame: props.roundsPerGame,
      maxRoundPoints: props.maxRoundPoints,
    }
  })

  // ----------------------------------------------------------------- games

  app.post('/api/games', async (request) => {
    const user = await userFromAuthorization(header(request, 'authorization'), auth)
    return gameService.createGame(header(request, 'x-device-id') ?? null, user?.id ?? null)
  })

  app.post('/api/games/:sessionId/rounds/:roundIndex/guess', async (request) => {
    const params = request.params as { sessionId: string; roundIndex: string }
    if (!UUID_PATTERN.test(params.sessionId)) throw notFound('Unknown game session')
    if (!/^-?\d+$/.test(params.roundIndex)) {
      throw new ValidationError([{ field: 'roundIndex', message: 'must be a number' }])
    }
    const roundIndex = Number.parseInt(params.roundIndex, 10)
    const body = asRecord(request.body)
    const lat = body.lat
    const lon = body.lon
    checkField('lat', [
      [typeof lat !== 'number' || !Number.isFinite(lat), 'must not be null'],
      [typeof lat === 'number' && lat < -90, 'must be >= -90'],
      [typeof lat === 'number' && lat > 90, 'must be <= 90'],
    ])
    checkField('lon', [
      [typeof lon !== 'number' || !Number.isFinite(lon), 'must not be null'],
      [typeof lon === 'number' && lon < -180, 'must be >= -180'],
      [typeof lon === 'number' && lon > 180, 'must be <= 180'],
    ])
    return gameService.submitGuess(params.sessionId, roundIndex, lat as number, lon as number)
  })

  app.get('/api/games/:sessionId', async (request) => {
    const params = request.params as { sessionId: string }
    if (!UUID_PATTERN.test(params.sessionId)) throw notFound('Unknown game session')
    return gameService.getSummary(params.sessionId)
  })

  // ----------------------------------------------------------------- daily

  app.post('/api/daily', async (request) => {
    const user = await userFromAuthorization(header(request, 'authorization'), auth)
    return gameService.getOrCreateDaily(header(request, 'x-device-id') ?? null, user?.id ?? null)
  })

  app.get('/api/daily/leaderboard', async () => gameService.dailyLeaderboard())
  app.get('/api/leaderboard', async () => gameService.allTimeLeaderboard())

  // ------------------------------------------------------------------ auth

  app.post('/api/auth/register', async (request) => {
    const body = asRecord(request.body)
    const email = stringField(body, 'email')
    const displayName = stringField(body, 'displayName')
    const password = stringField(body, 'password')
    checkField('email', [
      [email.trim() === '', 'must not be blank'],
      [!EMAIL_PATTERN.test(email), 'must be a well-formed email address'],
      [email.length > 320, 'size must be between 0 and 320'],
    ])
    checkField('displayName', [
      [displayName.trim() === '', 'must not be blank'],
      [displayName.length < 2 || displayName.length > 100, 'size must be between 2 and 100'],
    ])
    checkField('password', [
      [password.trim() === '', 'must not be blank'],
      [password.length < 8 || password.length > 100, 'size must be between 8 and 100'],
    ])
    return authService.register({ email, displayName, password })
  })

  app.post('/api/auth/login', async (request) => {
    const body = asRecord(request.body)
    const email = stringField(body, 'email')
    const password = stringField(body, 'password')
    checkField('email', [[email.trim() === '', 'must not be blank']])
    checkField('password', [[password.trim() === '', 'must not be blank']])
    return authService.login({ email, password })
  })

  app.get('/api/auth/me', async (request) => {
    const user = await requireUser(header(request, 'authorization'), auth)
    return { id: user.id, email: user.email, displayName: user.displayName }
  })

  app.get('/api/me', async (request) => {
    const user = await requireUser(header(request, 'authorization'), auth)
    return profileService.profile(auth, user.id)
  })

  // ---------------------------------------------------- media & map tiles

  app.get('/media/*', (request, reply) => sendFile(request, reply, path.resolve(props.mediaDir), 3600))
  if (props.map.tilesDir.trim() !== '') {
    app.get('/tiles/*', (request, reply) => sendFile(request, reply, path.resolve(props.map.tilesDir), 86400))
  }

  // ------------------------------------------------------------ websocket

  const roomService = new RoomService(db, props, app.log)
  const socketHandler = new GameSocketHandler(roomService, auth, app.log)
  registerWebSocketRoute(app, socketHandler, props.corsOrigins)

  const reaper = setInterval(() => {
    roomService.reap().catch((error) => app.log.error({ err: String(error) }, 'multiplayer reaper failed'))
  }, props.multiplayer.reapIntervalMs)
  reaper.unref()
  app.addHook('onClose', async () => {
    clearInterval(reaper)
    await db.end()
  })

  return app
}

/** Minimal file responder with HTTP Range support for audio and tiles. */
async function sendFile(
  request: FastifyRequest,
  reply: FastifyReply,
  baseDir: string,
  cacheSeconds: number,
): Promise<FastifyReply> {
  const wildcard = (request.params as { '*': string })['*'] ?? ''
  const target = path.resolve(baseDir, wildcard)
  const base = path.resolve(baseDir)
  if (target !== base && !target.startsWith(base + path.sep)) {
    return reply.code(403).send({ error: 'forbidden', message: 'Invalid path' })
  }
  if (!existsSync(target)) {
    return reply.code(404).send({ error: 'not_found', message: 'Not found' })
  }
  const stat = statSync(target)
  if (stat.isDirectory()) {
    return reply.code(404).send({ error: 'not_found', message: 'Not found' })
  }
  reply.header('Accept-Ranges', 'bytes')
  reply.header('Cache-Control', `max-age=${cacheSeconds}`)
  reply.header('Content-Type', contentType(target))

  const range = request.headers.range
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range)
    if (match) {
      const start = match[1] === '' ? Math.max(0, stat.size - Number(match[2])) : Number(match[1])
      const end =
        match[1] === '' || match[2] === '' ? stat.size - 1 : Math.min(Number(match[2]), stat.size - 1)
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stat.size) {
        reply.header('Content-Range', `bytes */${stat.size}`)
        return reply.code(416).send()
      }
      reply.header('Content-Range', `bytes ${start}-${end}/${stat.size}`)
      reply.header('Content-Length', end - start + 1)
      return reply.code(206).send(createReadStream(target, { start, end }))
    }
  }
  reply.header('Content-Length', stat.size)
  return reply.send(createReadStream(target))
}

function contentType(file: string): string {
  switch (path.extname(file).toLowerCase()) {
    case '.wav':
      return 'audio/wav'
    case '.mp3':
      return 'audio/mpeg'
    case '.ogg':
      return 'audio/ogg'
    case '.opus':
      return 'audio/opus'
    case '.webm':
      return 'audio/webm'
    case '.m4a':
      return 'audio/mp4'
    case '.png':
      return 'image/png'
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg'
    case '.webp':
      return 'image/webp'
    case '.json':
      return 'application/json'
    default:
      return 'application/octet-stream'
  }
}
