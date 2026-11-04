package dev.soundloc.game;

import org.springframework.stereotype.Component;

import dev.soundloc.clip.Clip;
import dev.soundloc.game.dto.Attribution;
import dev.soundloc.game.dto.ClipAudio;
import dev.soundloc.game.dto.RevealLocation;

/** Maps a clip into the shapes clients are allowed to see. */
@Component
public class ClipViewMapper {

    public ClipAudio toAudio(Clip clip) {
        return new ClipAudio(
                clip.getId(),
                clip.getTitle(),
                clip.getDescription(),
                "/media/" + clip.getAudioFile(),
                clip.getDurationSeconds(),
                attribution(clip));
    }

    public Attribution attribution(Clip clip) {
        return new Attribution(clip.getAuthor(), clip.getLicense(), clip.getSourceUrl());
    }

    public RevealLocation reveal(Clip clip) {
        return new RevealLocation(clip.getLatitude(), clip.getLongitude(), clip.getPlaceName(), clip.getCountry());
    }
}
