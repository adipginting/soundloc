package dev.soundloc.game;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Random;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import dev.soundloc.clip.Clip;
import dev.soundloc.clip.ClipRepository;
import dev.soundloc.config.SoundlocProperties;
import dev.soundloc.game.dto.AllTimeLeaderboardEntry;
import dev.soundloc.game.dto.AllTimeLeaderboardView;
import dev.soundloc.game.dto.DailyLeaderboardEntry;
import dev.soundloc.game.dto.DailyLeaderboardView;
import dev.soundloc.game.dto.GameSummaryView;
import dev.soundloc.game.dto.GameView;
import dev.soundloc.game.dto.GuessResultView;
import dev.soundloc.game.dto.RoundPrompt;
import dev.soundloc.game.dto.RoundResult;
import dev.soundloc.geo.Geo;
import dev.soundloc.user.User;
import dev.soundloc.user.UserRepository;

@Service
public class GameService {

    private static final int LEADERBOARD_LIMIT = 50;

    private final ClipRepository clipRepository;
    private final GameSessionRepository sessionRepository;
    private final RoundRepository roundRepository;
    private final UserRepository userRepository;
    private final ClipViewMapper clipViewMapper;
    private final SoundlocProperties properties;
    private final Random random = new Random();

    public GameService(
            ClipRepository clipRepository,
            GameSessionRepository sessionRepository,
            RoundRepository roundRepository,
            UserRepository userRepository,
            ClipViewMapper clipViewMapper,
            SoundlocProperties properties) {
        this.clipRepository = clipRepository;
        this.sessionRepository = sessionRepository;
        this.roundRepository = roundRepository;
        this.userRepository = userRepository;
        this.clipViewMapper = clipViewMapper;
        this.properties = properties;
    }

    // ---------------------------------------------------------------- classic

    @Transactional
    public GameView createGame(String deviceId, UUID userId) {
        int roundsPerGame = properties.getRoundsPerGame();
        List<Clip> clips = selectRandomClips(roundsPerGame);
        GameSession session = newSession(GameMode.CLASSIC, deviceId, userId, null);
        List<Round> rounds = createRounds(session, clips);
        return toView(session, rounds);
    }

    // ------------------------------------------------------------------ daily

    /**
     * Today's shared challenge. The clip selection is seeded by the UTC date, so
     * every player gets the same recordings; each account (or device) may play it once.
     */
    @Transactional
    public GameView getOrCreateDaily(String deviceId, UUID userId) {
        LocalDate date = currentUtcDate();

        Optional<GameSession> existing = Optional.empty();
        if (userId != null) {
            existing = sessionRepository.findByModeAndDailyDateAndUserId(GameMode.DAILY, date, userId);
        }
        if (existing.isEmpty() && deviceId != null && !deviceId.isBlank()) {
            existing = sessionRepository.findByModeAndDailyDateAndDeviceId(GameMode.DAILY, date, deviceId);
        }
        if (existing.isPresent()) {
            GameSession session = existing.get();
            return toView(session, roundRepository.findBySessionIdOrderByRoundIndex(session.getId()));
        }

        int roundsPerGame = properties.getRoundsPerGame();
        List<Clip> clips = selectDailyClips(date, roundsPerGame);
        GameSession session = newSession(GameMode.DAILY, deviceId, userId, date);
        List<Round> rounds = createRounds(session, clips);
        return toView(session, rounds);
    }

    @Transactional(readOnly = true)
    public DailyLeaderboardView dailyLeaderboard() {
        LocalDate date = currentUtcDate();
        List<GameSession> top = sessionRepository
                .findTop50ByModeAndDailyDateAndStatusOrderByTotalScoreDesc(GameMode.DAILY, date, GameStatus.FINISHED);
        Map<UUID, User> users = loadUsers(top.stream().map(GameSession::getUserId).toList());

        List<DailyLeaderboardEntry> entries = new ArrayList<>(top.size());
        int rank = 1;
        for (GameSession session : top) {
            User user = session.getUserId() == null ? null : users.get(session.getUserId());
            String player = user != null ? user.getDisplayName() : playerLabel(session.getDeviceId());
            entries.add(new DailyLeaderboardEntry(rank++, player, session.getTotalScore(), session.getFinishedAt()));
        }
        return new DailyLeaderboardView(date, entries);
    }

    @Transactional(readOnly = true)
    public AllTimeLeaderboardView allTimeLeaderboard() {
        List<GameSessionRepository.UserBestScore> best = sessionRepository.findBestScores(LEADERBOARD_LIMIT);
        Map<UUID, User> users = loadUsers(
                best.stream().map(GameSessionRepository.UserBestScore::getUserId).toList());

        List<AllTimeLeaderboardEntry> entries = new ArrayList<>();
        int rank = 1;
        for (GameSessionRepository.UserBestScore score : best) {
            User user = users.get(score.getUserId());
            if (user == null) {
                continue;
            }
            entries.add(new AllTimeLeaderboardEntry(
                    rank++, user.getDisplayName(), score.getBestScore() == null ? 0 : score.getBestScore()));
        }
        return new AllTimeLeaderboardView(entries);
    }

    // ------------------------------------------------------------------ shared

