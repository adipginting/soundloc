package dev.soundloc;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

class MultiplayerIT extends IntegrationTestBase {

    @LocalServerPort
    int port;

    @Test
    void twoPlayersPlayARevealedRound() throws Exception {
        seedClips(6);
        CollectingSocket ada = connect("Ada");
        CollectingSocket bob = connect("Bob");
        try {
            String code = startGame(ada, bob, "Ada", "Bob");

            JsonNode round = ada.await("round");
            assertThat(code).isNotBlank();
            assertThat(round.get("clip").has("latitude")).isFalse();
            assertThat(round.get("clip").get("audioUrl").asText()).startsWith("/media/");

            ada.send(guess(0, 0, 0));
            bob.send(guess(0, 10, 10));

            assertThat(ada.await("reveal").get("results")).hasSize(2);
            assertThat(bob.await("reveal").get("actual").get("lat").isNumber()).isTrue();
        } finally {
            ada.close();
            bob.close();
        }
    }

    @Test
    void joiningAnUnknownRoomReturnsAnError() throws Exception {
        CollectingSocket cleo = connect("Cleo");
        try {
            cleo.send("{\"type\":\"join\",\"code\":\"ZZZZ\",\"name\":\"Cleo\"}");
            assertThat(cleo.await("error").get("message").asText()).isNotBlank();
        } finally {
            cleo.close();
        }
    }

    @Test
    void rejoinResumesAnInProgressGame() throws Exception {
        seedClips(6);
        CollectingSocket ada = connect("Ada");
        CollectingSocket bob = connect("Bob");
        CollectingSocket adaAgain = null;
        try {
            ada.send("{\"type\":\"create\",\"name\":\"Ada\"}");
            JsonNode welcome = ada.await("welcome");
            String token = welcome.get("reconnectToken").asText();
            String playerId = welcome.get("playerId").asText();
            String code = ada.await("room").get("code").asText();

            bob.send(join(code, "Bob"));
            bob.await("welcome");
            bob.await("room");
            ada.await("room");

            ada.send("{\"type\":\"start\"}");
            ada.await("round");
            bob.await("round");

            ada.close();

            adaAgain = connect("Ada");
            adaAgain.send("{\"type\":\"rejoin\",\"code\":\"" + code + "\",\"token\":\"" + token + "\"}");
            assertThat(adaAgain.await("welcome").get("playerId").asText()).isEqualTo(playerId);
            adaAgain.await("room");
            assertThat(adaAgain.await("round").get("roundIndex").asInt()).isZero();

            adaAgain.send(guess(0, 0, 0));
            bob.send(guess(0, 10, 10));
            assertThat(adaAgain.await("reveal").get("results")).hasSize(2);
            assertThat(bob.await("reveal").get("results")).hasSize(2);
        } finally {
            if (adaAgain != null) {
                adaAgain.close();
            }
            bob.close();
        }
    }

    @Test
    void hostCanRematchAfterGame() throws Exception {
        seedClips(6);
        CollectingSocket ada = connect("Ada");
        CollectingSocket bob = connect("Bob");
        try {
            startGame(ada, bob, "Ada", "Bob");
            int totalRounds = ada.await("round").get("totalRounds").asInt();
            bob.await("round");

            for (int round = 0; round < totalRounds; round++) {
                ada.send(guess(round, 0, 0));
                bob.send(guess(round, 10, 10));
                ada.await("reveal");
                bob.await("reveal");
                ada.send("{\"type\":\"next\"}");
                bob.send("{\"type\":\"next\"}");
                if (round + 1 < totalRounds) {
                    ada.await("round");
                    bob.await("round");
                } else {
                    ada.await("finished");
                    bob.await("finished");
                }
            }

            ada.send("{\"type\":\"rematch\"}");
            ada.await("room");
            assertThat(ada.await("round").get("roundIndex").asInt()).isZero();
            assertThat(bob.await("round").get("roundIndex").asInt()).isZero();
        } finally {
            ada.close();
            bob.close();
        }
    }

    // ---------------------------------------------------------------- helpers

    private String startGame(CollectingSocket host, CollectingSocket guest, String hostName, String guestName)
            throws Exception {
        host.send("{\"type\":\"create\",\"name\":\"" + hostName + "\"}");
        host.await("welcome");
        String code = host.await("room").get("code").asText();
        guest.send(join(code, guestName));
        guest.await("welcome");
        guest.await("room");
        host.await("room");
        host.send("{\"type\":\"start\"}");
        return code;
    }

    private String join(String code, String name) {
        return "{\"type\":\"join\",\"code\":\"" + code + "\",\"name\":\"" + name + "\"}";
    }

    private String guess(int round, double lat, double lon) {
        return "{\"type\":\"guess\",\"roundIndex\":" + round + ",\"lat\":" + lat + ",\"lon\":" + lon + "}";
    }

    private CollectingSocket connect(String name) throws Exception {
        CollectingSocket handler = new CollectingSocket();
        String url = "ws://localhost:" + port + "/ws/game?name=" + name + "&deviceId=dev-" + name;
        handler.session = new StandardWebSocketClient()
                .doHandshake(handler, url)
                .get(8, TimeUnit.SECONDS);
        return handler;
    }

    static class CollectingSocket extends TextWebSocketHandler {

        private final BlockingQueue<JsonNode> queue = new LinkedBlockingQueue<>();
        private final ObjectMapper mapper = new ObjectMapper();
        WebSocketSession session;

        @Override
        protected void handleTextMessage(WebSocketSession session, TextMessage message) throws Exception {
            queue.add(mapper.readTree(message.getPayload()));
        }

        void send(String json) throws IOException {
            session.sendMessage(new TextMessage(json));
        }

        JsonNode await(String type) throws InterruptedException {
            long deadline = System.currentTimeMillis() + 8000;
            while (true) {
                long remaining = deadline - System.currentTimeMillis();
                if (remaining <= 0) {
                    throw new AssertionError("Timed out waiting for message: " + type);
                }
                JsonNode node = queue.poll(remaining, TimeUnit.MILLISECONDS);
                if (node != null && type.equals(node.path("type").asText())) {
                    return node;
                }
            }
        }

        void close() throws IOException {
            if (session != null) {
                session.close();
            }
        }
    }
}
