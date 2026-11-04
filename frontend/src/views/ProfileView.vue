<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import { api } from '@/api/client'
import type { ProfileView } from '@/api/types'
import AppHeader from '@/components/AppHeader.vue'
import { useAuthStore } from '@/stores/auth'
import { formatNumber } from '@/utils/format'

const router = useRouter()
const auth = useAuthStore()

const profile = ref<ProfileView | null>(null)
const loading = ref(false)
const error = ref('')

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function modeLabel(mode: string): string {
  return mode === 'DAILY' ? 'Daily' : 'Classic'
}

onMounted(async () => {
  if (!auth.isAuthenticated) {
    await router.replace({ name: 'login', query: { redirect: '/profile' } })
    return
  }
  loading.value = true
  error.value = ''
  try {
    profile.value = await api.getProfile()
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
      <div class="profile">
        <p class="eyebrow">Profile</p>
        <h1 class="display profile__title">{{ profile?.displayName ?? auth.user?.displayName }}</h1>
        <p class="muted profile__email">{{ profile?.email ?? auth.user?.email }}</p>

        <p v-if="error" class="error">{{ error }}</p>

        <div v-if="loading && !profile" class="muted profile__loading">Loading…</div>

        <template v-if="profile">
          <div class="profile__stats">
            <div class="card profile__stat">
              <p class="metric__label">Best score</p>
              <p class="metric__value profile__best">{{ formatNumber(profile.bestScore) }}</p>
            </div>
            <div class="card profile__stat">
              <p class="metric__label">Games played</p>
              <p class="metric__value">{{ formatNumber(profile.gamesPlayed) }}</p>
            </div>
            <div class="card profile__stat">
              <p class="metric__label">Average score</p>
              <p class="metric__value">{{ formatNumber(Math.round(profile.averageScore)) }}</p>
            </div>
          </div>

          <div class="card card--flush profile__games">
            <div class="profile__games-head">
              <span>Recent games</span>
            </div>
            <p v-if="!profile.recentGames.length" class="profile__empty muted">
              No finished games yet.
              <router-link class="profile__link" to="/">Play one</router-link>
              to see it here.
            </p>
            <div v-for="game in profile.recentGames" :key="game.sessionId" class="profile__game">
              <span class="pill profile__mode">{{ modeLabel(game.mode) }}</span>
              <span class="muted profile__date">{{ formatDate(game.finishedAt) }}</span>
              <span class="display profile__score">{{ formatNumber(game.totalScore) }}</span>
            </div>
          </div>

          <div class="profile__actions">
            <router-link class="btn btn--ghost" to="/leaderboard">All-time leaderboard</router-link>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.profile {
  max-width: 960px;
  margin: 0 auto;
}

.profile__title {
  margin-top: 4px;
  font-size: 40px;
}

.profile__email {
  margin-top: 6px;
  font-size: 15px;
}

.profile__loading {
  margin-top: 24px;
}

.profile__stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20px;
  margin-top: 32px;
}

.profile__stat {
  padding: 20px 24px;
}

.profile__best {
  color: var(--primary);
}

.profile__games {
  margin-top: 24px;
}

.profile__games-head {
  padding: 18px 24px;
  border-bottom: 1px solid var(--border);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 1px;
  text-transform: uppercase;
  color: var(--text-faint);
}

.profile__empty {
  padding: 36px 24px;
  text-align: center;
  font-size: 15px;
}

.profile__link {
  color: var(--primary);
  font-weight: 600;
  text-decoration: none;
}

.profile__game {
  display: grid;
  grid-template-columns: 120px 1fr auto;
  align-items: center;
  gap: 20px;
  padding: 16px 24px;
  border-bottom: 1px solid rgba(42, 58, 82, 0.4);
}

.profile__game:last-child {
  border-bottom: none;
}

.profile__mode {
  width: fit-content;
  height: 28px;
  padding: 0 14px;
}

.profile__date {
  font-size: 14px;
}

.profile__score {
  font-size: 16px;
}

.profile__actions {
  margin-top: 28px;
  text-align: center;
}

@media (max-width: 720px) {
  .profile__stats {
    grid-template-columns: 1fr;
  }
}
</style>
