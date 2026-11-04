import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/api/client', () => ({
  api: { login: vi.fn(), register: vi.fn(), me: vi.fn() },
  getAuthToken: vi.fn(),
  setAuthToken: vi.fn(),
}))

import { api, getAuthToken, setAuthToken } from '@/api/client'
import { useAuthStore } from './auth'

const authResponse = {
  token: 'jwt-token',
  user: { id: 'u1', email: 'ada@example.com', displayName: 'Ada' },
}

describe('auth store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('logs in, stores the token and sets the user', async () => {
    vi.mocked(api.login).mockResolvedValue(authResponse)
    const store = useAuthStore()

    const ok = await store.login('ada@example.com', 'supersecret')

    expect(ok).toBe(true)
    expect(setAuthToken).toHaveBeenCalledWith('jwt-token')
    expect(store.user?.displayName).toBe('Ada')
    expect(store.isAuthenticated).toBe(true)
  })

  it('reports login failure', async () => {
    vi.mocked(api.login).mockRejectedValue(new Error('Invalid email or password'))
    const store = useAuthStore()

    const ok = await store.login('ada@example.com', 'wrong')

    expect(ok).toBe(false)
    expect(store.error).toBe('Invalid email or password')
    expect(store.isAuthenticated).toBe(false)
  })

  it('clears the user on logout', async () => {
    vi.mocked(api.login).mockResolvedValue(authResponse)
    const store = useAuthStore()
    await store.login('ada@example.com', 'supersecret')

    store.logout()

    expect(setAuthToken).toHaveBeenCalledWith(null)
    expect(store.user).toBeNull()
  })

  it('marks itself ready without calling the API when there is no token', async () => {
    vi.mocked(getAuthToken).mockReturnValue(null)
    const store = useAuthStore()

    await store.restore()

    expect(store.ready).toBe(true)
    expect(api.me).not.toHaveBeenCalled()
  })

  it('discards a rejected token on restore', async () => {
    vi.mocked(getAuthToken).mockReturnValue('stale-token')
    vi.mocked(api.me).mockRejectedValue(new Error('Unauthorized'))
    const store = useAuthStore()

    await store.restore()

    expect(setAuthToken).toHaveBeenCalledWith(null)
    expect(store.user).toBeNull()
    expect(store.ready).toBe(true)
  })
})
