package dev.soundloc.game;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

public interface RoundRepository extends JpaRepository<Round, UUID> {

    List<Round> findBySessionIdOrderByRoundIndex(UUID sessionId);

    Optional<Round> findBySessionIdAndRoundIndex(UUID sessionId, int roundIndex);
}
