package dev.soundloc.game.dto;

public record RoundResult(
        int roundIndex,
        String clipTitle,
        boolean answered,
        Double guessLat,
        Double guessLon,
        Double distanceKm,
        Integer score,
        RevealLocation actual) {
}
