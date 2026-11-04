<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import type { LatLon } from '@/api/types'
import AppHeader from '@/components/AppHeader.vue'
import AudioPlayer from '@/components/AudioPlayer.vue'
import MapPanel, { type MapMarker } from '@/components/MapPanel.vue'
import { useAuthStore } from '@/stores/auth'
import { useMultiplayerStore } from '@/stores/multiplayer'
import { formatCoords, formatDistance, formatNumber } from '@/utils/format'

const PALETTE = ['#f59e0b', '#22d3ee', '#a78bfa', '#f472b6']

const router = useRouter()
const auth = useAuthStore()
const game = useMultiplayerStore()

const name = ref(auth.user?.displayName ?? 'Player')
const code = ref('')
const pendingGuess = ref<LatLon | null>(null)

const roundLabel = computed(() =>
  game.phase === 'playing' || game.phase === 'revealing'
    ? `Round ${game.roundIndex + 1} / ${game.totalRounds}`
    : '',
)
const scoreLabel = computed(() => (game.myTotal > 0 ? `${formatNumber(game.myTotal)} pts` : ''))

const markers = computed<MapMarker[]>(() => {
  if (!game.actual) return []
  const list: MapMarker[] = [{ lat: game.actual.lat, lon: game.actual.lon, color: '#34d399', label: 'Actual' }]
  game.results.forEach((result) => {
    list.push({
      lat: result.guessLat,
      lon: result.guessLon,
      color: colorFor(result.playerId),
      label: result.name,
    })
  })
  return list
})

function colorFor(playerId: string): string {
  const index = game.players.findIndex((player) => player.playerId === playerId)
  return PALETTE[(index < 0 ? 0 : index) % PALETTE.length]
}

function onPick(value: LatLon) {
  pendingGuess.value = value
}

function submit() {
  if (pendingGuess.value) {
    game.submitGuess(pendingGuess.value.lat, pendingGuess.value.lon)
  }
}

function playAgain() {
  game.leave()
}

function leaveAndHome() {
  game.leave()
  void router.push('/')
}

watch(
  () => game.roundIndex,
  () => {
    pendingGuess.value = null
  },
)
</script>

