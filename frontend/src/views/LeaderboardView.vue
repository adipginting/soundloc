<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'

import { api } from '@/api/client'
import type { AllTimeLeaderboardView, DailyLeaderboardView } from '@/api/types'
import AppHeader from '@/components/AppHeader.vue'
import { useAuthStore } from '@/stores/auth'
import { formatNumber } from '@/utils/format'

const auth = useAuthStore()

const mode = ref<'daily' | 'alltime'>('daily')
const daily = ref<DailyLeaderboardView | null>(null)
const allTime = ref<AllTimeLeaderboardView | null>(null)
const loading = ref(false)
const error = ref('')

const dateLabel = computed(() => {
  const raw = daily.value?.date
  if (!raw) return 'Today'
  return new Date(`${raw}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })
})

function formatTime(iso?: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    if (mode.value === 'daily') {
      daily.value = await api.getDailyLeaderboard()
    } else {
      allTime.value = await api.getAllTimeLeaderboard()
    }
  } catch (caught) {
    error.value = (caught as Error).message
  } finally {
    loading.value = false
  }
}

watch(mode, load)
onMounted(load)
</script>

<template>
  <div class="screen">
    <AppHeader>
      <template #right>
        <router-link class="link" to="/">Play</router-link>
      </template>
    </AppHeader>

    <div class="screen__body">
      <div class="leaderboard">
        <p class="eyebrow">Leaderboard</p>
        <h1 class="display leaderboard__title">Top listeners</h1>
        <p class="muted leaderboard__subtitle">
          <template v-if="mode === 'daily'">
            Everyone hears the same five recordings on {{ dateLabel }}. Rankings reset at 00:00 UTC.
          </template>
          <template v-else>
            Best single-game score per account. Sign in to claim your place.
          </template>
        </p>

        <div class="leaderboard__tabs">
          <button
            class="pill leaderboard__tab"
            :class="{ 'leaderboard__tab--active': mode === 'daily' }"
            type="button"
            @click="mode = 'daily'"
          >
            Daily
          </button>
          <button
            class="pill leaderboard__tab"
            :class="{ 'leaderboard__tab--active': mode === 'alltime' }"
            type="button"
            @click="mode = 'alltime'"
          >
            All time
          </button>
          <button class="pill leaderboard__refresh" type="button" :disabled="loading" @click="load">
            {{ loading ? 'Refreshing…' : 'Refresh' }}
          </button>
        </div>

        <p v-if="error" class="error leaderboard__error">{{ error }}</p>

        <div class="card card--flush leaderboard__table">
          <template v-if="mode === 'daily'">
            <div class="row row--head">
              <span>Rank</span>
              <span>Player</span>
              <span>Finished</span>
              <span class="row__right">Score</span>
            </div>
            <p v-if="!loading && !daily?.entries.length" class="leaderboard__empty muted">
              No one has finished today's challenge yet. Be the first.
            </p>
            <div
              v-for="entry in daily?.entries"
              :key="entry.rank"
              class="row"
              :class="{ 'row--highlight': entry.rank === 1 }"
            >
              <span class="display row__rank">{{ entry.rank }}</span>
              <span class="row__player">{{ entry.player }}</span>
              <span class="muted">{{ formatTime(entry.finishedAt) }}</span>
              <span class="display row__score">{{ formatNumber(entry.totalScore) }}</span>
            </div>
          </template>

          <template v-else>
            <div class="row row--head row--chart">
              <span>Rank</span>
              <span>Player</span>
              <span class="row__right">Best score</span>
            </div>
            <p v-if="!loading && !allTime?.entries.length" class="leaderboard__empty muted">
              No accounts on the board yet.
              <router-link v-if="!auth.isAuthenticated" class="leaderboard__link" to="/login">
                Sign in and play a game
              </router-link>
              to appear here.
            </p>
            <div
              v-for="entry in allTime?.entries"
              :key="entry.rank"
              class="row row--chart"
              :class="{ 'row--highlight': entry.rank === 1 }"
            >
              <span class="display row__rank">{{ entry.rank }}</span>
              <span class="row__player">{{ entry.player }}</span>
              <span class="display row__score">{{ formatNumber(entry.bestScore) }}</span>
            </div>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.leaderboard {
  max-width: 1312px;
  margin: 0 auto;
}

.leaderboard__title {
  margin-top: 4px;
  font-size: 42px;
}

.leaderboard__subtitle {
  margin-top: 6px;
  font-size: 15px;
}

.leaderboard__tabs {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 28px;
}

.leaderboard__tab {
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-muted);
  cursor: pointer;
}

.leaderboard__tab--active {
  background: var(--primary);
  border-color: var(--primary);
  color: var(--bg);
}

.leaderboard__refresh {
  margin-left: auto;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-muted);
  cursor: pointer;
}

.leaderboard__refresh:disabled {
  opacity: 0.5;
  cursor: default;
}

.leaderboard__error {
  margin-top: 20px;
}

.leaderboard__table {
  margin-top: 28px;
}

.leaderboard__empty {
  padding: 40px 28px;
  text-align: center;
  font-size: 15px;
}

.leaderboard__link {
  color: var(--primary);
  font-weight: 600;
  text-decoration: none;
}

.row {
  display: grid;
  grid-template-columns: 80px 1fr 1fr 140px;
  align-items: center;
  gap: 24px;
  padding: 16px 28px;
  border-bottom: 1px solid rgba(42, 58, 82, 0.4);
  font-size: 15px;
}

.row:last-child {
  border-bottom: none;
}

.row--head {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 1px;
  text-transform: uppercase;
  color: var(--text-faint);
  border-bottom: 1px solid var(--border);
}

.row--chart {
  grid-template-columns: 80px 1fr 140px;
}

.row--highlight {
  background: rgba(30, 41, 59, 0.55);
  box-shadow: inset 4px 0 0 var(--primary);
}

.row__rank {
  color: var(--text-muted);
}

.row--highlight .row__rank {
  color: var(--primary);
}

.row__player {
  font-weight: 600;
}

.row__score,
.row__right {
  text-align: right;
}
</style>
