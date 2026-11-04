import { defineStore } from 'pinia'

import { api, getAuthToken, setAuthToken } from '@/api/client'
import type { AuthUser } from '@/api/types'

interface AuthState {
  user: AuthUser | null
  ready: boolean
  loading: boolean
  error: string
}

export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    user: null,
    ready: false,
    loading: false,
    error: '',
  }),

  getters: {
    isAuthenticated: (state): boolean => state.user !== null,
  },

  actions: {
    async restore() {
      if (this.ready) return
      if (!getAuthToken()) {
        this.ready = true
        return
      }
      try {
        this.user = await api.me()
      } catch {
        setAuthToken(null)
        this.user = null
      } finally {
        this.ready = true
      }
    },

    async login(email: string, password: string): Promise<boolean> {
      this.loading = true
      this.error = ''
      try {
        const response = await api.login({ email, password })
        setAuthToken(response.token)
        this.user = response.user
        return true
      } catch (error) {
        this.error = (error as Error).message
        return false
      } finally {
        this.loading = false
      }
    },

    async register(email: string, displayName: string, password: string): Promise<boolean> {
      this.loading = true
      this.error = ''
      try {
        const response = await api.register({ email, displayName, password })
        setAuthToken(response.token)
        this.user = response.user
        return true
      } catch (error) {
        this.error = (error as Error).message
        return false
      } finally {
        this.loading = false
      }
    },

    logout() {
      setAuthToken(null)
      this.user = null
    },
  },
})
