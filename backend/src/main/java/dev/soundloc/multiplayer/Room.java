package dev.soundloc.multiplayer;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import dev.soundloc.clip.Clip;

/** An ephemeral, in-memory game room. All mutations happen under a lock on the room. */
public class Room {

    private final String code;
    private final List<RoomPlayer> players = new CopyOnWriteArrayList<>();
    private String hostPlayerId;
    private RoomStatus status = RoomStatus.WAITING;
    private List<Clip> clips = List.of();
    private int totalRounds;
    private int currentRound;
    private Instant lastActivityAt = Instant.now();

    public Room(String code, String hostPlayerId) {
        this.code = code;
        this.hostPlayerId = hostPlayerId;
    }

    public String getCode() {
        return code;
    }

    public List<RoomPlayer> getPlayers() {
        return players;
    }

    public void addPlayer(RoomPlayer player) {
        players.add(player);
    }

    public void removePlayer(RoomPlayer player) {
        players.remove(player);
    }

    public RoomPlayer findPlayer(String playerId) {
        if (playerId == null) {
            return null;
        }
        return players.stream().filter(player -> player.getId().equals(playerId)).findFirst().orElse(null);
    }

    public RoomPlayer findByReconnectToken(String token) {
        if (token == null) {
            return null;
        }
        return players.stream()
                .filter(player -> token.equals(player.getReconnectToken()))
                .findFirst()
                .orElse(null);
    }

    public String getHostPlayerId() {
        return hostPlayerId;
    }

    public void setHostPlayerId(String hostPlayerId) {
        this.hostPlayerId = hostPlayerId;
    }

    public RoomStatus getStatus() {
        return status;
    }

    public void setStatus(RoomStatus status) {
        this.status = status;
    }

    public List<Clip> getClips() {
        return clips;
    }

    public void setClips(List<Clip> clips) {
        this.clips = clips;
    }

    public int getTotalRounds() {
        return totalRounds;
    }

    public void setTotalRounds(int totalRounds) {
        this.totalRounds = totalRounds;
    }

    public int getCurrentRound() {
        return currentRound;
    }

    public void setCurrentRound(int currentRound) {
        this.currentRound = currentRound;
    }

    public Instant getLastActivityAt() {
        return lastActivityAt;
    }

    public void touch() {
        this.lastActivityAt = Instant.now();
    }

    public long connectedCount() {
        return players.stream().filter(RoomPlayer::isConnected).count();
    }

    /** Clears progress and returns the room to the lobby. */
    public void resetToLobby() {
        players.forEach(RoomPlayer::resetProgress);
        clips = List.of();
        totalRounds = 0;
        currentRound = 0;
        status = RoomStatus.WAITING;
        touch();
    }

    public List<RoomPlayer> playersByScoreDescending() {
        List<RoomPlayer> sorted = new ArrayList<>(players);
        sorted.sort((a, b) -> Integer.compare(b.getTotalScore(), a.getTotalScore()));
        return sorted;
    }
}
