package dev.soundloc.game;

import java.util.UUID;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.soundloc.auth.AuthenticatedUser;
import dev.soundloc.game.dto.GameSummaryView;
import dev.soundloc.game.dto.GameView;
import dev.soundloc.game.dto.GuessRequest;
import dev.soundloc.game.dto.GuessResultView;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/games")
public class GameController {

    private final GameService gameService;

    public GameController(GameService gameService) {
        this.gameService = gameService;
    }

    @PostMapping
    public GameView createGame(
            @RequestHeader(value = "X-Device-Id", required = false) String deviceId,
            @AuthenticationPrincipal AuthenticatedUser user) {
        return gameService.createGame(deviceId, user == null ? null : user.id());
    }

    @PostMapping("/{sessionId}/rounds/{roundIndex}/guess")
    public GuessResultView submitGuess(
            @PathVariable UUID sessionId,
            @PathVariable int roundIndex,
            @Valid @RequestBody GuessRequest request) {
        return gameService.submitGuess(sessionId, roundIndex, request.lat(), request.lon());
    }

    @GetMapping("/{sessionId}")
    public GameSummaryView getGame(@PathVariable UUID sessionId) {
        return gameService.getSummary(sessionId);
    }
}