    @Transactional
    public GuessResultView submitGuess(UUID sessionId, int roundIndex, double lat, double lon) {
        GameSession session = sessionRepository.findById(sessionId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown game session"));
        Round round = roundRepository.findBySessionIdAndRoundIndex(sessionId, roundIndex)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown round"));
        if (round.getAnsweredAt() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This round has already been answered");
        }

        Clip clip = round.getClip();
        double distanceKm = Geo.haversineKm(lat, lon, clip.getLatitude(), clip.getLongitude());
        int score = Scoring.score(distanceKm, properties.getMaxRoundPoints(), properties.getScoreScaleKm());

        round.setGuessLat(lat);
        round.setGuessLon(lon);
        round.setDistanceKm(distanceKm);
        round.setScore(score);
        round.setAnsweredAt(Instant.now());
        roundRepository.save(round);

        List<Round> allRounds = roundRepository.findBySessionIdOrderByRoundIndex(sessionId);
        int totalScore = allRounds.stream().mapToInt(r -> r.getScore() == null ? 0 : r.getScore()).sum();
        boolean finished = allRounds.stream().allMatch(r -> r.getAnsweredAt() != null);

        session.setTotalScore(totalScore);
        if (finished && session.getStatus() != GameStatus.FINISHED) {
            session.setStatus(GameStatus.FINISHED);
            session.setFinishedAt(Instant.now());
        }
        sessionRepository.save(session);

        return new GuessResultView(
                roundIndex,
                distanceKm,
                score,
                totalScore,
                finished,
                clipViewMapper.reveal(clip),
                clipViewMapper.attribution(clip));
    }

    @Transactional(readOnly = true)
    public GameSummaryView getSummary(UUID sessionId) {
        GameSession session = sessionRepository.findById(sessionId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown game session"));
        List<Round> rounds = roundRepository.findBySessionIdOrderByRoundIndex(sessionId);
        List<RoundResult> results = rounds.stream().map(round -> {
            boolean answered = round.getAnsweredAt() != null;
            Clip clip = round.getClip();
            return new RoundResult(
                    round.getRoundIndex(),
                    clip.getTitle(),
                    answered,
                    round.getGuessLat(),
                    round.getGuessLon(),
                    round.getDistanceKm(),
                    round.getScore(),
                    answered ? clipViewMapper.reveal(clip) : null);
        }).toList();
        return new GameSummaryView(
                session.getId(),
                session.getMode().name(),
                session.getStatus().name(),
                session.getTotalScore(),
                rounds.size(),
                properties.getMaxRoundPoints(),
                session.getFinishedAt(),
                results);
    }

    // --------------------------------------------------------------- internals

    private List<Clip> selectRandomClips(int count) {
        List<Clip> pool = new ArrayList<>(clipRepository.findAll());
        requireEnough(pool, count);
        Collections.shuffle(pool, random);
        return List.copyOf(pool.subList(0, count));
    }

    private List<Clip> selectDailyClips(LocalDate date, int count) {
        List<Clip> pool = new ArrayList<>(clipRepository.findAll(Sort.by("id")));
        requireEnough(pool, count);
        Collections.shuffle(pool, new Random(date.toEpochDay()));
        return List.copyOf(pool.subList(0, count));
    }

    private void requireEnough(List<Clip> pool, int count) {
        if (pool.size() < count) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Not enough clips to start a game: need %d but only %d available"
                            .formatted(count, pool.size()));
        }
    }

    private GameSession newSession(GameMode mode, String deviceId, UUID userId, LocalDate dailyDate) {
        GameSession session = new GameSession();
        session.setMode(mode);
        session.setDeviceId(deviceId);
        session.setUserId(userId);
        session.setDailyDate(dailyDate);
        session.setStatus(GameStatus.IN_PROGRESS);
        return sessionRepository.save(session);
    }

    private List<Round> createRounds(GameSession session, List<Clip> clips) {
        List<Round> rounds = new ArrayList<>(clips.size());
        for (int i = 0; i < clips.size(); i++) {
            Round round = new Round();
            round.setSession(session);
            round.setClip(clips.get(i));
            round.setRoundIndex(i);
            rounds.add(roundRepository.save(round));
        }
        return rounds;
    }

    private GameView toView(GameSession session, List<Round> rounds) {
        List<RoundPrompt> prompts = rounds.stream()
                .map(round -> new RoundPrompt(round.getRoundIndex(), clipViewMapper.toAudio(round.getClip())))
                .toList();
        return new GameView(
                session.getId(),
                session.getMode().name(),
                rounds.size(),
                properties.getMaxRoundPoints(),
                prompts);
    }

    private Map<UUID, User> loadUsers(List<UUID> ids) {
        List<UUID> nonNull = ids.stream().filter(Objects::nonNull).distinct().toList();
        if (nonNull.isEmpty()) {
            return Map.of();
        }
        return userRepository.findAllById(nonNull).stream()
                .collect(Collectors.toMap(User::getId, user -> user));
    }

    private LocalDate currentUtcDate() {
        return LocalDate.now(ZoneOffset.UTC);
    }

    private String playerLabel(String deviceId) {
        if (deviceId == null || deviceId.isBlank()) {
            return "Anonymous";
        }
        int hash = Math.abs(deviceId.hashCode());
        return "Listener %04X".formatted(hash % 0xFFFF);
    }
}
