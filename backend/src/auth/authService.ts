import { conflict, unauthorized } from '../common/errors.js'
import type { Db } from '../config/db.js'
import type { AuthResponse } from '../game/views.js'
import { UserRepository, type User } from '../user/userRepository.js'
import { JwtService } from './jwt.js'
import { hashPassword, verifyPassword } from './passwords.js'

export class AuthService {
  constructor(
    private readonly db: Db,
    private readonly jwtService: JwtService,
  ) {}

  async register(input: { email: string; displayName: string; password: string }): Promise<AuthResponse> {
    const email = input.email.trim().toLowerCase()
    const users = new UserRepository(this.db)
    if (await users.existsByEmailIgnoreCase(email)) {
      throw conflict('An account with that email already exists')
    }
    const user = await users.insert({
      email,
      displayName: input.displayName.trim(),
      passwordHash: await hashPassword(input.password),
    })
    return this.toResponse(user)
  }

  async login(input: { email: string; password: string }): Promise<AuthResponse> {
    const users = new UserRepository(this.db)
    const user = await users.findByEmailIgnoreCase(input.email.trim())
    if (user === null || !(await verifyPassword(input.password, user.passwordHash))) {
      throw unauthorized('Invalid email or password')
    }
    return this.toResponse(user)
  }

  private toResponse(user: User): AuthResponse {
    return {
      token: this.jwtService.issue(user),
      user: { id: user.id, email: user.email, displayName: user.displayName },
    }
  }
}
