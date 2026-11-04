package dev.soundloc.multiplayer;

import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

public class RoomPlayer {

    public record Guess(double lat, double lon, double distanceKm, int score) {
    }

    private final String id;
    private final String name;
    private final UUID userId;
    private final String deviceId;
    private final String reconnectToken = UUID.randomUUID().toString();
    private final Map<Integer, Guess> guesses = new HashMap<>();
    private final Set<Integer> nextAcks = new HashSet<>();
    private ClientConnection connection;
    private int totalScore;
    private Instant disconnectedAt;

    public RoomPlayer(String id, ClientConnection connection) {
        this.id = id;
        this.name = connection.getName();
        this.userId = connection.getUserId();
        this.deviceId = connection.getDeviceId();
        this.connection = connection;
    }

    public String getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public UUID getUserId() {
        return userId;
    }

    public String getDeviceId() {
        return deviceId;
    }

    public String getReconnectToken() {
        return reconnectToken;
    }

    public ClientConnection getConnection() {
        return connection;
    }

    public boolean isConnected() {
        return disconnectedAt == null;
    }

    public Instant getDisconnectedAt() {
        return disconnectedAt;
    }

    public void markDisconnected() {
        this.disconnectedAt = Instant.now();
    }

    public void reattach(ClientConnection connection) {
        this.connection = connection;
        this.disconnectedAt = null;
    }

    public Map<Integer, Guess> getGuesses() {
        return guesses;
    }

    public Set<Integer> getNextAcks() {
        return nextAcks;
    }

    public int getTotalScore() {
        return totalScore;
    }

    public void addScore(int score) {
        this.totalScore += score;
    }

    public void resetProgress() {
        guesses.clear();
        nextAcks.clear();
        totalScore = 0;
    }
}
