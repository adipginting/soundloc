package dev.soundloc;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

class TelemetryIT extends IntegrationTestBase {

    @Test
    void acceptsBrowserLogs() {
        Map<String, Object> body = Map.of(
                "level", "warn",
                "messages", List.of("api request failed"),
                "bindings", Map.of("path", "/api/games", "status", 500));
        ResponseEntity<Void> response = rest.exchange(
                "/api/telemetry/logs", HttpMethod.POST, new HttpEntity<>(body, jsonHeaders(null)), Void.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.ACCEPTED);
    }
}
