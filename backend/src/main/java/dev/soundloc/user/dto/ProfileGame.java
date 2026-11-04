package dev.soundloc.user.dto;

import java.time.Instant;
import java.util.UUID;

public record ProfileGame(UUID sessionId, String mode, int totalScore, Instant finishedAt) {
}
