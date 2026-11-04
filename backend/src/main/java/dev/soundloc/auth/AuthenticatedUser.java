package dev.soundloc.auth;

import java.util.UUID;

/** Principal attached to authenticated requests. */
public record AuthenticatedUser(UUID id, String email, String displayName) {
}
