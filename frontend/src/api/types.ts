export interface LatLon {
  lat: number
  lon: number
}

export interface Attribution {
  author?: string | null
  license?: string | null
  sourceUrl?: string | null
}

export interface ClipAudio {
  id: string
  title: string
  description?: string | null
  audioUrl: string
  durationSeconds?: number | null
  attribution: Attribution
}

export interface RoundPrompt {
  roundIndex: number
  clip: ClipAudio
}

export type GameMode = 'CLASSIC' | 'DAILY'

export interface GameView {
  sessionId: string
  mode: GameMode
  totalRounds: number
  maxRoundPoints: number
  rounds: RoundPrompt[]
}

export interface RevealLocation {
  lat: number
  lon: number
  placeName?: string | null
  country?: string | null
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
  guessLat?: number | null
  guessLon?: number | null
  distanceKm?: number | null
  score?: number | null
  actual?: RevealLocation | null
}

export interface GameSummaryView {
  sessionId: string
  mode: GameMode
  status: string
  totalScore: number
  totalRounds: number
  maxRoundPoints: number
  finishedAt?: string | null
  rounds: RoundResult[]
}

export interface DailyLeaderboardEntry {
  rank: number
  player: string
  totalScore: number
  finishedAt?: string | null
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

export interface AuthUser {
  id: string
  email: string
  displayName: string
}

export interface AuthResponse {
  token: string
  user: AuthUser
}

export interface ProfileGame {
  sessionId: string
  mode: GameMode
  totalScore: number
  finishedAt: string
}

export interface ProfileView {
  displayName: string
  email: string
  gamesPlayed: number
  bestScore: number
  averageScore: number
  recentGames: ProfileGame[]
}
