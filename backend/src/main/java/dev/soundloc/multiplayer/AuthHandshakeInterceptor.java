package dev.soundloc.multiplayer;

import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Component;
import org.springframework.util.MultiValueMap;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;
import org.springframework.web.util.UriComponentsBuilder;

import dev.soundloc.auth.JwtService;
import dev.soundloc.user.UserRepository;
import io.jsonwebtoken.JwtException;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;

/**
 * Resolves the optional {@code token}/{@code name}/{@code deviceId} query
 * parameters of the WebSocket handshake into session attributes. Browsers cannot
 * set headers on a WebSocket, so the token travels in the query string.
 */
@Component
public class AuthHandshakeInterceptor implements HandshakeInterceptor {

    private final JwtService jwtService;
    private final UserRepository userRepository;

    public AuthHandshakeInterceptor(JwtService jwtService, UserRepository userRepository) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
    }

    @Override
    public boolean beforeHandshake(
            ServerHttpRequest request,
            ServerHttpResponse response,
            WebSocketHandler wsHandler,
            Map<String, Object> attributes) {
        MultiValueMap<String, String> params = UriComponentsBuilder.fromUri(request.getURI())
                .build()
                .getQueryParams();

        String requestedName = params.getFirst("name");
        attributes.put("name", sanitize(requestedName));

        String deviceId = params.getFirst("deviceId");
        attributes.put("deviceId", deviceId == null ? "" : deviceId);

        String token = params.getFirst("token");
        if (token != null && !token.isBlank()) {
            try {
                UUID userId = jwtService.extractUserId(token);
                userRepository.findById(userId).ifPresent(user -> {
                    attributes.put("userId", user.getId());
                    attributes.put("name", user.getDisplayName());
                });
            } catch (JwtException | IllegalArgumentException ignored) {
                // Anonymous connection; fall through with the query-string name.
            }
        }
        return true;
    }

    @Override
    public void afterHandshake(
            ServerHttpRequest request,
            ServerHttpResponse response,
            WebSocketHandler wsHandler,
            Exception exception) {
        // Nothing to do.
    }

    private String sanitize(String value) {
        if (value == null || value.isBlank()) {
            return "Player";
        }
        String cleaned = value.trim().replaceAll("\\p{Cntrl}", "");
        return cleaned.length() > 30 ? cleaned.substring(0, 30) : cleaned;
    }
}
