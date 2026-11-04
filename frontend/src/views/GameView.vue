<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import type { LatLon } from '@/api/types'
import AppHeader from '@/components/AppHeader.vue'
import AudioPlayer from '@/components/AudioPlayer.vue'
import MapPanel from '@/components/MapPanel.vue'
import { useGameStore } from '@/stores/game'
import { formatCoords, formatNumber } from '@/utils/format'

const ROUND_SECONDS = 90

const router = useRouter()
const store = useGameStore()

const guess = ref<LatLon | null>(null)
const secondsLeft = ref(ROUND_SECONDS)
let timer: number | undefined

const prompt = computed(() => store.currentPrompt)
const roundLabel = computed(() =>
  store.totalRounds ? `Round ${store.currentRound + 1} / ${store.totalRounds}` : '',
)
const scoreLabel = computed(() => `${formatNumber(store.runningScore)} pts`)
const timerLabel = computed(() => `0:${secondsLeft.value.toString().padStart(2, '0')}`)

const sourceText = computed(() => {
  const attribution = prompt.value?.clip.attribution
  if (!attribution) return 'Field recording'
  const parts = [attribution.author, attribution.license].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'Field recording'
})

function startTimer() {
  window.clearInterval(timer)
  secondsLeft.value = ROUND_SECONDS
  timer = window.setInterval(() => {
    if (secondsLeft.value > 0) {
      secondsLeft.value -= 1
    }
  }, 1000)
}

function pick(value: LatLon) {
  guess.value = value
}

async function submit() {
  if (!guess.value) return
  await store.submitGuess(guess.value.lat, guess.value.lon)
  if (store.lastResult) {
    await router.push({ name: 'result' })
  }
}

onMounted(() => {
  if (!store.hasGame) {
    void router.replace({ name: 'landing' })
    return
  }
  startTimer()
})

watch(() => store.currentRound, startTimer)

onBeforeUnmount(() => window.clearInterval(timer))
</script>

<template>
  <div class="screen">
    <AppHeader :round-label="roundLabel" :timer-label="timerLabel" :score-label="scoreLabel" />

    <div class="screen__body">
      <div class="layout">
        <div class="map-card card card--flush">
          <MapPanel interactive :guess="guess" @pick="pick" />
          <div class="map-card__hint">Click the map to drop your pin</div>
        </div>

        <div class="stack">
          <AudioPlayer v-if="prompt" :clip="prompt.clip" />

          <div class="card">
            <p class="eyebrow faint-label">Source</p>
            <p class="source__author">{{ sourceText }}</p>
            <p class="faint source__note">Exact location and attribution link revealed after your guess.</p>
          </div>

          <div class="card">
            <p class="eyebrow faint-label">Your pin</p>
            <p class="display guess__coords">
              {{ guess ? formatCoords(guess.lat, guess.lon) : '—' }}
            </p>
            <p class="faint guess__hint">
              {{ guess ? 'Looks good? Submit when you are ready.' : 'Tap anywhere on the map to place your guess.' }}
            </p>
          </div>

          <button class="btn btn--primary btn--block" type="button" :disabled="!guess || store.loading" @click="submit">
            {{ store.loading ? 'Scoring…' : 'Submit guess' }}
          </button>
          <p v-if="store.error" class="error">{{ store.error }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.map-card {
  position: relative;
  height: 636px;
}

.map-card__hint {
  position: absolute;
  left: 24px;
  bottom: 24px;
  z-index: 500;
  padding: 9px 18px;
  border-radius: 999px;
  background: rgba(11, 18, 32, 0.85);
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 500;
}

.faint-label {
  color: var(--text-faint);
}

.source__author {
  margin-top: 8px;
  font-size: 15px;
  font-weight: 500;
}

.source__note,
.guess__hint {
  margin-top: 6px;
  font-size: 13px;
}

.guess__coords {
  margin-top: 8px;
  font-size: 26px;
  color: var(--text-muted);
}

@media (max-width: 1100px) {
  .map-card {
    height: 420px;
  }
}
</style>
