import crypto from 'node:crypto'

const KEY_LENGTH = 32
const SALT_LENGTH = 16
const KDF = { N: 16384, r: 8, p: 1 }
const PREFIX = 'scrypt'

/**
 * Hashes a password as `scrypt$<saltb64url>$<hashb64url>` (16 bytes of salt
 * and a 256-bit derived key, 94 chars — fits `users.password_hash VARCHAR(100)`).
 * N is ~256× faster and uses 16× less memory than Node's default, so it never
 * trips scrypt's default maxmem limit.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(SALT_LENGTH)
  const hash = await scrypt(password, salt, KEY_LENGTH, KDF.N, KDF.r, KDF.p)
  return `${PREFIX}$${salt.toString('base64url')}$${hash.toString('base64url')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 3 || parts[0] !== PREFIX) return false
  const salt = Buffer.from(parts[1], 'base64url')
  const expected = Buffer.from(parts[2], 'base64url')
  if (salt.length === 0 || expected.length === 0) return false
  const actual = await scrypt(password, salt, expected.length, KDF.N, KDF.r, KDF.p)
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected)
}

function scrypt(password: string, salt: Buffer, length: number, N: number, r: number, p: number): Promise<Buffer> {
  const maxmem = 128 * N * r * 2 + 1024 * 1024
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, length, { N, r, p, maxmem }, (error, derived) => {
      if (error) reject(error)
      else resolve(derived)
    })
  })
}
