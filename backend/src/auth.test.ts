import { beforeEach, describe, expect, it } from 'vitest'

import { bearer, clean, integrationTest, jsonHeaders } from './test/it.js'

const ctx = integrationTest()
const api = (path: string, init?: RequestInit) => fetch(`${ctx.baseUrl}${path}`, init)

function registerBody(email: string, displayName: string, password: string) {
  return JSON.stringify({ email, displayName, password })
}

describe('accounts and auth', () => {
  beforeEach(async () => {
    await clean(ctx.db)
  })

  it('registers, logs in and reads the current user', async () => {
    const registered = await api('/api/auth/register', {
      method: 'POST',
      headers: jsonHeaders(),
      body: registerBody('Ada@Example.com', 'Ada', 'supersecret'),
    })
    expect(registered.status).toBe(200)
    const registration = await registered.json()
    expect(registration.user.email).toBe('ada@example.com')
    const token = registration.token as string

    const me = await api('/api/auth/me', { headers: bearer(token) })
    expect(me.status).toBe(200)
    expect((await me.json()).displayName).toBe('Ada')

    const loggedIn = await api('/api/auth/login', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ email: 'ADA@example.com', password: 'supersecret' }),
    })
    expect(loggedIn.status).toBe(200)
  })

  it('rejects duplicate registration', async () => {
    await api('/api/auth/register', {
      method: 'POST',
      headers: jsonHeaders(),
      body: registerBody('ada@example.com', 'Ada', 'supersecret'),
    })
    const duplicate = await api('/api/auth/register', {
      method: 'POST',
      headers: jsonHeaders(),
      body: registerBody('ada@example.com', 'Ada', 'supersecret'),
    })
    expect(duplicate.status).toBe(409)
  })

  it('rejects invalid input', async () => {
    const badEmail = await api('/api/auth/register', {
      method: 'POST',
      headers: jsonHeaders(),
      body: registerBody('not-an-email', 'Ada', 'supersecret'),
    })
    expect(badEmail.status).toBe(400)

    const shortPassword = await api('/api/auth/register', {
      method: 'POST',
      headers: jsonHeaders(),
      body: registerBody('ada@example.com', 'Ada', 'short'),
    })
    expect(shortPassword.status).toBe(400)
  })

  it('rejects wrong password and missing tokens', async () => {
    await api('/api/auth/register', {
      method: 'POST',
      headers: jsonHeaders(),
      body: registerBody('ada@example.com', 'Ada', 'supersecret'),
    })

    const wrong = await api('/api/auth/login', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ email: 'ada@example.com', password: 'wrongpass' }),
    })
    expect(wrong.status).toBe(401)

    const anonymous = await api('/api/auth/me')
    expect(anonymous.status).toBe(401)
  })
})
