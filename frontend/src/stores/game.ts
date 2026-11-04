import { defineStore } from 'pinia'

import { api } from '@/api/client'
import type { GameSummaryView, GameView, GuessResultView, LatLon, RoundPrompt } from '@/api/types'

interface GameState {
  session: GameView | null
  currentRound: number
  lastResult: GuessResultView | null
  lastGuess: LatLon | null
  summary: GameSummaryView | null
  runningScore: number
  loading: boolean
  error: string
}

export const useGameStore = defineStore('game', {
  state: (): GameState => ({
    session: null,
    currentRound: 0,
    lastResult: null,
    lastGuess: null,
    summary: null,
    runningScore: 0,
    loading: false,
    error: '',
  }),

  getters: {
    currentPrompt(state): RoundPrompt | null {
      if (!state.session) return null
      return state.session.rounds.find((round) => round.roundIndex === state.currentRound) ?? null
    },
    totalRounds(state): number {
      return state.session?.totalRounds ?? 0
    },
    hasGame(state): boolean {
      return state.session !== null
    },
    isDaily(state): boolean {
      return state.session?.mode === 'DAILY'
    },
  },

  actions: {
    async startGame() {
      this.loading = true
      this.error = ''
      try {
        this.session = await api.createGame()
        this.currentRound = 0
        this.lastResult = null
        this.lastGuess = null
        this.summary = null
        this.runningScore = 0
      } catch (error) {
        this.error = (error as Error).message
      } finally {
        this.loading = false
      }
    },

    async startDaily() {
      this.loading = true
      this.error = ''
      try {
        this.session = await api.createDaily()
        this.currentRound = 0
        this.lastResult = null
        this.lastGuess = null
        this.summary = null
        this.runningScore = 0
      } catch (error) {
        this.error = (error as Error).message
      } finally {
        this.loading = false
      }
    },

    async submitGuess(lat: number, lon: number) {
      if (!this.session) return
      this.loading = true
      this.error = ''
      try {
        const result = await api.submitGuess(this.session.sessionId, this.currentRound, lat, lon)
        this.lastResult = result
        this.lastGuess = { lat, lon }
        this.runningScore = result.totalScore
      } catch (error) {
        this.error = (error as Error).message
      } finally {
        this.loading = false
      }
    },

    advanceRound() {
      this.lastResult = null
      this.lastGuess = null
      this.currentRound += 1
    },

    async loadSummary() {
      if (!this.session) return
      this.loading = true
      this.error = ''
      try {
        this.summary = await api.getGame(this.session.sessionId)
        this.runningScore = this.summary.totalScore
      } catch (error) {
        this.error = (error as Error).message
      } finally {
        this.loading = false
      }
    },
  },
})
