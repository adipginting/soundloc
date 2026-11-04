package dev.soundloc.content;

/** One entry in the clip manifest. */
public record ManifestClip(
        String audioFile,
        String title,
        String description,
        Double lat,
        Double lon,
        String placeName,
        String country,
        String author,
        String license,
        String sourceUrl,
        Integer durationSeconds) {
}
