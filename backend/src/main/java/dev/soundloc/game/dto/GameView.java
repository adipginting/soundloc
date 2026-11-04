package dev.soundloc.game.dto;

import java.util.List;
import java.util.UUID;

public record GameView(
        UUID sessionId,
        String mode,
        int totalRounds,
        int maxRoundPoints,
        List<RoundPrompt> rounds) {
}
