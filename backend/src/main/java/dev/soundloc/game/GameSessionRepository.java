package dev.soundloc.game;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface GameSessionRepository extends JpaRepository<GameSession, UUID> {

    Optional<GameSession> findByModeAndDailyDateAndDeviceId(GameMode mode, LocalDate dailyDate, String deviceId);

    Optional<GameSession> findByModeAndDailyDateAndUserId(GameMode mode, LocalDate dailyDate, UUID userId);

    List<GameSession> findTop50ByModeAndDailyDateAndStatusOrderByTotalScoreDesc(
            GameMode mode, LocalDate dailyDate, GameStatus status);

    long countByUserIdAndStatus(UUID userId, GameStatus status);

    List<GameSession> findTop20ByUserIdAndStatusOrderByFinishedAtDesc(UUID userId, GameStatus status);

    @Query("SELECT COALESCE(MAX(s.totalScore), 0) FROM GameSession s "
            + "WHERE s.userId = :userId AND s.status = :status")
    int bestScore(@Param("userId") UUID userId, @Param("status") GameStatus status);

    @Query("SELECT COALESCE(AVG(s.totalScore), 0) FROM GameSession s "
            + "WHERE s.userId = :userId AND s.status = :status")
    double averageScore(@Param("userId") UUID userId, @Param("status") GameStatus status);

    @Query(value = """
            SELECT user_id AS userId, MAX(total_score) AS bestScore
            FROM game_sessions
            WHERE user_id IS NOT NULL AND status = 'FINISHED'
            GROUP BY user_id
            ORDER BY bestScore DESC
            LIMIT :limit
            """, nativeQuery = true)
    List<UserBestScore> findBestScores(@Param("limit") int limit);

    interface UserBestScore {
        UUID getUserId();

        Long getBestScore();
    }
}
