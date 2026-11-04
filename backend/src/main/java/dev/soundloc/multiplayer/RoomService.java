package dev.soundloc.multiplayer;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.socket.TextMessage;

import com.fasterxml.jackson.databind.ObjectMapper;

import dev.soundloc.clip.Clip;
import dev.soundloc.clip.ClipRepository;
import dev.soundloc.config.SoundlocProperties;
import dev.soundloc.game.ClipViewMapper;
import dev.soundloc.game.Scoring;
import dev.soundloc.geo.Geo;

/**
 * Ephemeral, in-memory real-time rooms. State lives in this process only, so
 * multiplayer works with a single backend instance. Disconnected players keep
 * their seat for a grace period and can rejoin with their reconnect token.
 */
@Service
public class RoomService {

    private static final Logger log = LoggerFactory.getLogger(RoomService.class);
    private static final int MAX_PLAYERS = 4;
    private static final int MIN_PLAYERS = 2;
    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private final ClipRepository clipRepository;
    private final ClipViewMapper clipViewMapper;
    private final SoundlocProperties properties;
    private final ObjectMapper objectMapper;
    private final Map<String, Room> rooms = new ConcurrentHashMap<>();
    private final Random random = new Random();

    public RoomService(
            ClipRepository clipRepository,
            ClipViewMapper clipViewMapper,
            SoundlocProperties properties,
            ObjectMapper objectMapper) {
        this.clipRepository = clipRepository;
        this.clipViewMapper = clipViewMapper;
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    public void create(ClientConnection connection, String requestedName) {
        applyRequestedName(connection, requestedName);
        String code = generateCode();
        RoomPlayer host = new RoomPlayer(UUID.randomUUID().toString(), connection);
        Room room = new Room(code, host.getId());
        room.addPlayer(host);
        rooms.put(code, room);
        connection.setRoomCode(code);
        connection.setPlayerId(host.getId());

        send(connection, welcome(host));
        sendRoom(room);
    }

    public void join(ClientConnection connection, String rawCode) {
        String code = normalizeCode(rawCode);
        if (code == null) {
            error(connection, "Enter a room code");
            return;
        }
        Room room = rooms.get(code);
        if (room == null) {
            error(connection, "No room with that code");
            return;
        }

        RoomPlayer player = null;
        synchronized (room) {
            if (room.getStatus() != RoomStatus.WAITING) {
                error(connection, "That game has already started");
                return;
            }
            if (room.getPlayers().size() >= MAX_PLAYERS) {
                error(connection, "That room is full");
                return;
            }
            player = new RoomPlayer(UUID.randomUUID().toString(), connection);
            room.addPlayer(player);
            room.touch();
        }
        connection.setRoomCode(room.getCode());
        connection.setPlayerId(player.getId());

        send(connection, welcome(player));
        sendRoom(room);
    }

    /** Re-attaches a returning player to their seat using their reconnect token. */
    public void rejoin(ClientConnection connection, String rawCode, String token) {
        if (token == null || token.isBlank()) {
            error(connection, "Missing reconnect token");
            return;
        }
        String code = normalizeCode(rawCode);
        Room room = code == null ? null : rooms.get(code);
        if (room == null) {
            error(connection, "That room no longer exists");
            return;
        }

        RoomPlayer player;
        synchronized (room) {
            player = room.findByReconnectToken(token);
            if (player == null) {
                error(connection, "Could not rejoin that room");
                return;
            }
            player.reattach(connection);
            connection.setRoomCode(room.getCode());
            connection.setPlayerId(player.getId());
            room.touch();
        }

        send(connection, welcome(player));
        sendRoom(room);
        sendStateTo(room, player);

        Map<String, Object> reconnected = message("playerReconnected");
        reconnected.put("playerId", player.getId());
        broadcast(room, reconnected);
    }

    public void start(ClientConnection connection) {
        Room room = requireRoom(connection);
        if (room == null) {
            return;
        }
        boolean started = false;
        synchronized (room) {
            if (!room.getHostPlayerId().equals(connection.getPlayerId())) {
                error(connection, "Only the host can start the game");
                return;
            }
            if (room.getStatus() != RoomStatus.WAITING) {
                return;
            }
            if (room.connectedCount() < MIN_PLAYERS) {
                error(connection, "Need at least " + MIN_PLAYERS + " players to start");
                return;
            }
            started = prepareGame(room);
            if (!started) {
                error(connection, "Not enough clips available to start a game");
            }
        }
        if (started) {
            broadcastRound(room);
        }
    }

    public void rematch(ClientConnection connection) {
        Room room = requireRoom(connection);
        if (room == null) {
            return;
        }
        boolean started = false;
        synchronized (room) {
            if (!room.getHostPlayerId().equals(connection.getPlayerId())) {
                error(connection, "Only the host can start a rematch");
                return;
            }
            if (room.getStatus() != RoomStatus.FINISHED) {
                error(connection, "The game has not finished yet");
                return;
            }
            room.resetToLobby();
            if (room.connectedCount() < MIN_PLAYERS) {
                error(connection, "Need at least " + MIN_PLAYERS + " players for a rematch");
                return;
            }
            started = prepareGame(room);
            if (!started) {
                error(connection, "Not enough clips available to start a game");
            }
        }
        if (started) {
            sendRoom(room);
            broadcastRound(room);
        }
    }

    public void guess(ClientConnection connection, Integer roundIndex, Double lat, Double lon) {
        Room room = requireRoom(connection);
        if (room == null) {
            return;
        }
        if (roundIndex == null || lat == null || lon == null) {
            error(connection, "Malformed guess");
            return;
        }
        RoomPlayer player = room.findPlayer(connection.getPlayerId());
        if (player == null) {
            return;
        }

        boolean allGuessed = false;
        synchronized (room) {
            if (room.getStatus() != RoomStatus.PLAYING || roundIndex != room.getCurrentRound()) {
                error(connection, "That round is not open");
                return;
            }
            if (player.getGuesses().containsKey(roundIndex)) {
                error(connection, "You have already guessed this round");
                return;
            }
            Clip clip = room.getClips().get(roundIndex);
            double distanceKm = Geo.haversineKm(lat, lon, clip.getLatitude(), clip.getLongitude());
            int score = Scoring.score(distanceKm, properties.getMaxRoundPoints(), properties.getScoreScaleKm());
            player.getGuesses().put(roundIndex, new RoomPlayer.Guess(lat, lon, distanceKm, score));
            player.addScore(score);
            room.touch();
            allGuessed = allConnectedGuessed(room, roundIndex);
            if (allGuessed) {
                room.setStatus(RoomStatus.REVEALING);
            }
        }

        Map<String, Object> ack = message("guessed");
        ack.put("roundIndex", roundIndex);
        send(connection, ack);

        if (allGuessed) {
            broadcast(room, revealPayload(room, roundIndex));
        }
    }

    public void next(ClientConnection connection) {
        Room room = requireRoom(connection);
        if (room == null) {
            return;
        }
        RoomPlayer player = room.findPlayer(connection.getPlayerId());
        if (player == null) {
            return;
        }

        boolean finished = false;
        boolean nextRound = false;
        synchronized (room) {
            if (room.getStatus() != RoomStatus.REVEALING) {
                return;
            }
            player.getNextAcks().add(room.getCurrentRound());
            room.touch();
            boolean allReady = connectedPlayers(room).stream()
                    .allMatch(p -> p.getNextAcks().contains(room.getCurrentRound()));
            if (allReady) {
                if (room.getCurrentRound() + 1 >= room.getTotalRounds()) {
                    room.setStatus(RoomStatus.FINISHED);
                    finished = true;
                } else {
                    room.setCurrentRound(room.getCurrentRound() + 1);
                    room.setStatus(RoomStatus.PLAYING);
                    nextRound = true;
                }
            }
        }

        if (finished) {
            broadcast(room, finishedPayload(room));
        } else if (nextRound) {
            broadcastRound(room);
        }
    }

    public void disconnect(ClientConnection connection) {
        String code = connection.getRoomCode();
        if (code == null) {
            return;
        }
        Room room = rooms.get(code);
        if (room == null) {
            return;
        }
        boolean marked = false;
        synchronized (room) {
            RoomPlayer player = room.findPlayer(connection.getPlayerId());
            // Ignore the stale socket if the player already reconnected elsewhere.
            if (player != null && player.getConnection() == connection) {
                player.markDisconnected();
                room.touch();
                marked = true;
            }
        }
        if (marked) {
            Map<String, Object> left = message("playerDisconnected");
            left.put("playerId", connection.getPlayerId());
            broadcast(room, left);
            sendRoom(room);
        }
    }

    /** Drops long-disconnected players and reaps idle rooms. */
    @Scheduled(fixedDelayString = "${soundloc.multiplayer.reap-interval-ms:60000}")
    public void reap() {
        Instant now = Instant.now();
        Duration grace = Duration.ofSeconds(properties.getMultiplayer().getGraceSeconds());
        Duration ttl = Duration.ofMinutes(properties.getMultiplayer().getRoomTtlMinutes());

        for (Room room : new ArrayList<>(rooms.values())) {
            boolean removeRoom = false;
            boolean aborted = false;
            synchronized (room) {
                for (RoomPlayer player : new ArrayList<>(room.getPlayers())) {
                    if (player.getDisconnectedAt() != null
                            && player.getDisconnectedAt().plus(grace).isBefore(now)) {
                        room.removePlayer(player);
                    }
                }
                if (room.getPlayers().isEmpty()) {
                    removeRoom = true;
                } else {
                    if (room.findPlayer(room.getHostPlayerId()) == null) {
                        room.setHostPlayerId(room.getPlayers().get(0).getId());
                    }
                    boolean inGame = room.getStatus() == RoomStatus.PLAYING
                            || room.getStatus() == RoomStatus.REVEALING;
                    if (inGame && room.connectedCount() < MIN_PLAYERS) {
                        room.resetToLobby();
                        aborted = true;
                    }
                    if (room.connectedCount() == 0
                            && room.getLastActivityAt().plus(ttl).isBefore(now)) {
                        removeRoom = true;
                    }
                }
                if (removeRoom) {
                    rooms.remove(room.getCode());
                }
            }
            if (removeRoom) {
                log.debug("Reaped stale room {}", room.getCode());
                continue;
            }
            sendRoom(room);
            if (aborted) {
                Map<String, Object> payload = message("gameAborted");
                payload.put("reason", "Not enough connected players");
                broadcast(room, payload);
            }
        }
    }

    // ------------------------------------------------------------- broadcasting

    private void broadcastRound(Room room) {
        broadcast(room, roundPayload(room, room.getCurrentRound()));
    }

    private Map<String, Object> roundPayload(Room room, int index) {
        Clip clip = room.getClips().get(index);
        Map<String, Object> payload = message("round");
        payload.put("roundIndex", index);
        payload.put("totalRounds", room.getTotalRounds());
        payload.put("clip", clipViewMapper.toAudio(clip));
        return payload;
    }

    private Map<String, Object> revealPayload(Room room, int roundIndex) {
        Clip clip = room.getClips().get(roundIndex);
        Map<String, Object> payload = message("reveal");
        payload.put("roundIndex", roundIndex);
        payload.put("actual", clipViewMapper.reveal(clip));
        List<Map<String, Object>> results = new ArrayList<>();
        for (RoomPlayer player : room.getPlayers()) {
            RoomPlayer.Guess guess = player.getGuesses().get(roundIndex);
            if (guess == null) {
                continue;
            }
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("playerId", player.getId());
            result.put("name", player.getName());
            result.put("guessLat", guess.lat());
            result.put("guessLon", guess.lon());
            result.put("distanceKm", guess.distanceKm());
            result.put("score", guess.score());
            result.put("totalScore", player.getTotalScore());
            results.add(result);
        }
        payload.put("results", results);
        return payload;
    }

    private Map<String, Object> finishedPayload(Room room) {
        List<RoomPlayer> sorted = room.playersByScoreDescending();
        List<Map<String, Object>> scores = new ArrayList<>();
        int rank = 1;
        for (RoomPlayer player : sorted) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("rank", rank++);
            entry.put("playerId", player.getId());
            entry.put("name", player.getName());
            entry.put("totalScore", player.getTotalScore());
            scores.add(entry);
        }
        Map<String, Object> payload = message("finished");
        payload.put("scores", scores);
        if (!sorted.isEmpty()) {
            payload.put("winnerPlayerId", sorted.get(0).getId());
        }
        return payload;
    }

