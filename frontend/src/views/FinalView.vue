<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import AppHeader from '@/components/AppHeader.vue'
import { useGameStore } from '@/stores/game'
import { formatDistance, formatNumber } from '@/utils/format'

const router = useRouter()
const store = useGameStore()

const summary = computed(() => store.summary)

const averageDistance = computed(() => {
  const answered = (summary.value?.rounds ?? []).filter((round) => round.answered && round.distanceKm != null)
  if (!answered.length) return 0
  return answered.reduce((total, round) => total + (round.distanceKm ?? 0), 0) / answered.length
})

function barWidth(score?: number | null): string {
  const max = summary.value?.maxRoundPoints ?? 5000
  return `${Math.min(100, ((score ?? 0) / max) * 100)}%`
}

function barColor(score?: number | null): string {
  const max = summary.value?.maxRoundPoints ?? 5000
  const ratio = (score ?? 0) / max
  if (ratio > 0.8) return 'var(--success)'
  if (ratio > 0.5) return 'var(--primary)'
  return 'var(--accent)'
}

const shareState = ref('')

async function playAgain() {
  await store.startGame()
  if (store.hasGame) {
    await router.push({ name: 'play' })
  }
}

async function shareResult() {
  const id = summary.value?.sessionId
  if (!id) return
  const url = `${window.location.origin}/share/${id}`
  const text = `I scored ${formatNumber(summary.value?.totalScore ?? 0)} points on SoundLoc`

  if (navigator.share) {
    try {
      await navigator.share({ title: 'SoundLoc', text, url })
      return
    } catch {
      return
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    shareState.value = 'Link copied'
    window.setTimeout(() => {
      shareState.value = ''
    }, 2000)
  } catch {
    shareState.value = url
  }
}

onMounted(async () => {
  if (!store.session) {
    void router.replace({ name: 'landing' })
    return
  }
  if (!store.summary) {
    await store.loadSummary()
  }
})
</script>

<template>
  <div class="screen">
    <AppHeader>
      <template #right>
        <router-link class="link" to="/">Exit</router-link>
      </template>
    </AppHeader>

    <div class="screen__body">
      <div v-if="summary" class="centered">
        <p class="eyebrow">{{ store.isDaily ? 'Daily challenge complete' : 'Game complete' }}</p>
        <h1 class="display final__title">Nicely heard.</h1>
        <p class="display final__total">{{ formatNumber(summary.totalScore) }}</p>
        <p class="muted final__caption">
          points across {{ summary.totalRounds }} rounds · average distance
          {{ formatDistance(averageDistance) }}
        </p>

        <div class="card breakdown">
          <div class="breakdown__head">
            <span class="breakdown__col">Round</span>
            <span class="breakdown__col">Distance</span>
            <span class="breakdown__col">Accuracy</span>
            <span class="breakdown__col breakdown__col--right">Points</span>
          </div>

          <div v-for="round in summary.rounds" :key="round.roundIndex" class="breakdown__row">
            <span class="breakdown__round">Round {{ round.roundIndex + 1 }}</span>
            <span class="muted breakdown__distance">
              {{ round.distanceKm != null ? formatDistance(round.distanceKm) : '—' }}
            </span>
            <span class="breakdown__bar">
              <span
                class="breakdown__bar-fill"
                :style="{ width: barWidth(round.score), background: barColor(round.score) }"
              ></span>
            </span>
            <span class="display breakdown__points">
              {{ round.score != null ? formatNumber(round.score) : '—' }}
            </span>
          </div>
        </div>

        <div class="final__actions">
          <button
            v-if="!store.isDaily"
            class="btn btn--primary final__action"
            type="button"
            :disabled="store.loading"
            @click="playAgain"
          >
            {{ store.loading ? 'Starting…' : 'Play again' }}
          </button>
          <router-link v-else class="btn btn--primary final__action" to="/">Back home</router-link>
          <button class="btn btn--ghost final__action" type="button" @click="shareResult">
            {{ shareState || 'Share result' }}
          </button>
          <router-link class="btn btn--ghost final__action" to="/leaderboard">
            {{ store.isDaily ? "Today's leaderboard" : 'Leaderboard' }}
          </router-link>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.centered {
  padding-top: 48px;
}

.final__title {
  margin-top: 12px;
  font-size: 46px;
}

.final__total {
  margin-top: 8px;
  font-size: clamp(64px, 9vw, 92px);
  color: var(--primary);
}

.final__caption {
  margin-top: 4px;
  font-size: 15px;
}

.breakdown {
  margin-top: 40px;
  text-align: left;
  padding: 20px 28px;
}

.breakdown__head,
.breakdown__row {
  display: grid;
  grid-template-columns: 120px 140px minmax(0, 1fr) 100px;
  align-items: center;
  gap: 24px;
}

.breakdown__head {
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border);
}

.breakdown__col {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 1px;
  text-transform: uppercase;
  color: var(--text-faint);
}

.breakdown__col--right {
  text-align: right;
}

.breakdown__row {
  padding: 15px 0;
  border-bottom: 1px solid rgba(42, 58, 82, 0.5);
}

.breakdown__row:last-child {
  border-bottom: none;
}

.breakdown__round {
  font-size: 14px;
  font-weight: 500;
}

.breakdown__distance {
  font-size: 13px;
}

.breakdown__bar {
  height: 6px;
  border-radius: 3px;
  background: var(--surface-alt);
  overflow: hidden;
}

.breakdown__bar-fill {
  display: block;
  height: 100%;
  border-radius: 3px;
}

.breakdown__points {
  text-align: right;
  font-size: 14px;
}

.final__actions {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20px;
  margin-top: 40px;
}

@media (max-width: 760px) {
  .final__actions {
    grid-template-columns: 1fr;
  }
}

.final__action {
  width: 100%;
  text-decoration: none;
}
</style>
