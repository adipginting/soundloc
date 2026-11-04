package dev.soundloc.game;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.soundloc.game.dto.AllTimeLeaderboardView;

@RestController
@RequestMapping("/api/leaderboard")
public class LeaderboardController {

    private final GameService gameService;

    public LeaderboardController(GameService gameService) {
        this.gameService = gameService;
    }

    /** All-time best score per registered account. */
    @GetMapping
    public AllTimeLeaderboardView allTime() {
        return gameService.allTimeLeaderboard();
    }
}
