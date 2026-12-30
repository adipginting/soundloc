import type { Clip } from '../clip/clip.js'
import type { GameMode, GameStatus } from './gameSessionRepository.js'

// ------------------------------------------------------------- clip views

export interface Attribution {
  author: string | null
  license: string | null
  sourceUrl: string | null
}

/** Everything a player is allowed to know about a clip before guessing. */
export interface ClipAudio {
  id: string
  title: string
  description: string | null
  audioUrl: string
  durationSeconds: number | null
  attribution: Attribution
}

export interface RevealLocation {
  lat: number
  lon: number
  placeName: string | null
  country: string | null
}

export function toAttribution(clip: Clip): Attribution {
  return { author: clip.author, license: clip.license, sourceUrl: clip.sourceUrl }
}

export function toClipAudio(clip: Clip): ClipAudio {
  return {
    id: clip.id,
    title: clip.title,
    description: clip.description,
    audioUrl: `/media/${clip.audioFile}`,
    durationSeconds: clip.durationSeconds,
    attribution: toAttribution(clip),
  }
}

export function toRevealLocation(clip: Clip): RevealLocation {
  return {
    lat: clip.latitude,
    lon: clip.longitude,
    placeName: clip.placeName,
    country: clip.country,
  }
}

// ------------------------------------------------------------- game views

export interface RoundPrompt {
  roundIndex: number
  clip: ClipAudio
}

export interface GameView {
  sessionId: string
  mode: GameMode
  totalRounds: number
  maxRoundPoints: number
  rounds: RoundPrompt[]
}

export interface GuessResultView {
  roundIndex: number
  distanceKm: number
  score: number
  totalScore: number
  finished: boolean
  actual: RevealLocation
  attribution: Attribution
}

export interface RoundResult {
  roundIndex: number
  clipTitle: string
  answered: boolean
  guessLat: number | null
  guessLon: number | null
  distanceKm: number | null
  score: number | null
  actual: RevealLocation | null
}

export interface GameSummaryView {
  sessionId: string
  mode: GameMode
  status: GameStatus
  totalScore: number
  totalRounds: number
  maxRoundPoints: number
  finishedAt: string | null
  rounds: RoundResult[]
}

export interface DailyLeaderboardEntry {
  rank: number
  player: string
  totalScore: number
  finishedAt: string | null
}

export interface DailyLeaderboardView {
  date: string
  entries: DailyLeaderboardEntry[]
}

export interface AllTimeLeaderboardEntry {
  rank: number
  player: string
  bestScore: number
}

export interface AllTimeLeaderboardView {
  entries: AllTimeLeaderboardEntry[]
}

// ------------------------------------------------------------- auth views

export interface UserView {
  id: string
  email: string
  displayName: string
}

export interface AuthResponse {
  token: string
  user: UserView
}

export interface ProfileGame {
  sessionId: string
  mode: GameMode
  totalScore: number
  finishedAt: string | null
}

export interface ProfileView {
  displayName: string
  email: string
  gamesPlayed: number
  bestScore: number
  averageScore: number
  recentGames: ProfileGame[]
}

export interface AppConfig {
  tileUrl: string
  tileAttribution: string
  tileMaxZoom: number
  localTiles: boolean
  roundsPerGame: number
  maxRoundPoints: number
}
