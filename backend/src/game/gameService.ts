import { conflict, notFound } from '../common/errors.js'
import { type Db, inTransaction } from '../config/db.js'
import type { Properties } from '../config/properties.js'
import type { Clip } from '../clip/clip.js'
import { ClipRepository } from '../clip/clipRepository.js'
import { haversineKm } from '../geo/geo.js'
import { UserRepository, type User } from '../user/userRepository.js'
import { type GameSession, GameSessionRepository } from './gameSessionRepository.js'
import { type Round, RoundRepository } from './roundRepository.js'
import { score as scoreForDistance } from './scoring.js'
import {
  type AllTimeLeaderboardEntry,
  type AllTimeLeaderboardView,
  type DailyLeaderboardEntry,
  type DailyLeaderboardView,
  type GameSummaryView,
  type GameView,
  type GuessResultView,
  type RoundPrompt,
  type RoundResult,
  toAttribution,
  toClipAudio,
  toRevealLocation,
} from './views.js'

const LEADERBOARD_LIMIT = 50
const RECENT_LIMIT = 20

export class GameService {
  constructor(
    private readonly db: Db,
    private readonly properties: Properties,
  ) {}

  // ---------------------------------------------------------------- classic

  async createGame(deviceId: string | null, userId: string | null): Promise<GameView> {
    return inTransaction(this.db, async (tx) => {
      const clips = await this.selectRandomClips(new ClipRepository(tx), this.properties.roundsPerGame)
      const sessions = new GameSessionRepository(tx)
      const session = await sessions.insert({
        mode: 'CLASSIC',
        deviceId,
        userId,
        dailyDate: null,
        status: 'IN_PROGRESS',
      })
      const rounds = await this.createRounds(new RoundRepository(tx), session, clips)
      return this.toView(session, rounds)
    })
  }

  // ------------------------------------------------------------------ daily

  /**
   * Today's shared challenge. The clip selection is seeded by the UTC date, so
   * every player gets the same recordings; each account (or device) may play it once.
   */
  async getOrCreateDaily(deviceId: string | null, userId: string | null): Promise<GameView> {
    return inTransaction(this.db, async (tx) => {
      const date = currentUtcDate()
      const sessions = new GameSessionRepository(tx)
      const roundsRepo = new RoundRepository(tx)

      let existing: GameSession | null = null
      if (userId !== null) {
        existing = await sessions.findByModeAndDailyDateAndUserId('DAILY', date, userId)
      }
      if (existing === null && deviceId !== null && deviceId.trim() !== '') {
        existing = await sessions.findByModeAndDailyDateAndDeviceId('DAILY', date, deviceId)
      }
      if (existing !== null) {
        return this.toView(existing, await roundsRepo.findBySessionIdOrderByRoundIndex(existing.id))
      }

      const clips = await this.selectDailyClips(new ClipRepository(tx), date, this.properties.roundsPerGame)
      const session = await sessions.insert({
        mode: 'DAILY',
        deviceId,
        userId,
        dailyDate: date,
        status: 'IN_PROGRESS',
      })
      const rounds = await this.createRounds(roundsRepo, session, clips)
      return this.toView(session, rounds)
    })
  }

  async dailyLeaderboard(): Promise<DailyLeaderboardView> {
    const date = currentUtcDate()
    const sessions = new GameSessionRepository(this.db)
    const top = await sessions.findTopDaily('DAILY', date, 'FINISHED', LEADERBOARD_LIMIT)
    const users = await loadUsers(new UserRepository(this.db), top.map((session) => session.userId))

    const entries: DailyLeaderboardEntry[] = []
    let rank = 1
    for (const session of top) {
      const user = session.userId === null ? undefined : users.get(session.userId)
      const player = user !== undefined ? user.displayName : playerLabel(session.deviceId)
      entries.push({
        rank: rank++,
        player,
        totalScore: session.totalScore,
        finishedAt: session.finishedAt ? session.finishedAt.toISOString() : null,
      })
    }
    return { date, entries }
  }

  async allTimeLeaderboard(): Promise<AllTimeLeaderboardView> {
    const sessions = new GameSessionRepository(this.db)
    const best = await sessions.findBestScores(LEADERBOARD_LIMIT)
    const users = await loadUsers(
      new UserRepository(this.db),
      best.map((entry) => entry.userId),
    )

    const entries: AllTimeLeaderboardEntry[] = []
    let rank = 1
    for (const entry of best) {
      const user = users.get(entry.userId)
      if (user === undefined) continue
      entries.push({ rank: rank++, player: user.displayName, bestScore: entry.bestScore ?? 0 })
    }
    return { entries }
  }

  // ------------------------------------------------------------------ shared

