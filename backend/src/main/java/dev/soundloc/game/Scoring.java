package dev.soundloc.game;

/** Converts a guess distance into points. */
public final class Scoring {

    private Scoring() {
    }

    /**
     * Exponential decay: a perfect guess scores {@code maxPoints}, and the score
     * falls off with an e-folding distance of {@code scaleKm}.
     */
    public static int score(double distanceKm, int maxPoints, double scaleKm) {
        if (distanceKm <= 0.1) {
            return maxPoints;
        }
        double points = maxPoints * Math.exp(-distanceKm / scaleKm);
        return (int) Math.round(Math.max(0, points));
    }
}
