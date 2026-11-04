package dev.soundloc;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;

class DailyChallengeIT extends IntegrationTestBase {

    @Test
    void sharesTheSameSeedAndIsIdempotentPerDevice() throws Exception {
        seedClips(6);

        JsonNode first = daily("device-a");
        JsonNode second = daily("device-a");
        JsonNode other = daily("device-b");

        assertThat(first.get("mode").asText()).isEqualTo("DAILY");
        assertThat(first.get("rounds")).hasSize(5);
        assertThat(first.get("sessionId").asText()).isEqualTo(second.get("sessionId").asText());
        assertThat(first.get("sessionId").asText()).isNotEqualTo(other.get("sessionId").asText());
        assertThat(clipIds(first)).isEqualTo(clipIds(other));
    }

    @Test
    void finishedDailyGamesAppearOnTheLeaderboard() throws Exception {
        seedClips(6);
        JsonNode daily = daily("device-a");
        String sessionId = daily.get("sessionId").asText();

        for (int round = 0; round < 5; round++) {
            rest.exchange(
                    "/api/games/" + sessionId + "/rounds/" + round + "/guess",
                    HttpMethod.POST,
                    new HttpEntity<>(Map.of("lat", 0.0, "lon", 0.0), jsonHeaders(null)),
                    String.class);
        }

        ResponseEntity<String> response = rest.getForEntity("/api/daily/leaderboard", String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        JsonNode leaderboard = objectMapper.readTree(response.getBody());
        assertThat(leaderboard.get("entries")).isNotEmpty();
        assertThat(leaderboard.get("entries").get(0).get("totalScore").asInt()).isGreaterThanOrEqualTo(0);
    }

    private JsonNode daily(String deviceId) throws Exception {
        ResponseEntity<String> response = rest.exchange(
                "/api/daily", HttpMethod.POST, new HttpEntity<>(jsonHeaders(deviceId)), String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return objectMapper.readTree(response.getBody());
    }

    private List<String> clipIds(JsonNode game) {
        List<String> ids = new ArrayList<>();
        game.get("rounds").forEach(round -> ids.add(round.get("clip").get("id").asText()));
        return ids;
    }
}
