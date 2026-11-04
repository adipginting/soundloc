package dev.soundloc.game.dto;

import java.time.LocalDate;
import java.util.List;

public record DailyLeaderboardView(LocalDate date, List<DailyLeaderboardEntry> entries) {
}
