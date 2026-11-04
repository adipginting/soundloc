package dev.soundloc.user.dto;

import java.util.List;

public record ProfileView(
        String displayName,
        String email,
        int gamesPlayed,
        int bestScore,
        double averageScore,
        List<ProfileGame> recentGames) {
}
