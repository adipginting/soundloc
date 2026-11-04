package dev.soundloc.game;

import java.time.Instant;
import java.util.UUID;

import dev.soundloc.clip.Clip;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "rounds")
public class Round {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "session_id", nullable = false)
    private GameSession session;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "clip_id", nullable = false)
    private Clip clip;

    @Column(name = "round_index", nullable = false)
    private int roundIndex;

    @Column(name = "guess_lat")
    private Double guessLat;

    @Column(name = "guess_lon")
    private Double guessLon;

    @Column(name = "distance_km")
    private Double distanceKm;

    private Integer score;

    @Column(name = "answered_at")
    private Instant answeredAt;

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public GameSession getSession() {
        return session;
    }

    public void setSession(GameSession session) {
        this.session = session;
    }

    public Clip getClip() {
        return clip;
    }

    public void setClip(Clip clip) {
        this.clip = clip;
    }

    public int getRoundIndex() {
        return roundIndex;
    }

    public void setRoundIndex(int roundIndex) {
        this.roundIndex = roundIndex;
    }

    public Double getGuessLat() {
        return guessLat;
    }

    public void setGuessLat(Double guessLat) {
        this.guessLat = guessLat;
    }

    public Double getGuessLon() {
        return guessLon;
    }

    public void setGuessLon(Double guessLon) {
        this.guessLon = guessLon;
    }

    public Double getDistanceKm() {
        return distanceKm;
    }

    public void setDistanceKm(Double distanceKm) {
        this.distanceKm = distanceKm;
    }

    public Integer getScore() {
        return score;
    }

    public void setScore(Integer score) {
        this.score = score;
    }

    public Instant getAnsweredAt() {
        return answeredAt;
    }

    public void setAnsweredAt(Instant answeredAt) {
        this.answeredAt = answeredAt;
    }
}
