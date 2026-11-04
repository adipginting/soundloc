<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'

import { api } from '@/api/client'
import type { GameSummaryView, RoundResult } from '@/api/types'
import AppHeader from '@/components/AppHeader.vue'
import { formatDistance, formatNumber } from '@/utils/format'

const route = useRoute()

const summary = ref<GameSummaryView | null>(null)
const loading = ref(true)
const error = ref('')
const revealAnswers = ref(false)
const copied = ref(false)

const sessionId = computed(() => String(route.params.sessionId))

const finishedLabel = computed(() => {
  const iso = summary.value?.finishedAt
  if (!iso) {
    return summary.value?.status === 'FINISHED' ? 'Finished' : 'In progress'
  }
  return new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
})

const modeLabel = computed(() => (summary.value?.mode === 'DAILY' ? 'Daily challenge' : 'Classic game'))

function place(round: RoundResult): string {
  if (!round.actual) return ''
  return [round.actual.placeName, round.actual.country].filter(Boolean).join(', ')
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(window.location.href)
    copied.value = true
    window.setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch {
    // Clipboard unavailable; the URL bar still works.
  }
}

onMounted(async () => {
  try {
    summary.value = await api.getGame(sessionId.value)
  } catch (caught) {
    error.value = (caught as Error).message
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="screen">
    <AppHeader>
      <template #right>
        <router-link class="link" to="/">Play</router-link>
      </template>
    </AppHeader>

    <div class="screen__body">
      <div class="share">
        <p v-if="loading" class="muted share__state">Loading scorecard…</p>
        <p v-else-if="error" class="error share__state">{{ error }}</p>

        <template v-else-if="summary">
          <p class="eyebrow">SoundLoc scorecard</p>
          <h1 class="display share__total">{{ formatNumber(summary.totalScore) }}</h1>
          <p class="muted share__caption">
            points · {{ modeLabel }} · {{ finishedLabel }}
          </p>

          <div class="card card--flush share__card">
            <div class="share__row share__row--head">
              <span>Round</span>
              <span>Distance</span>
              <span class="share__right">Points</span>
            </div>
            <div v-for="round in summary.rounds" :key="round.roundIndex" class="share__row">
              <span class="share__round">Round {{ round.roundIndex + 1 }}</span>
              <span class="muted">
                {{ round.distanceKm != null ? formatDistance(round.distanceKm) : '—' }}
                <span v-if="revealAnswers && place(round)" class="share__place"> · {{ place(round) }}</span>
              </span>
              <span class="display share__right">
                {{ round.score != null ? formatNumber(round.score) : '—' }}
              </span>
            </div>
          </div>

          <p v-if="summary.status !== 'FINISHED'" class="faint share__note">
            This game hasn't been finished yet.
          </p>

          <button class="link share__spoiler" type="button" @click="revealAnswers = !revealAnswers">
            {{ revealAnswers ? 'Hide locations' : 'Show locations (spoilers)' }}
          </button>

          <div class="share__actions">
            <router-link class="btn btn--primary share__action" to="/">Play SoundLoc</router-link>
            <button class="btn btn--ghost share__action" type="button" @click="copyLink">
              {{ copied ? 'Link copied' : 'Copy link' }}
            </button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.share {
  max-width: 720px;
  margin: 0 auto;
  text-align: center;
}

.share__state {
  padding: 40px 0;
}

.share__total {
  margin-top: 10px;
  font-size: clamp(64px, 10vw, 96px);
  color: var(--primary);
}

.share__caption {
  margin-top: 4px;
  font-size: 15px;
}

.share__card {
  margin-top: 32px;
  text-align: left;
}

.share__row {
  display: grid;
  grid-template-columns: 120px 1fr 100px;
  align-items: center;
  gap: 16px;
  padding: 14px 24px;
  border-bottom: 1px solid rgba(42, 58, 82, 0.4);
  font-size: 15px;
}

.share__row:last-child {
  border-bottom: none;
}

.share__row--head {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 1px;
  text-transform: uppercase;
  color: var(--text-faint);
  border-bottom: 1px solid var(--border);
}

.share__round {
  font-weight: 500;
}

.share__right {
  text-align: right;
}

.share__place {
  color: var(--primary);
}

.share__note {
  margin-top: 16px;
  font-size: 13px;
}

.share__spoiler {
  margin-top: 20px;
  color: var(--accent);
  font-size: 14px;
  font-weight: 600;
}

.share__actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-top: 28px;
}

.share__action {
  width: 100%;
  text-decoration: none;
}
</style>
