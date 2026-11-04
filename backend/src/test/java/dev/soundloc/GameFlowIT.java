package dev.soundloc;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;

class GameFlowIT extends IntegrationTestBase {

    @Test
    void playsAFullClassicGame() throws Exception {
        seedClips(6);

        ResponseEntity<String> created = rest.exchange(
                "/api/games", HttpMethod.POST, new HttpEntity<>(jsonHeaders("dev-1")), String.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.OK);

        JsonNode game = objectMapper.readTree(created.getBody());
        assertThat(game.get("mode").asText()).isEqualTo("CLASSIC");
        assertThat(game.get("rounds")).hasSize(5);
        assertThat(created.getBody()).doesNotContain("latitude").doesNotContain("longitude");

        String sessionId = game.get("sessionId").asText();
        for (int round = 0; round < 5; round++) {
            JsonNode result = guess(sessionId, round, 0.0, 0.0);
            assertThat(result.get("actual").get("lat").isNumber()).isTrue();
            if (round == 4) {
                assertThat(result.get("finished").asBoolean()).isTrue();
            }
        }

        JsonNode summary = objectMapper.readTree(rest.getForObject("/api/games/" + sessionId, String.class));
        assertThat(summary.get("status").asText()).isEqualTo("FINISHED");
        assertThat(summary.get("totalScore").asInt()).isGreaterThanOrEqualTo(0);
        assertThat(summary.get("finishedAt").isNull()).isFalse();
        assertThat(summary.get("rounds")).hasSize(5);
    }

    @Test
    void rejectsGameWhenThereAreNotEnoughClips() {
        seedClips(2);
        ResponseEntity<String> response = rest.exchange(
                "/api/games", HttpMethod.POST, new HttpEntity<>(jsonHeaders("dev-1")), String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    void rejectsADuplicateGuess() throws Exception {
        seedClips(5);
        ResponseEntity<String> created = rest.exchange(
                "/api/games", HttpMethod.POST, new HttpEntity<>(jsonHeaders("dev-1")), String.class);
        String sessionId = objectMapper.readTree(created.getBody()).get("sessionId").asText();

        assertThat(guessResponse(sessionId, 0, 1.0, 1.0).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(guessResponse(sessionId, 0, 2.0, 2.0).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
    }

    private JsonNode guess(String sessionId, int round, double lat, double lon) throws Exception {
        ResponseEntity<String> response = guessResponse(sessionId, round, lat, lon);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return objectMapper.readTree(response.getBody());
    }

    private ResponseEntity<String> guessResponse(String sessionId, int round, double lat, double lon) {
        String path = "/api/games/" + sessionId + "/rounds/" + round + "/guess";
        return rest.exchange(path, HttpMethod.POST, new HttpEntity<>(Map.of("lat", lat, "lon", lon), jsonHeaders(null)),
                String.class);
    }
}
