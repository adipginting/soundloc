<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'

import AppHeader from '@/components/AppHeader.vue'
import MapPanel from '@/components/MapPanel.vue'
import { useGameStore } from '@/stores/game'
import { formatCoords, formatDistance, formatNumber } from '@/utils/format'

const router = useRouter()
const store = useGameStore()

const result = computed(() => store.lastResult)
const roundLabel = computed(() => `Round ${store.currentRound + 1} / ${store.totalRounds}`)
const scoreLabel = computed(() => `${formatNumber(store.runningScore)} pts`)

const actualPin = computed(() =>
  result.value ? { lat: result.value.actual.lat, lon: result.value.actual.lon } : null,
)

const attributionText = computed(() => {
  const attribution = result.value?.attribution
  if (!attribution) return ''
  return [attribution.author, attribution.license].filter(Boolean).join(' · ')
})

async function next() {
  if (result.value?.finished) {
    await store.loadSummary()
    await router.push({ name: 'final' })
  } else {
    store.advanceRound()
    await router.push({ name: 'play' })
  }
}

onMounted(() => {
  if (!store.session || !store.lastResult) {
    void router.replace({ name: 'landing' })
  }
})
</script>

<template>
  <div class="screen">
    <AppHeader :round-label="roundLabel" :score-label="scoreLabel" />

    <div class="screen__body">
      <div v-if="result" class="layout">
        <div class="map-card card card--flush">
          <MapPanel :guess="store.lastGuess" :actual="actualPin" :answer-revealed="true" />
          <div class="legend">
            <span class="legend__item legend__item--guess">Your guess</span>
            <span class="legend__item legend__item--actual">Actual</span>
          </div>
        </div>

        <div class="stack">
          <div class="card">
            <p class="eyebrow">Round {{ result.roundIndex + 1 }} result</p>
            <p class="display result__distance">{{ formatDistance(result.distanceKm) }}</p>
            <p class="muted result__caption">away from the real location</p>

            <div class="result__divider"></div>

            <div class="result__metrics">
              <div>
                <p class="metric__label">Score</p>
                <p class="metric__value result__score">+{{ formatNumber(result.score) }}</p>
              </div>
              <div>
                <p class="metric__label">Total</p>
                <p class="metric__value muted">{{ formatNumber(result.totalScore) }}</p>
              </div>
            </div>
            <p class="faint result__note">{{ formatNumber(store.session?.maxRoundPoints ?? 5000) }} points maximum per round</p>
          </div>

          <div class="card">
            <p class="eyebrow" style="color: var(--success)">The answer</p>
            <p class="display answer__place">
              {{ result.actual.placeName || result.actual.country || 'Somewhere on Earth' }}
            </p>
            <p class="muted answer__coords">{{ formatCoords(result.actual.lat, result.actual.lon) }}</p>
            <p v-if="attributionText" class="faint answer__attribution">{{ attributionText }}</p>
            <a
              v-if="result.attribution.sourceUrl"
              class="link answer__link"
              :href="result.attribution.sourceUrl"
              target="_blank"
              rel="noopener"
            >
              View source recording ↗
            </a>
          </div>

          <button class="btn btn--primary btn--block" type="button" @click="next">
            {{ result.finished ? 'See final score' : 'Next round' }}
          </button>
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

.legend {
  position: absolute;
  left: 24px;
  bottom: 24px;
  z-index: 500;
  display: flex;
  gap: 16px;
  padding: 9px 18px;
  border-radius: 999px;
  background: rgba(11, 18, 32, 0.85);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 1px;
  text-transform: uppercase;
}

.legend__item {
  display: flex;
  align-items: center;
  gap: 6px;
}

.legend__item::before {
  content: '';
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.legend__item--guess {
  color: var(--accent);
}

.legend__item--guess::before {
  background: var(--accent);
}

.legend__item--actual {
  color: var(--success);
}

.legend__item--actual::before {
  background: var(--success);
}

.result__distance {
  margin-top: 8px;
  font-size: 44px;
}

.result__caption {
  margin-top: 4px;
  font-size: 14px;
}

.result__divider {
  height: 1px;
  margin: 20px 0;
  background: var(--border);
}

.result__metrics {
  display: flex;
  gap: 40px;
}

.result__score {
  color: var(--success);
}

.result__note {
  margin-top: 16px;
  font-size: 12px;
}

.answer__place {
  margin-top: 8px;
  font-size: 22px;
}

.answer__coords {
  margin-top: 6px;
  font-size: 14px;
}

.answer__attribution {
  margin-top: 10px;
  font-size: 12px;
}

.answer__link {
  display: inline-block;
  margin-top: 12px;
  color: var(--primary);
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
}

@media (max-width: 1100px) {
  .map-card {
    height: 420px;
  }
}
</style>
