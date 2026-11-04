package dev.soundloc.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "soundloc")
public class SoundlocProperties {

    /** Directory that holds the audio files. */
    private String mediaDir = "./data/clips";

    /** YAML manifest describing the clips. */
    private String manifest = "./data/manifest.yml";

    /** Comma-separated list of browser origins allowed to call the API. */
    private String corsOrigins = "http://localhost:5173";

    /** How many rounds a single game consists of. */
    private int roundsPerGame = 5;

    /** Maximum number of points a single round can be worth. */
    private int maxRoundPoints = 5000;

    /** Distance (km) at which the score decays to maxRoundPoints / e. */
    private double scoreScaleKm = 1500;

    private final Importer importer = new Importer();

    private final DevSeed devSeed = new DevSeed();

    private final Security security = new Security();

    private final MapSettings map = new MapSettings();

    private final Multiplayer multiplayer = new Multiplayer();

    public String getMediaDir() {
        return mediaDir;
    }

    public void setMediaDir(String mediaDir) {
        this.mediaDir = mediaDir;
    }

    public String getManifest() {
        return manifest;
    }

    public void setManifest(String manifest) {
        this.manifest = manifest;
    }

    public String getCorsOrigins() {
        return corsOrigins;
    }

    public void setCorsOrigins(String corsOrigins) {
        this.corsOrigins = corsOrigins;
    }

    public int getRoundsPerGame() {
        return roundsPerGame;
    }

    public void setRoundsPerGame(int roundsPerGame) {
        this.roundsPerGame = roundsPerGame;
    }

    public int getMaxRoundPoints() {
        return maxRoundPoints;
    }

    public void setMaxRoundPoints(int maxRoundPoints) {
        this.maxRoundPoints = maxRoundPoints;
    }

    public double getScoreScaleKm() {
        return scoreScaleKm;
    }

    public void setScoreScaleKm(double scoreScaleKm) {
        this.scoreScaleKm = scoreScaleKm;
    }

    public Importer getImporter() {
        return importer;
    }

    public DevSeed getDevSeed() {
        return devSeed;
    }

    public Security getSecurity() {
        return security;
    }

    public MapSettings getMap() {
        return map;
    }

    public Multiplayer getMultiplayer() {
        return multiplayer;
    }

    public static class Importer {
        private boolean enabled;

        public boolean isEnabled() {
            return enabled;
        }

        public void setEnabled(boolean enabled) {
            this.enabled = enabled;
        }
    }

    /** Generates synthetic placeholder clips so the game is playable without real audio. */
    public static class DevSeed {
        private boolean enabled;

        public boolean isEnabled() {
            return enabled;
        }

        public void setEnabled(boolean enabled) {
            this.enabled = enabled;
        }
    }

    public static class Security {
        /** HMAC secret for signing JWTs; must be at least 32 bytes. */
        private String jwtSecret = "change-me-in-production-please-use-a-long-random-secret-value";

        /** Token lifetime in days. */
        private long tokenTtlDays = 30;

        public String getJwtSecret() {
            return jwtSecret;
        }

        public void setJwtSecret(String jwtSecret) {
            this.jwtSecret = jwtSecret;
        }

        public long getTokenTtlDays() {
            return tokenTtlDays;
        }

        public void setTokenTtlDays(long tokenTtlDays) {
            this.tokenTtlDays = tokenTtlDays;
        }
    }

    /** Real-time room lifecycle settings. */
    public static class Multiplayer {
        /** How long a disconnected player keeps their seat before being dropped. */
        private int graceSeconds = 120;

        /** How long a room with no connected players survives before removal. */
        private int roomTtlMinutes = 30;

        /** Reaper interval in milliseconds. */
        private long reapIntervalMs = 60000;

        public int getGraceSeconds() {
            return graceSeconds;
        }

        public void setGraceSeconds(int graceSeconds) {
            this.graceSeconds = graceSeconds;
        }

        public int getRoomTtlMinutes() {
            return roomTtlMinutes;
        }

        public void setRoomTtlMinutes(int roomTtlMinutes) {
            this.roomTtlMinutes = roomTtlMinutes;
        }

        public long getReapIntervalMs() {
            return reapIntervalMs;
        }

        public void setReapIntervalMs(long reapIntervalMs) {
            this.reapIntervalMs = reapIntervalMs;
        }
    }

    /**
     * Map/tile configuration. Either point {@code tile-url} at a public tile
     * service, or drop an XYZ tile tree into {@code tiles-dir} and set
     * {@code tile-url} to {@code /tiles/{z}/{x}/{y}.png}.
     */
    public static class MapSettings {
        private String tilesDir = "";
        private String tileUrl = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
        private String attribution = "&copy; OpenStreetMap contributors";
        private int maxZoom = 19;

        public String getTilesDir() {
            return tilesDir;
        }

        public void setTilesDir(String tilesDir) {
            this.tilesDir = tilesDir;
        }

        public String getTileUrl() {
            return tileUrl;
        }

        public void setTileUrl(String tileUrl) {
            this.tileUrl = tileUrl;
        }

        public String getAttribution() {
            return attribution;
        }

        public void setAttribution(String attribution) {
            this.attribution = attribution;
        }

        public int getMaxZoom() {
            return maxZoom;
        }

        public void setMaxZoom(int maxZoom) {
            this.maxZoom = maxZoom;
        }
    }
}
