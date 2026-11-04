package dev.soundloc.content;

import java.util.List;

/** Root of the clip manifest YAML file. */
public record ManifestFile(List<ManifestClip> clips) {

    public List<ManifestClip> clipsOrEmpty() {
        return clips == null ? List.of() : clips;
    }
}