    private void sendRoom(Room room) {
        broadcast(room, roomPayload(room));
    }

    private Map<String, Object> roomPayload(Room room) {
        Map<String, Object> payload = message("room");
        payload.put("code", room.getCode());
        payload.put("hostPlayerId", room.getHostPlayerId());
        payload.put("status", room.getStatus().name());
        payload.put("totalRounds", room.getTotalRounds());
        List<Map<String, Object>> players = new ArrayList<>();
        for (RoomPlayer player : room.getPlayers()) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("playerId", player.getId());
            entry.put("name", player.getName());
            entry.put("totalScore", player.getTotalScore());
            entry.put("connected", player.isConnected());
            players.add(entry);
        }
        payload.put("players", players);
        return payload;
    }

    private void sendStateTo(Room room, RoomPlayer player) {
        Map<String, Object> payload = switch (room.getStatus()) {
            case PLAYING -> roundPayload(room, room.getCurrentRound());
            case REVEALING -> revealPayload(room, room.getCurrentRound());
            case FINISHED -> finishedPayload(room);
            default -> null;
        };
        if (payload != null) {
            send(player.getConnection(), payload);
        }
    }

    private void broadcast(Room room, Map<String, Object> payload) {
        for (RoomPlayer player : room.getPlayers()) {
            send(player.getConnection(), payload);
        }
    }

    private void send(ClientConnection connection, Map<String, Object> payload) {
        try {
            if (connection.getSession().isOpen()) {
                connection.getSession().sendMessage(new TextMessage(objectMapper.writeValueAsString(payload)));
            }
        } catch (IOException exception) {
            log.debug("Failed to send to {}: {}", connection.getPlayerId(), exception.getMessage());
        }
    }

    private void error(ClientConnection connection, String message) {
        Map<String, Object> payload = message("error");
        payload.put("message", message);
        send(connection, payload);
    }

    // ------------------------------------------------------------------ helpers

    private Map<String, Object> welcome(RoomPlayer player) {
        Map<String, Object> payload = message("welcome");
        payload.put("playerId", player.getId());
        payload.put("name", player.getName());
        payload.put("reconnectToken", player.getReconnectToken());
        return payload;
    }

    private Map<String, Object> message(String type) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("type", type);
        return payload;
    }

    private boolean prepareGame(Room room) {
        List<Clip> pool = new ArrayList<>(clipRepository.findAll());
        int rounds = properties.getRoundsPerGame();
        if (pool.size() < rounds) {
            return false;
        }
        Collections.shuffle(pool, random);
        room.setClips(List.copyOf(pool.subList(0, rounds)));
        room.setTotalRounds(rounds);
        room.setCurrentRound(0);
        room.setStatus(RoomStatus.PLAYING);
        room.touch();
        return true;
    }

    private List<RoomPlayer> connectedPlayers(Room room) {
        return room.getPlayers().stream().filter(RoomPlayer::isConnected).toList();
    }

    private boolean allConnectedGuessed(Room room, int roundIndex) {
        List<RoomPlayer> connected = connectedPlayers(room);
        return !connected.isEmpty()
                && connected.stream().allMatch(player -> player.getGuesses().containsKey(roundIndex));
    }

    private Room requireRoom(ClientConnection connection) {
        String code = connection.getRoomCode();
        if (code == null) {
            error(connection, "You are not in a room");
            return null;
        }
        Room room = rooms.get(code);
        if (room == null) {
            error(connection, "That room no longer exists");
            return null;
        }
        return room;
    }

    private void applyRequestedName(ClientConnection connection, String requestedName) {
        // A signed-in account's display name always wins over a client-supplied one.
        if (connection.getUserId() != null) {
            return;
        }
        if (requestedName != null && !requestedName.isBlank()) {
            connection.setName(sanitize(requestedName));
        }
    }

    private String normalizeCode(String rawCode) {
        if (rawCode == null || rawCode.isBlank()) {
            return null;
        }
        return rawCode.trim().toUpperCase();
    }

    private String sanitize(String value) {
        String cleaned = value.trim().replaceAll("\\p{Cntrl}", "");
        return cleaned.length() > 30 ? cleaned.substring(0, 30) : cleaned;
    }

    private String generateCode() {
        String code;
        do {
            StringBuilder builder = new StringBuilder(4);
            for (int i = 0; i < 4; i++) {
                builder.append(CODE_ALPHABET.charAt(random.nextInt(CODE_ALPHABET.length())));
            }
            code = builder.toString();
        } while (rooms.containsKey(code));
        return code;
    }
}
