import pino from 'pino'

import type { LogEvent } from 'pino'

const level = (import.meta.env.VITE_LOG_LEVEL as string | undefined) ?? (import.meta.env.DEV ? 'debug' : 'info')

/**
 * Browser logger. Warnings and above are shipped (best-effort) to the backend,
 * which funnels them into the same log/trace pipeline as the server.
 */
export const logger = pino({
  level,
  browser: {
    asObject: true,
    transmit: {
      level: 'warn',
      send: (transmitLevel: string, logEvent: LogEvent) => {
        const payload = JSON.stringify({
          level: transmitLevel,
          messages: logEvent.messages,
          bindings: logEvent.bindings,
        })
        void fetch('/api/telemetry/logs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true,
        }).catch(() => {
          // Log shipping must never break the app.
        })
      },
    },
  },
})
