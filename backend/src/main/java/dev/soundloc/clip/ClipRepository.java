package dev.soundloc.clip;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

public interface ClipRepository extends JpaRepository<Clip, UUID> {

    Optional<Clip> findByAudioFile(String audioFile);
}
