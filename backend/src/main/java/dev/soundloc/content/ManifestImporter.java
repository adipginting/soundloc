package dev.soundloc.content;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.dataformat.yaml.YAMLFactory;

import dev.soundloc.clip.Clip;
import dev.soundloc.clip.ClipRepository;
import dev.soundloc.config.SoundlocProperties;

/**
 * Reads the clip manifest and upserts one {@link Clip} per entry. Enabled with
 * {@code soundloc.importer.enabled=true} (or {@code SOUNDLOC_IMPORT_ENABLED=true}).
 */
@Component
@ConditionalOnProperty(prefix = "soundloc.importer", name = "enabled", havingValue = "true")
public class ManifestImporter implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(ManifestImporter.class);

    private final SoundlocProperties properties;
    private final ClipRepository clipRepository;
    private final ObjectMapper yaml = new ObjectMapper(new YAMLFactory());

    public ManifestImporter(SoundlocProperties properties, ClipRepository clipRepository) {
        this.properties = properties;
        this.clipRepository = clipRepository;
    }

    @Override
    public void run(ApplicationArguments args) throws Exception {
        Path manifestPath = Paths.get(properties.getManifest()).toAbsolutePath().normalize();
        if (!Files.exists(manifestPath)) {
            log.warn("Manifest not found at {} — skipping import.", manifestPath);
            return;
        }

        Path mediaDir = Paths.get(properties.getMediaDir()).toAbsolutePath().normalize();
        ManifestFile manifest = yaml.readValue(manifestPath.toFile(), ManifestFile.class);

        int created = 0;
        int updated = 0;
        int index = 0;
        for (ManifestClip entry : manifest.clipsOrEmpty()) {
            index++;
            validate(entry, index);
            Path audio = mediaDir.resolve(entry.audioFile()).normalize();
            if (!Files.exists(audio)) {
                throw new IllegalStateException("Manifest entry %d references missing audio file: %s"
                        .formatted(index, audio));
            }

            Clip clip = clipRepository.findByAudioFile(entry.audioFile()).orElseGet(Clip::new);
            boolean isNew = clip.getId() == null;
            apply(clip, entry);
            clipRepository.save(clip);
            if (isNew) {
                created++;
            } else {
                updated++;
            }
        }
        log.info("Clip import finished: {} created, {} updated (manifest: {}, media: {}).",
                created, updated, manifestPath, mediaDir);
    }

    private void validate(ManifestClip entry, int index) {
        if (entry.audioFile() == null || entry.audioFile().isBlank()) {
            throw new IllegalArgumentException("Manifest entry %d is missing 'audioFile'".formatted(index));
        }
        if (entry.title() == null || entry.title().isBlank()) {
            throw new IllegalArgumentException("Manifest entry %d is missing 'title'".formatted(index));
        }
        if (entry.lat() == null || entry.lon() == null) {
            throw new IllegalArgumentException("Manifest entry %d is missing 'lat'/'lon'".formatted(index));
        }
        if (entry.lat() < -90 || entry.lat() > 90 || entry.lon() < -180 || entry.lon() > 180) {
            throw new IllegalArgumentException("Manifest entry %d has out-of-range coordinates".formatted(index));
        }
    }

    private void apply(Clip clip, ManifestClip entry) {
        clip.setAudioFile(entry.audioFile());
        clip.setTitle(entry.title());
        clip.setDescription(entry.description());
        clip.setLatitude(entry.lat());
        clip.setLongitude(entry.lon());
        clip.setPlaceName(entry.placeName());
        clip.setCountry(entry.country());
        clip.setAuthor(entry.author());
        clip.setLicense(entry.license());
        clip.setSourceUrl(entry.sourceUrl());
        clip.setDurationSeconds(entry.durationSeconds());
    }
}
