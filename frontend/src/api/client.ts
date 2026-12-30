import { logger } from '@/lib/logger'

import type {
  AllTimeLeaderboardView,
  AuthResponse,
  AuthUser,
  DailyLeaderboardView,
  GameSummaryView,
  GameView,
  GuessResultView,
  ProfileView,
} from './types'

const DEVICE_ID_KEY = 'soundloc.deviceId'
const TOKEN_KEY = 'soundloc.token'

const storage = (): Storage | null => (typeof localStorage === 'undefined' ? null : localStorage)

let authToken: string | null = storage()?.getItem(TOKEN_KEY) ?? null

export function getDeviceId(): string {
  const store = storage()
  let id = store?.getItem(DEVICE_ID_KEY) ?? null
  if (!id) {
    id = crypto.randomUUID()
    store?.setItem(DEVICE_ID_KEY, id)
  }
  return id
}

export function getAuthToken(): string | null {
  return authToken
}

export function setAuthToken(token: string | null): void {
  authToken = token
  if (token) {
    storage()?.setItem(TOKEN_KEY, token)
  } else {
    storage()?.removeItem(TOKEN_KEY)
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Device-Id': getDeviceId(),
  }
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`
  }

  const response = await fetch(path, { ...init, headers })

  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const body = (await response.json()) as { message?: string; error?: string }
      message = body.message ?? body.error ?? message
    } catch {
      // response had no JSON body
    }
    logger.warn({ path, status: response.status }, 'api request failed')
    throw new Error(message)
  }

  if (response.status === 204) {
    return undefined as T
  }
  return (await response.json()) as T
}

export const api = {
  createGame(): Promise<GameView> {
    return request<GameView>('/api/games', { method: 'POST' })
  },

  createDaily(): Promise<GameView> {
    return request<GameView>('/api/daily', { method: 'POST' })
  },

  submitGuess(sessionId: string, roundIndex: number, lat: number, lon: number): Promise<GuessResultView> {
    return request<GuessResultView>(`/api/games/${sessionId}/rounds/${roundIndex}/guess`, {
      method: 'POST',
      body: JSON.stringify({ lat, lon }),
    })
  },

  getGame(sessionId: string): Promise<GameSummaryView> {
    return request<GameSummaryView>(`/api/games/${sessionId}`)
  },

  getDailyLeaderboard(): Promise<DailyLeaderboardView> {
    return request<DailyLeaderboardView>('/api/daily/leaderboard')
  },

  getAllTimeLeaderboard(): Promise<AllTimeLeaderboardView> {
    return request<AllTimeLeaderboardView>('/api/leaderboard')
  },

  register(payload: { email: string; displayName: string; password: string }): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  login(payload: { email: string; password: string }): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  me(): Promise<AuthUser> {
    return request<AuthUser>('/api/auth/me')
  },

  getProfile(): Promise<ProfileView> {
    return request<ProfileView>('/api/me')
  },
}
