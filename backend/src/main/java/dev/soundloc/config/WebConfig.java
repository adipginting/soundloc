package dev.soundloc.config;

import java.nio.file.Path;
import java.nio.file.Paths;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final SoundlocProperties properties;

    public WebConfig(SoundlocProperties properties) {
        this.properties = properties;
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/media/**")
                .addResourceLocations(toFileLocation(properties.getMediaDir()))
                .setCachePeriod(3600);

        String tilesDir = properties.getMap().getTilesDir();
        if (tilesDir != null && !tilesDir.isBlank()) {
            registry.addResourceHandler("/tiles/**")
                    .addResourceLocations(toFileLocation(tilesDir))
                    .setCachePeriod(86400);
        }
    }

    private String toFileLocation(String dir) {
        Path path = Paths.get(dir).toAbsolutePath().normalize();
        String uri = path.toUri().toString();
        return uri.endsWith("/") ? uri : uri + "/";
    }
}