<template>
  <div class="screen">
    <AppHeader :round-label="roundLabel" :score-label="scoreLabel">
      <template #right>
        <button v-if="game.phase !== 'idle'" class="link" type="button" @click="game.leave()">Leave</button>
      </template>
    </AppHeader>

    <div class="screen__body">
      <p v-if="game.error" class="error multi__error">{{ game.error }}</p>
      <p v-if="game.connectionLost" class="muted multi__reconnect">Connection lost — reconnecting…</p>

      <div v-if="game.phase === 'idle'" class="multi-lobby centered">
        <p class="eyebrow">Head to head</p>
        <h1 class="display multi__title">Play with a friend</h1>
        <p class="muted multi__subtitle">
          Create a room, share the code, and race to locate the same recordings.
        </p>

        <div class="card multi__card">
          <label class="multi__field">
            <span class="multi__label">Your name</span>
            <input v-model="name" class="multi__input" type="text" maxlength="30" />
          </label>

          <button
            class="btn btn--primary btn--block"
            type="button"
            :disabled="game.connecting"
            @click="game.hostRoom(name)"
          >
            {{ game.connecting ? 'Connecting…' : 'Create room' }}
          </button>

          <p class="multi__or faint">or join with a code</p>

          <div class="multi__join">
            <input
              v-model="code"
              class="multi__input multi__input--code"
              type="text"
              placeholder="ABCD"
              maxlength="4"
              @keyup.enter="game.joinRoom(code, name)"
            />
            <button
              class="btn btn--ghost"
              type="button"
              :disabled="game.connecting || !code"
              @click="game.joinRoom(code, name)"
            >
              Join
            </button>
          </div>
        </div>

        <p class="faint multi__hint">Rooms hold up to 4 players. Sign in to use your display name.</p>
      </div>

      <div v-else-if="game.phase === 'waiting'" class="multi-lobby centered">
        <p class="eyebrow">Room code</p>
        <h1 class="display multi__code">{{ game.code }}</h1>
        <p class="muted multi__subtitle">Share this code. The host starts when everyone is in.</p>

        <div class="card multi__players">
          <div
            v-for="player in game.players"
            :key="player.playerId"
            class="multi__player"
            :class="{ 'multi__player--offline': !player.connected }"
          >
            <span class="multi__dot" :style="{ background: colorFor(player.playerId) }"></span>
            <span class="multi__player-name">{{ player.name }}</span>
            <span v-if="player.playerId === game.playerId" class="faint">(you)</span>
            <span v-if="!player.connected" class="faint">reconnecting…</span>
            <span v-if="player.playerId === game.hostPlayerId" class="pill multi__host">Host</span>
          </div>
        </div>

        <button
          v-if="game.isHost"
          class="btn btn--primary"
          type="button"
          :disabled="game.players.length < 2"
          @click="game.startGame()"
        >
          {{ game.players.length < 2 ? 'Waiting for players…' : 'Start game' }}
        </button>
        <p v-else class="muted">Waiting for the host to start…</p>
      </div>

      <div v-else-if="game.phase === 'playing'" class="layout">
        <div class="map-card card card--flush">
          <MapPanel interactive :guess="pendingGuess" @pick="onPick" />
        </div>
        <div class="stack">
          <AudioPlayer v-if="game.clip" :clip="game.clip" />
          <div class="card">
            <p class="eyebrow faint-label">Your pin</p>
            <p class="display multi__coords">
              {{ pendingGuess ? formatCoords(pendingGuess.lat, pendingGuess.lon) : '—' }}
            </p>
            <p class="faint multi__note">
              {{ game.guessLocked ? 'Guess locked in. Waiting for the others…' : 'Drop a pin and submit.' }}
            </p>
          </div>
          <button
            class="btn btn--primary btn--block"
            type="button"
            :disabled="!pendingGuess || game.guessLocked"
            @click="submit"
          >
            {{ game.guessLocked ? 'Waiting for others…' : 'Submit guess' }}
          </button>
        </div>
      </div>

      <div v-else-if="game.phase === 'revealing'" class="layout">
        <div class="map-card card card--flush">
          <MapPanel :markers="markers" fit-markers />
        </div>
        <div class="stack">
          <div class="card">
            <p class="eyebrow">Round {{ game.revealRound + 1 }} results</p>
            <p class="display multi__place">{{ game.actual?.placeName || 'Somewhere on Earth' }}</p>

            <div v-for="result in game.results" :key="result.playerId" class="multi__result">
              <span class="multi__dot" :style="{ background: colorFor(result.playerId) }"></span>
              <span class="multi__result-name">{{ result.name }}</span>
              <span class="muted">{{ formatDistance(result.distanceKm) }}</span>
              <span class="display multi__result-score">+{{ formatNumber(result.score) }}</span>
            </div>
          </div>
          <button class="btn btn--primary btn--block" type="button" @click="game.readyForNext()">
            {{ game.revealRound + 1 >= game.totalRounds ? 'See final result' : 'Next round' }}
          </button>
        </div>
      </div>

      <div v-else class="centered">
        <p class="eyebrow">Match complete</p>
        <h1 class="display multi__title">Well played</h1>

        <div class="card multi__scores">
          <div
            v-for="score in game.finalScores"
            :key="score.playerId"
            class="multi__score-row"
            :class="{ 'multi__score-row--winner': score.playerId === game.winnerPlayerId }"
          >
            <span class="display multi__rank">{{ score.rank }}</span>
            <span class="multi__score-name">
              {{ score.name }}
              <span v-if="score.playerId === game.playerId" class="faint">(you)</span>
            </span>
            <span class="display multi__score-value">{{ formatNumber(score.totalScore) }}</span>
          </div>
        </div>

        <div class="multi__actions">
          <button v-if="game.canRematch" class="btn btn--primary" type="button" @click="game.rematch()">
            Rematch
          </button>
          <p v-else-if="game.isHost" class="muted multi__waiting">Waiting for players…</p>
          <p v-else class="muted multi__waiting">Waiting for the host to start a rematch…</p>
          <button class="btn btn--ghost" type="button" @click="leaveAndHome">Back home</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.multi__error {
  max-width: 720px;
  margin: 0 auto 16px;
  text-align: center;
}

