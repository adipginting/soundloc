package dev.soundloc.game.dto;

import java.time.Instant;

public record DailyLeaderboardEntry(int rank, String player, int totalScore, Instant finishedAt) {
}
