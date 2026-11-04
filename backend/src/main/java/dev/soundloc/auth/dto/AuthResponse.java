package dev.soundloc.auth.dto;

public record AuthResponse(String token, UserView user) {
}
