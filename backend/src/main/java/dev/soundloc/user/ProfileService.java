package dev.soundloc.user;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import dev.soundloc.game.GameSession;
import dev.soundloc.game.GameSessionRepository;
import dev.soundloc.game.GameStatus;
import dev.soundloc.user.dto.ProfileGame;
import dev.soundloc.user.dto.ProfileView;

@Service
public class ProfileService {

    private static final int RECENT_LIMIT = 20;

    private final UserRepository userRepository;
    private final GameSessionRepository sessionRepository;

    public ProfileService(UserRepository userRepository, GameSessionRepository sessionRepository) {
        this.userRepository = userRepository;
        this.sessionRepository = sessionRepository;
    }

    @Transactional(readOnly = true)
    public ProfileView profile(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown account"));

        int gamesPlayed = (int) sessionRepository.countByUserIdAndStatus(userId, GameStatus.FINISHED);
        int bestScore = sessionRepository.bestScore(userId, GameStatus.FINISHED);
        double averageScore = sessionRepository.averageScore(userId, GameStatus.FINISHED);

        List<ProfileGame> recentGames = sessionRepository
                .findTop20ByUserIdAndStatusOrderByFinishedAtDesc(userId, GameStatus.FINISHED)
                .stream()
                .limit(RECENT_LIMIT)
                .map(this::toRecentGame)
                .toList();

        return new ProfileView(
                user.getDisplayName(),
                user.getEmail(),
                gamesPlayed,
                bestScore,
                Math.round(averageScore * 10) / 10.0,
                recentGames);
    }

    private ProfileGame toRecentGame(GameSession session) {
        return new ProfileGame(
                session.getId(),
                session.getMode().name(),
                session.getTotalScore(),
                session.getFinishedAt());
    }
}
