import type { FastifyError, FastifyInstance, FastifyReply } from 'fastify'

/** An HTTP error with a status code and a human-readable message. */
export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

export function badRequest(message: string): HttpError {
  return new HttpError(400, message)
}

export function unauthorized(message = 'Not signed in'): HttpError {
  return new HttpError(401, message)
}

export function notFound(message: string): HttpError {
  return new HttpError(404, message)
}

export function conflict(message: string): HttpError {
  return new HttpError(409, message)
}

export interface ValidationIssue {
  field: string
  message: string
}

/**
 * Thrown by request validators. Produces the same `{ error: "validation_failed",
 * fields: { ... } }` body the Spring backend returned for `@Valid` failures.
 */
export class ValidationError extends Error {
  constructor(public readonly issues: ValidationIssue[]) {
    super('validation_failed')
    this.name = 'ValidationError'
  }
}

export function registerErrorHandlers(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError | Error, _request, reply: FastifyReply) => {
    if (error instanceof ValidationError) {
      const fields: Record<string, string> = {}
      for (const issue of error.issues) {
        fields[issue.field] = issue.message
      }
      return reply.code(400).send({ error: 'validation_failed', fields })
    }
    if (error instanceof HttpError) {
      return reply.code(error.statusCode).send({ error: 'request_failed', message: error.message })
    }
    // Fastify's own body parser errors (malformed JSON, empty body, etc.).
    const statusCode = (error as FastifyError).statusCode
    if (statusCode !== undefined && statusCode >= 400 && statusCode < 500) {
      return reply.code(statusCode).send({ error: 'request_failed', message: error.message })
    }
    app.log.error(error, 'unhandled request error')
    return reply.code(500).send({ error: 'internal_error', message: 'Internal server error' })
  })

  app.setNotFoundHandler((_request, reply) => {
    return reply.code(404).send({ error: 'not_found', message: 'Not found' })
  })
}
