package dev.soundloc.game.dto;

public record GuessResultView(
        int roundIndex,
        double distanceKm,
        int score,
        int totalScore,
        boolean finished,
        RevealLocation actual,
        Attribution attribution) {
}
