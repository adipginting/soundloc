package dev.soundloc.auth.dto;

import java.util.UUID;

import dev.soundloc.user.User;

public record UserView(UUID id, String email, String displayName) {

    public static UserView from(User user) {
        return new UserView(user.getId(), user.getEmail(), user.getDisplayName());
    }
}
