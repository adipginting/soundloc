import jwt from 'jsonwebtoken'

import type { Properties } from '../config/properties.js'
import type { User } from '../user/userRepository.js'

export interface TokenClaims {
  sub: string
  email: string
  name: string
}

export class JwtService {
  private readonly key: Buffer
  private readonly ttlSeconds: number

  constructor(properties: Properties) {
    const bytes = Buffer.from(properties.security.jwtSecret ?? '', 'utf8')
    if (bytes.length < 32) {
      throw new Error('soundloc.security.jwt-secret must be at least 32 bytes')
    }
    this.key = bytes
    this.ttlSeconds = properties.security.tokenTtlDays * 86_400
  }

  issue(user: User): string {
    return jwt.sign({ email: user.email, name: user.displayName }, this.key, {
      algorithm: 'HS256',
      subject: user.id,
      expiresIn: this.ttlSeconds,
    })
  }

  /** Returns the user id from a valid token, or null if it is invalid/expired. */
  extractUserId(token: string): string | null {
    try {
      const payload = jwt.verify(token, this.key, { algorithms: ['HS256'] })
      if (typeof payload === 'string' || typeof payload.sub !== 'string') return null
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.sub)) {
        return null
      }
      return payload.sub
    } catch {
      return null
    }
  }
}
