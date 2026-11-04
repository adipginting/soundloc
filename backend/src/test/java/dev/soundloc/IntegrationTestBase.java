package dev.soundloc;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;

import com.fasterxml.jackson.databind.ObjectMapper;

import dev.soundloc.clip.Clip;
import dev.soundloc.clip.ClipRepository;
import dev.soundloc.game.GameSessionRepository;
import dev.soundloc.game.RoundRepository;
import dev.soundloc.user.UserRepository;

/**
 * Boots the full application against a real PostgreSQL container. Named *IT so
 * it runs under the failsafe plugin ({@code mvn verify}) and not on plain {@code package}.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
public abstract class IntegrationTestBase {

    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    static final Path MEDIA_DIR;

    static {
        POSTGRES.start();
        try {
            MEDIA_DIR = Files.createTempDirectory("soundloc-it-media");
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("soundloc.media-dir", () -> MEDIA_DIR.toString());
        registry.add("soundloc.security.jwt-secret", () -> "integration-test-secret-that-is-long-enough-1234567890");
        registry.add("soundloc.dev-seed.enabled", () -> false);
        registry.add("soundloc.importer.enabled", () -> false);
        registry.add("management.tracing.enabled", () -> false);
        registry.add("management.otlp.metrics.export.enabled", () -> false);
    }

    @Autowired
    protected TestRestTemplate rest;

    @Autowired
    protected ObjectMapper objectMapper;

    @Autowired
    protected ClipRepository clipRepository;

    @Autowired
    protected GameSessionRepository sessionRepository;

    @Autowired
    protected RoundRepository roundRepository;

    @Autowired
    protected UserRepository userRepository;

    @BeforeEach
    void resetData() {
        roundRepository.deleteAll();
        sessionRepository.deleteAll();
        clipRepository.deleteAll();
        userRepository.deleteAll();
    }

    protected List<Clip> seedClips(int count) {
        List<Clip> created = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            Clip clip = new Clip();
            clip.setTitle("Clip " + i);
            clip.setAudioFile("it-" + i + ".wav");
            clip.setLatitude(-60 + i * 30);
            clip.setLongitude(-150 + i * 60);
            clip.setPlaceName("Place " + i);
            clip.setCountry("Country " + i);
            clip.setAuthor("Author " + i);
            clip.setLicense("CC0 1.0");
            clip.setDurationSeconds(15);
            created.add(clipRepository.save(clip));
        }
        return created;
    }

    protected HttpHeaders jsonHeaders(String deviceId) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (deviceId != null) {
            headers.set("X-Device-Id", deviceId);
        }
        return headers;
    }
}
