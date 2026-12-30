import type { FastifyInstance } from 'fastify'
import type { FastifyBaseLogger } from 'fastify'
import { Counter, Registry, collectDefaultMetrics } from 'prom-client'

interface ClientLogRequest {
  level?: string
  messages?: unknown[]
  bindings?: Record<string, unknown>
}

/**
 * Registers the `/api/telemetry/logs` browser log ingest and Prometheus metrics
 * at `/actuator/prometheus` (plus `/api/health` and `/actuator/health`).
 * Untrusted client input is capped before it reaches the log stream.
 */
export function registerTelemetryRoutes(app: FastifyInstance, log: FastifyBaseLogger): void {
  const clientLog = log.child({ channel: 'client' })
  const registry = new Registry()
  collectDefaultMetrics({ register: registry })
  const httpRequests = new Counter({
    name: 'soundloc_http_requests_total',
    help: 'Total HTTP requests handled by the API',
    labelNames: ['method', 'route', 'status'],
    registers: [registry],
  })

  app.addHook('onResponse', async (request, reply) => {
    // Route patterns keep the label set bounded (no raw ids).
    httpRequests.inc({
      method: request.method,
      route: request.routeOptions?.url ?? 'unmatched',
      status: String(reply.statusCode),
    })
  })

  app.post('/api/telemetry/logs', async (request, reply) => {
    const body = (request.body ?? {}) as ClientLogRequest
    const level = typeof body.level === 'string' ? body.level : 'info'
    const messages = Array.isArray(body.messages) ? body.messages.slice(0, 20) : []
    const bindings = body.bindings !== null && typeof body.bindings === 'object' ? body.bindings : {}
    const payload = { messages, bindings, reqId: request.id }
    if (level === 'error' || level === 'fatal') clientLog.error(payload, 'client log')
    else if (level === 'warn') clientLog.warn(payload, 'client log')
    else clientLog.info(payload, 'client log')
    return reply.code(202).send()
  })

  app.get('/api/health', async () => ({ status: 'ok', service: 'soundloc' }))
  app.get('/actuator/health', async () => ({ status: 'UP' }))
  app.get('/actuator/prometheus', async (_request, reply) => {
    reply.header('Content-Type', registry.contentType)
    return reply.send(await registry.metrics())
  })
}