  async submitGuess(sessionId: string, roundIndex: number, lat: number, lon: number): Promise<GuessResultView> {
    return inTransaction(this.db, async (tx) => {
      const sessions = new GameSessionRepository(tx)
      const roundsRepo = new RoundRepository(tx)

      const session = await sessions.findById(sessionId)
      if (session === null) throw notFound('Unknown game session')
      const round = await roundsRepo.findBySessionIdAndRoundIndex(sessionId, roundIndex)
      if (round === null) throw notFound('Unknown round')
      if (round.answeredAt !== null) throw conflict('This round has already been answered')

      const clip = round.clip
      const distanceKm = haversineKm(lat, lon, clip.latitude, clip.longitude)
      const score = scoreForDistance(
        distanceKm,
        this.properties.maxRoundPoints,
        this.properties.scoreScaleKm,
      )

      await roundsRepo.saveGuess(round.id, {
        guessLat: lat,
        guessLon: lon,
        distanceKm,
        score,
        answeredAt: new Date(),
      })

      const allRounds = await roundsRepo.findBySessionIdOrderByRoundIndex(sessionId)
      const totalScore = allRounds.reduce((sum, item) => sum + (item.score ?? 0), 0)
      const finished = allRounds.every((item) => item.answeredAt !== null)

      session.totalScore = totalScore
      if (finished && session.status !== 'FINISHED') {
        session.status = 'FINISHED'
        session.finishedAt = new Date()
      }
      await sessions.update(session)

      return {
        roundIndex,
        distanceKm,
        score,
        totalScore,
        finished,
        actual: toRevealLocation(clip),
        attribution: toAttribution(clip),
      }
    })
  }

  async getSummary(sessionId: string): Promise<GameSummaryView> {
    const sessions = new GameSessionRepository(this.db)
    const session = await sessions.findById(sessionId)
    if (session === null) throw notFound('Unknown game session')
    const rounds = await new RoundRepository(this.db).findBySessionIdOrderByRoundIndex(sessionId)
    const results: RoundResult[] = rounds.map((round) => {
      const answered = round.answeredAt !== null
      const clip = round.clip
      return {
        roundIndex: round.roundIndex,
        clipTitle: clip.title,
        answered,
        guessLat: round.guessLat,
        guessLon: round.guessLon,
        distanceKm: round.distanceKm,
        score: round.score,
        actual: answered ? toRevealLocation(clip) : null,
      }
    })
    return {
      sessionId: session.id,
      mode: session.mode,
      status: session.status,
      totalScore: session.totalScore,
      totalRounds: rounds.length,
      maxRoundPoints: this.properties.maxRoundPoints,
      finishedAt: session.finishedAt ? session.finishedAt.toISOString() : null,
      rounds: results,
    }
  }

  // --------------------------------------------------------------- internals

  private async selectRandomClips(clips: ClipRepository, count: number): Promise<Clip[]> {
    const pool = await clips.findAll()
    requireEnough(pool, count)
    shuffle(pool)
    return pool.slice(0, count)
  }

  private async selectDailyClips(clips: ClipRepository, date: string, count: number): Promise<Clip[]> {
    const pool = await clips.findAll() // ordered by id, matching the old query
    requireEnough(pool, count)
    const epochDay = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000)
    shuffle(pool, mulberry32(epochDay))
    return pool.slice(0, count)
  }

  private async createRounds(repo: RoundRepository, session: GameSession, clips: Clip[]): Promise<Round[]> {
    const rounds: Round[] = []
    for (let i = 0; i < clips.length; i++) {
      rounds.push(await repo.insert(session.id, clips[i].id, i))
    }
    return rounds
  }

  toView(session: GameSession, rounds: Round[]): GameView {
    const prompts: RoundPrompt[] = rounds.map((round) => ({
      roundIndex: round.roundIndex,
      clip: toClipAudio(round.clip),
    }))
    return {
      sessionId: session.id,
      mode: session.mode,
      totalRounds: rounds.length,
      maxRoundPoints: this.properties.maxRoundPoints,
      rounds: prompts,
    }
  }
}

// ------------------------------------------------------------------ helpers

/** Deterministic PRNG so daily clip selection is stable across processes. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Fisher–Yates shuffle. */
function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}

function requireEnough(pool: Clip[], count: number): void {
  if (pool.length < count) {
    throw conflict(`Not enough clips to start a game: need ${count} but only ${pool.length} available`)
  }
}

function currentUtcDate(): string {
  return new Date().toISOString().slice(0, 10)
}

function playerLabel(deviceId: string | null): string {
  if (deviceId === null || deviceId.trim() === '') return 'Anonymous'
  const hash = Math.abs(javaStringHash(deviceId))
  return `Listener ${(hash % 0xffff).toString(16).toUpperCase().padStart(4, '0')}`
}

/** Java's String.hashCode(), kept so anonymous labels match the old backend. */
function javaStringHash(value: string): number {
  let hash = 0
  for (let i = 0; i < value.length; i++) {
    hash = (Math.imul(31, hash) + value.charCodeAt(i)) | 0
  }
  return hash
}

async function loadUsers(users: UserRepository, ids: Array<string | null>): Promise<Map<string, User>> {
  const nonNull = [...new Set(ids.filter((id): id is string => id !== null))]
  if (nonNull.length === 0) return new Map()
  const found = await users.findByIds(nonNull)
  return new Map(found.map((user) => [user.id, user]))
}
