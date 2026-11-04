package dev.soundloc.multiplayer;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** An inbound WebSocket message. Unknown fields are ignored. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record ClientMessage(
        String type,
        String code,
        String name,
        String token,
        Integer roundIndex,
        Double lat,
        Double lon) {
}
