package dev.soundloc.game.dto;

import java.util.UUID;

/**
 * Everything a player is allowed to know about a clip before guessing.
 * Deliberately contains no coordinates.
 */
public record ClipAudio(
        UUID id,
        String title,
        String description,
        String audioUrl,
        Integer durationSeconds,
        Attribution attribution) {
}
