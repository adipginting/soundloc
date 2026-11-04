package dev.soundloc.common;

import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Accepts structured browser logs (shipped by pino) and writes them to the
 * backend log stream, where they join the OpenTelemetry/logging pipeline.
 */
@RestController
@RequestMapping("/api/telemetry")
public class TelemetryController {

    private static final Logger clientLog = LoggerFactory.getLogger("soundloc.client");

    public record ClientLogRequest(String level, List<Object> messages, Map<String, Object> bindings) {
    }

    @PostMapping("/logs")
    public ResponseEntity<Void> logs(@RequestBody ClientLogRequest request) {
        String level = request.level() == null ? "info" : request.level();
        switch (level) {
            case "error", "fatal" -> clientLog.error("client {} {}", request.messages(), request.bindings());
            case "warn" -> clientLog.warn("client {} {}", request.messages(), request.bindings());
            default -> clientLog.info("client {} {}", request.messages(), request.bindings());
        }
        return ResponseEntity.accepted().build();
    }
}
