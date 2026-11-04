package dev.soundloc.multiplayer;

import java.util.Arrays;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

import dev.soundloc.config.SoundlocProperties;

@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {

    private final GameSocketHandler gameSocketHandler;
    private final AuthHandshakeInterceptor authHandshakeInterceptor;
    private final SoundlocProperties properties;

    public WebSocketConfig(
            GameSocketHandler gameSocketHandler,
            AuthHandshakeInterceptor authHandshakeInterceptor,
            SoundlocProperties properties) {
        this.gameSocketHandler = gameSocketHandler;
        this.authHandshakeInterceptor = authHandshakeInterceptor;
        this.properties = properties;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        String[] origins = Arrays.stream(properties.getCorsOrigins().split(","))
                .map(String::trim)
                .filter(origin -> !origin.isEmpty())
                .toArray(String[]::new);
        registry.addHandler(gameSocketHandler, "/ws/game")
                .addInterceptors(authHandshakeInterceptor)
                .setAllowedOrigins(origins);
    }
}
