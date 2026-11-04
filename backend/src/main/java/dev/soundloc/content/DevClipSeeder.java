package dev.soundloc.content;

import java.io.BufferedOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.Random;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import dev.soundloc.clip.Clip;
import dev.soundloc.clip.ClipRepository;
import dev.soundloc.config.SoundlocProperties;

/**
 * Generates short synthetic WAV ambiences and seeds one clip per file, so a
 * fresh checkout is immediately playable. These are deliberately abstract
 * soundscapes, not real recordings — for development and demos only.
 *
 * Enable with {@code soundloc.dev-seed.enabled=true} (or {@code SOUNDLOC_DEV_SEED=true}).
 */
@Component
@ConditionalOnProperty(prefix = "soundloc.dev-seed", name = "enabled", havingValue = "true")
public class DevClipSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DevClipSeeder.class);
    private static final int SAMPLE_RATE = 22050;
    private static final String AUTHOR = "SoundLoc dev generator";
    private static final String LICENSE = "CC0 1.0";

    private record Seed(
            String file,
            String title,
            String description,
            double lat,
            double lon,
            String place,
            String country,
            int seconds,
            double baseFreq,
            double modFreq,
            double noise) {
    }

    private static final List<Seed> SEEDS = List.of(
            new Seed("dev-01-lofoten.wav", "Coastal wind over a rocky shore",
                    "Steady wind, breaking waves and distant calls.", 68.15, 13.61, "Lofoten", "Norway", 14, 92, 0.11, 0.85),
            new Seed("dev-02-bangkok.wav", "Bustling street market",
                    "Vendors calling over crowd noise and scooters.", 13.75, 100.50, "Bangkok", "Thailand", 14, 210, 0.9, 0.6),
            new Seed("dev-03-amazon.wav", "Dawn chorus in the rainforest",
                    "Dense insects and birds under a light drizzle.", -3.47, -62.27, "Amazonas", "Brazil", 14, 430, 2.3, 0.5),
            new Seed("dev-04-calais.wav", "Harbour bells", "Bells and gulls over a working port.", 51.05, 1.85, "Calais", "France", 14, 330, 0.35, 0.4),
            new Seed("dev-05-sahara.wav", "Desert wind", "A low, dry drone and shifting sand.", 23.42, 25.00, "Western Desert", "Egypt", 14, 60, 0.07, 0.9),
            new Seed("dev-06-tokyo.wav", "City crossing at night", "Rain on pavement and a distant train.", 35.68, 139.69, "Tokyo", "Japan", 14, 150, 1.7, 0.7),
            new Seed("dev-07-patagonia.wav", "Patagonian gusts", "Sharp wind across open steppe.", -50.00, -73.00, "Patagonia", "Argentina", 14, 78, 0.19, 0.95),
            new Seed("dev-08-reykjavik.wav", "Geothermal vent", "Low rumble, hissing steam and wind.", 64.13, -21.90, "Reykjavík", "Iceland", 14, 120, 0.05, 0.8));

    private final SoundlocProperties properties;
    private final ClipRepository clipRepository;

    public DevClipSeeder(SoundlocProperties properties, ClipRepository clipRepository) {
        this.properties = properties;
        this.clipRepository = clipRepository;
    }

    @Override
    public void run(ApplicationArguments args) throws IOException {
        Path mediaDir = Paths.get(properties.getMediaDir()).toAbsolutePath().normalize();
        Files.createDirectories(mediaDir);

        int filesCreated = 0;
        int clipsCreated = 0;
        for (Seed seed : SEEDS) {
            Path file = mediaDir.resolve(seed.file());
            if (!Files.exists(file)) {
                writeWav(file, synthesize(seed));
                filesCreated++;
            }

            Clip clip = clipRepository.findByAudioFile(seed.file()).orElseGet(Clip::new);
            boolean isNew = clip.getId() == null;
            apply(clip, seed);
            clipRepository.save(clip);
            if (isNew) {
                clipsCreated++;
            }
        }
        log.info("Dev seed ready: {} WAV files generated, {} clips created ({} total) in {}.",
                filesCreated, clipsCreated, SEEDS.size(), mediaDir);
    }

    private void apply(Clip clip, Seed seed) {
        clip.setAudioFile(seed.file());
        clip.setTitle(seed.title());
        clip.setDescription(seed.description());
        clip.setLatitude(seed.lat());
        clip.setLongitude(seed.lon());
        clip.setPlaceName(seed.place());
        clip.setCountry(seed.country());
        clip.setAuthor(AUTHOR);
        clip.setLicense(LICENSE);
        clip.setDurationSeconds(seed.seconds());
    }

    // ------------------------------------------------------------ synthesis

    private byte[] synthesize(Seed seed) {
        int totalSamples = SAMPLE_RATE * seed.seconds();
        byte[] pcm = new byte[totalSamples * 2];
        Random randomness = new Random(seed.file().hashCode());
        double lowpass = 0;
        double phase = 0;

        for (int i = 0; i < totalSamples; i++) {
            double t = (double) i / SAMPLE_RATE;
            double white = randomness.nextDouble() * 2 - 1;
            lowpass += 0.02 * (white - lowpass);

            double modulation = 0.62 + 0.38 * Math.sin(2 * Math.PI * seed.modFreq() * t + 1.7);
            phase += 2 * Math.PI * (seed.baseFreq() + 10 * Math.sin(2 * Math.PI * seed.modFreq() * 0.5 * t)) / SAMPLE_RATE;
            double tone = Math.sin(phase) * 0.35 + Math.sin(phase * 1.5) * 0.12;

            double value = Math.tanh((lowpass * seed.noise() + tone) * modulation * 0.7);
            short sample = (short) (value * Short.MAX_VALUE * 0.55);
            pcm[i * 2] = (byte) (sample & 0xFF);
            pcm[i * 2 + 1] = (byte) ((sample >> 8) & 0xFF);
        }
        return pcm;
    }

    private void writeWav(Path target, byte[] pcm) throws IOException {
        int byteRate = SAMPLE_RATE * 2;
        try (OutputStream out = new BufferedOutputStream(Files.newOutputStream(target))) {
            out.write(ascii("RIFF"));
            out.write(littleEndianInt(36 + pcm.length));
            out.write(ascii("WAVE"));
            out.write(ascii("fmt "));
            out.write(littleEndianInt(16));
            out.write(littleEndianShort((short) 1));   // PCM
            out.write(littleEndianShort((short) 1));   // mono
            out.write(littleEndianInt(SAMPLE_RATE));
            out.write(littleEndianInt(byteRate));
            out.write(littleEndianShort((short) 2));   // block align
            out.write(littleEndianShort((short) 16));  // bits per sample
            out.write(ascii("data"));
            out.write(littleEndianInt(pcm.length));
            out.write(pcm);
        }
    }

    private byte[] ascii(String value) {
        return value.getBytes(java.nio.charset.StandardCharsets.US_ASCII);
    }

    private byte[] littleEndianInt(int value) {
        return new byte[] {
                (byte) (value & 0xFF),
                (byte) ((value >> 8) & 0xFF),
                (byte) ((value >> 16) & 0xFF),
                (byte) ((value >> 24) & 0xFF),
        };
    }

    private byte[] littleEndianShort(short value) {
        return new byte[] {
                (byte) (value & 0xFF),
                (byte) ((value >> 8) & 0xFF),
        };
    }
}
