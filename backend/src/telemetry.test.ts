import { describe, expect, it } from 'vitest'

import { integrationTest, jsonHeaders } from './test/it.js'

const ctx = integrationTest()
const api = (path: string, init?: RequestInit) => fetch(`${ctx.baseUrl}${path}`, init)

describe('telemetry', () => {
  it('accepts browser logs', async () => {
    const response = await api('/api/telemetry/logs', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        level: 'warn',
        messages: ['api request failed'],
        bindings: { path: '/api/games', status: 500 },
      }),
    })
    expect(response.status).toBe(202)
  })

  it('exposes health and prometheus metrics', async () => {
    expect((await api('/api/health')).status).toBe(200)
    const metrics = await api('/actuator/prometheus')
    expect(metrics.status).toBe(200)
    expect(await metrics.text()).toContain('soundloc_http_requests_total')
  })
})
