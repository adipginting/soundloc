package dev.soundloc.multiplayer;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import com.fasterxml.jackson.databind.ObjectMapper;

@Component
public class GameSocketHandler extends TextWebSocketHandler {

    private static final Logger log = LoggerFactory.getLogger(GameSocketHandler.class);

    private final RoomService roomService;
    private final ObjectMapper objectMapper;
    private final Map<String, ClientConnection> connections = new ConcurrentHashMap<>();

    public GameSocketHandler(RoomService roomService, ObjectMapper objectMapper) {
        this.roomService = roomService;
        this.objectMapper = objectMapper;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        WebSocketSession decorated = new ConcurrentWebSocketSessionDecorator(session, 5000, 512 * 1024);
        Map<String, Object> attributes = session.getAttributes();
        UUID userId = (UUID) attributes.get("userId");
        String deviceId = (String) attributes.get("deviceId");
        String name = (String) attributes.get("name");
        connections.put(session.getId(), new ClientConnection(decorated, userId, deviceId, name));
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) throws Exception {
        ClientConnection connection = connections.get(session.getId());
        if (connection == null) {
            return;
        }
        ClientMessage clientMessage;
        try {
            clientMessage = objectMapper.readValue(message.getPayload(), ClientMessage.class);
        } catch (Exception exception) {
            return;
        }
        if (clientMessage.type() == null) {
            return;
        }

        switch (clientMessage.type()) {
            case "create" -> roomService.create(connection, clientMessage.name());
            case "join" -> roomService.join(connection, clientMessage.code());
            case "rejoin" -> roomService.rejoin(connection, clientMessage.code(), clientMessage.token());
            case "start" -> roomService.start(connection);
            case "rematch" -> roomService.rematch(connection);
            case "guess" -> roomService.guess(
                    connection, clientMessage.roundIndex(), clientMessage.lat(), clientMessage.lon());
            case "next" -> roomService.next(connection);
            case "leave" -> {
                roomService.disconnect(connection);
                connection.setRoomCode(null);
                connection.setPlayerId(null);
            }
            default -> log.debug("Ignoring unknown message type {}", clientMessage.type());
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        ClientConnection connection = connections.remove(session.getId());
        if (connection != null) {
            roomService.disconnect(connection);
        }
    }
}
