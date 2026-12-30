import { notFound, unauthorized } from '../common/errors.js'
import type { Db } from '../config/db.js'
import { UserRepository, type User } from '../user/userRepository.js'
import { JwtService } from './jwt.js'

export interface AuthContext {
  jwt: JwtService
  db: Db
}

/** Resolves an optional `Authorization: Bearer <token>` header to an account. */
export async function userFromAuthorization(header: string | undefined, auth: AuthContext): Promise<User | null> {
  if (!header || !header.startsWith('Bearer ')) return null
  const token = header.slice('Bearer '.length).trim()
  if (token === '') return null
  const userId = auth.jwt.extractUserId(token)
  if (userId === null) return null
  return new UserRepository(auth.db).findById(userId)
}

/** Requires a signed-in account; throws 401 when the header is missing/invalid. */
export async function requireUser(header: string | undefined, auth: AuthContext): Promise<User> {
  const user = await userFromAuthorization(header, auth)
  if (user === null) throw unauthorized('Not signed in')
  return user
}

export async function loadUserOrNotFound(auth: AuthContext, userId: string): Promise<User> {
  const user = await new UserRepository(auth.db).findById(userId)
  if (user === null) throw notFound('Unknown account')
  return user
}
