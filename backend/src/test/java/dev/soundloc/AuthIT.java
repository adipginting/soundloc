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

class AuthIT extends IntegrationTestBase {

    @Test
    void registersLogsInAndReadsTheCurrentUser() throws Exception {
        ResponseEntity<String> registered = rest.exchange(
                "/api/auth/register", HttpMethod.POST, json(registerBody("Ada@Example.com", "Ada", "supersecret")),
                String.class);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.OK);
        JsonNode registration = objectMapper.readTree(registered.getBody());
        assertThat(registration.get("user").get("email").asText()).isEqualTo("ada@example.com");
        String token = registration.get("token").asText();

        ResponseEntity<String> me = rest.exchange(
                "/api/auth/me", HttpMethod.GET, new HttpEntity<>(bearer(token)), String.class);
        assertThat(me.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(objectMapper.readTree(me.getBody()).get("displayName").asText()).isEqualTo("Ada");

        ResponseEntity<String> loggedIn = rest.exchange(
                "/api/auth/login", HttpMethod.POST, json(Map.of("email", "ADA@example.com", "password", "supersecret")),
                String.class);
        assertThat(loggedIn.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void rejectsDuplicateRegistration() {
        rest.exchange("/api/auth/register", HttpMethod.POST,
                json(registerBody("ada@example.com", "Ada", "supersecret")), String.class);
        ResponseEntity<String> duplicate = rest.exchange(
                "/api/auth/register", HttpMethod.POST,
                json(registerBody("ada@example.com", "Ada", "supersecret")), String.class);
        assertThat(duplicate.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    void rejectsInvalidInput() {
        ResponseEntity<String> badEmail = rest.exchange(
                "/api/auth/register", HttpMethod.POST, json(registerBody("not-an-email", "Ada", "supersecret")),
                String.class);
        assertThat(badEmail.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        ResponseEntity<String> shortPassword = rest.exchange(
                "/api/auth/register", HttpMethod.POST, json(registerBody("ada@example.com", "Ada", "short")),
                String.class);
        assertThat(shortPassword.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void rejectsWrongPasswordAndMissingTokens() {
        rest.exchange("/api/auth/register", HttpMethod.POST,
                json(registerBody("ada@example.com", "Ada", "supersecret")), String.class);

        ResponseEntity<String> wrong = rest.exchange(
                "/api/auth/login", HttpMethod.POST, json(Map.of("email", "ada@example.com", "password", "wrongpass")),
                String.class);
        assertThat(wrong.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        ResponseEntity<String> anonymous = rest.getForEntity("/api/auth/me", String.class);
        assertThat(anonymous.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    private Map<String, String> registerBody(String email, String displayName, String password) {
        return Map.of("email", email, "displayName", displayName, "password", password);
    }

    private HttpEntity<Map<String, String>> json(Map<String, String> body) {
        return new HttpEntity<>(body, jsonHeaders(null));
    }

    private HttpHeaders bearer(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        return headers;
    }
}
