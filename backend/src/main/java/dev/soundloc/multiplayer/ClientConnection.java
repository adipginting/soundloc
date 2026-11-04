package dev.soundloc.multiplayer;

import java.util.UUID;

import org.springframework.web.socket.WebSocketSession;

/** Server-side view of one connected player. */
public class ClientConnection {

    private final WebSocketSession session;
    private final UUID userId;
    private final String deviceId;
    private String name;
    private String roomCode;
    private String playerId;

    public ClientConnection(WebSocketSession session, UUID userId, String deviceId, String name) {
        this.session = session;
        this.userId = userId;
        this.deviceId = deviceId;
        this.name = name;
    }

    public WebSocketSession getSession() {
        return session;
    }

    public UUID getUserId() {
        return userId;
    }

    public String getDeviceId() {
        return deviceId;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getRoomCode() {
        return roomCode;
    }

    public void setRoomCode(String roomCode) {
        this.roomCode = roomCode;
    }

    public String getPlayerId() {
        return playerId;
    }

    public void setPlayerId(String playerId) {
        this.playerId = playerId;
    }
}
