import { loadUserOrNotFound, type AuthContext } from '../auth/authenticate.js'
import type { Db } from '../config/db.js'
import { GameSessionRepository } from '../game/gameSessionRepository.js'
import type { ProfileGame, ProfileView } from '../game/views.js'

const RECENT_LIMIT = 20

export class ProfileService {
  constructor(private readonly db: Db) {}

  async profile(auth: AuthContext, userId: string): Promise<ProfileView> {
    const user = await loadUserOrNotFound(auth, userId)
    const sessions = new GameSessionRepository(this.db)

    const gamesPlayed = await sessions.countByUserIdAndStatus(userId, 'FINISHED')
    const bestScore = await sessions.bestScore(userId, 'FINISHED')
    const averageScore = await sessions.averageScore(userId, 'FINISHED')
    const recent = await sessions.findRecentFinished(userId, 'FINISHED', RECENT_LIMIT)

    const recentGames: ProfileGame[] = recent.slice(0, RECENT_LIMIT).map((session) => ({
      sessionId: session.id,
      mode: session.mode,
      totalScore: session.totalScore,
      finishedAt: session.finishedAt ? session.finishedAt.toISOString() : null,
    }))

    return {
      displayName: user.displayName,
      email: user.email,
      gamesPlayed,
      bestScore,
      averageScore: Math.round(averageScore * 10) / 10,
      recentGames,
    }
  }
}
