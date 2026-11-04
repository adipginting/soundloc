package dev.soundloc;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;

class ProfileIT extends IntegrationTestBase {

    @Test
    void returnsStatsAndRecentGamesForTheSignedInAccount() throws Exception {
        seedClips(6);
        String token = register("Ada", "ada@example.com");
        String sessionId = createGame(token);
        for (int round = 0; round < 5; round++) {
            guess(token, sessionId, round);
        }

        ResponseEntity<String> response = rest.exchange(
                "/api/me", HttpMethod.GET, new HttpEntity<>(bearer(token)), String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);

        JsonNode profile = objectMapper.readTree(response.getBody());
        assertThat(profile.get("displayName").asText()).isEqualTo("Ada");
        assertThat(profile.get("gamesPlayed").asInt()).isEqualTo(1);
        assertThat(profile.get("recentGames")).hasSize(1);
        assertThat(profile.get("recentGames").get(0).get("mode").asText()).isEqualTo("CLASSIC");
        assertThat(profile.get("bestScore").asInt()).isGreaterThanOrEqualTo(0);
    }

    @Test
    void requiresAuthentication() {
        assertThat(rest.getForEntity("/api/me", String.class).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    private String register(String displayName, String email) throws Exception {
        ResponseEntity<String> response = rest.exchange(
                "/api/auth/register", HttpMethod.POST,
                new HttpEntity<>(Map.of("email", email, "displayName", displayName, "password", "supersecret"),
                        jsonHeaders(null)),
                String.class);
        return objectMapper.readTree(response.getBody()).get("token").asText();
    }

    private String createGame(String token) throws Exception {
        HttpHeaders headers = jsonHeaders("dev-profile");
        headers.setBearerAuth(token);
        ResponseEntity<String> response = rest.exchange(
                "/api/games", HttpMethod.POST, new HttpEntity<>(headers), String.class);
        return objectMapper.readTree(response.getBody()).get("sessionId").asText();
    }

    private void guess(String token, String sessionId, int round) {
        HttpHeaders headers = jsonHeaders(null);
        headers.setBearerAuth(token);
        rest.exchange(
                "/api/games/" + sessionId + "/rounds/" + round + "/guess",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("lat", 0.0, "lon", 0.0), headers),
                String.class);
    }

    private HttpHeaders bearer(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        return headers;
    }
}
