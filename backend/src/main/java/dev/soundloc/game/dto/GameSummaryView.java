package dev.soundloc.game.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record GameSummaryView(
        UUID sessionId,
        String mode,
        String status,
        int totalScore,
        int totalRounds,
        int maxRoundPoints,
        Instant finishedAt,
        List<RoundResult> rounds) {
}
