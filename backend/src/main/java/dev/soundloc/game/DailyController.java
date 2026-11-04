package dev.soundloc.game;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.soundloc.auth.AuthenticatedUser;
import dev.soundloc.game.dto.DailyLeaderboardView;
import dev.soundloc.game.dto.GameView;

@RestController
@RequestMapping("/api/daily")
public class DailyController {

    private final GameService gameService;

    public DailyController(GameService gameService) {
        this.gameService = gameService;
    }

    /** Today's shared challenge. Idempotent per device. */
    @PostMapping
    public GameView today(
            @RequestHeader(value = "X-Device-Id", required = false) String deviceId,
            @AuthenticationPrincipal AuthenticatedUser user) {
        return gameService.getOrCreateDaily(deviceId, user == null ? null : user.id());
    }

    @GetMapping("/leaderboard")
    public DailyLeaderboardView leaderboard() {
        return gameService.dailyLeaderboard();
    }
}
