package dev.soundloc.common;

/** Runtime configuration the frontend fetches at startup. */
public record AppConfig(
        String tileUrl,
        String tileAttribution,
        int tileMaxZoom,
        boolean localTiles,
        int roundsPerGame,
        int maxRoundPoints) {
}