.multi__reconnect {
  margin: 0 auto 16px;
  text-align: center;
  font-size: 14px;
}

.multi__player--offline .multi__player-name,
.multi__player--offline .multi__dot {
  opacity: 0.45;
}

.multi__waiting {
  align-self: center;
  font-size: 15px;
}

.multi-lobby {
  padding-top: 32px;
}

.multi__title {
  margin-top: 8px;
  font-size: 40px;
}

.multi__subtitle {
  margin-top: 10px;
  font-size: 16px;
}

.multi__card {
  margin-top: 28px;
  text-align: left;
}

.multi__field {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin-bottom: 18px;
}

.multi__label {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 1px;
  text-transform: uppercase;
  color: var(--text-faint);
}

.multi__input {
  height: 48px;
  padding: 0 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg);
  color: var(--text);
  font-family: inherit;
  font-size: 15px;
}

.multi__input:focus {
  outline: none;
  border-color: var(--primary);
}

.multi__or {
  margin: 16px 0;
  text-align: center;
  font-size: 13px;
}

.multi__join {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
}

.multi__input--code {
  text-transform: uppercase;
  letter-spacing: 4px;
  font-family: var(--font-display);
  font-weight: 700;
}

.multi__join .btn {
  height: 48px;
}

.multi__hint {
  margin-top: 18px;
  font-size: 13px;
}

.multi__code {
  margin-top: 8px;
  font-size: 72px;
  letter-spacing: 12px;
  color: var(--primary);
}

.multi__players {
  margin-top: 28px;
  padding: 12px 20px;
}

.multi__player {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid rgba(42, 58, 82, 0.5);
}

.multi__player:last-child {
  border-bottom: none;
}

.multi__player-name {
  font-weight: 600;
}

.multi__host {
  margin-left: auto;
}

.multi__dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  flex: 0 0 12px;
}

.map-card {
  position: relative;
  height: 636px;
}

.faint-label {
  color: var(--text-faint);
}

.multi__coords {
  margin-top: 8px;
  font-size: 26px;
  color: var(--text-muted);
}

.multi__note {
  margin-top: 6px;
  font-size: 13px;
}

.multi__place {
  margin: 8px 0 16px;
  font-size: 24px;
}

.multi__result {
  display: grid;
  grid-template-columns: auto 1fr auto auto;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-top: 1px solid rgba(42, 58, 82, 0.5);
}

.multi__result-name {
  font-weight: 600;
}

.multi__result-score {
  color: var(--success);
}

.multi__scores {
  margin-top: 28px;
  padding: 8px 24px;
  text-align: left;
}

.multi__score-row {
  display: grid;
  grid-template-columns: 40px 1fr auto;
  align-items: center;
  gap: 16px;
  padding: 18px 0;
  border-bottom: 1px solid rgba(42, 58, 82, 0.5);
}

.multi__score-row:last-child {
  border-bottom: none;
}

.multi__score-row--winner .multi__rank,
.multi__score-row--winner .multi__score-value {
  color: var(--primary);
}

.multi__rank {
  color: var(--text-muted);
  font-size: 18px;
}

.multi__score-name {
  font-weight: 600;
}

.multi__score-value {
  font-size: 18px;
}

.multi__actions {
  display: flex;
  justify-content: center;
  gap: 16px;
  margin-top: 32px;
}

@media (max-width: 1100px) {
  .map-card {
    height: 420px;
  }
}
</style>
