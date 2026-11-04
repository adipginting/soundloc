package dev.soundloc.common;

import java.nio.file.Files;
import java.nio.file.Paths;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.soundloc.config.SoundlocProperties;

@RestController
@RequestMapping("/api/config")
public class ConfigController {

    private static final String DEFAULT_TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
    private static final String DEFAULT_ATTRIBUTION = "&copy; OpenStreetMap contributors";

    private final SoundlocProperties properties;

    public ConfigController(SoundlocProperties properties) {
        this.properties = properties;
    }

    @GetMapping
    public AppConfig config() {
        SoundlocProperties.MapSettings map = properties.getMap();
        boolean localTiles = map.getTilesDir() != null
                && !map.getTilesDir().isBlank()
                && Files.isDirectory(Paths.get(map.getTilesDir()));
        String tileUrl = isBlank(map.getTileUrl()) ? DEFAULT_TILE_URL : map.getTileUrl();
        String attribution = isBlank(map.getAttribution()) ? DEFAULT_ATTRIBUTION : map.getAttribution();
        return new AppConfig(
                tileUrl,
                attribution,
                map.getMaxZoom(),
                localTiles,
                properties.getRoundsPerGame(),
                properties.getMaxRoundPoints());
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
