<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'

defineProps<{
  roundLabel?: string
  timerLabel?: string
  scoreLabel?: string
}>()

const auth = useAuthStore()
</script>

<template>
  <header class="app-header">
    <router-link to="/" class="app-header__brand">
      <span class="app-header__mark" aria-hidden="true"></span>
      <span class="app-header__name">SoundLoc</span>
    </router-link>

    <span v-if="roundLabel" class="pill app-header__round">{{ roundLabel }}</span>

    <div class="app-header__right">
      <span v-if="timerLabel" class="pill pill--accent">{{ timerLabel }}</span>
      <span v-if="scoreLabel" class="app-header__score">{{ scoreLabel }}</span>

      <template v-if="auth.isAuthenticated">
        <router-link class="app-header__user" to="/profile">{{ auth.user?.displayName }}</router-link>
        <button class="link" type="button" @click="auth.logout()">Sign out</button>
      </template>
      <router-link v-else class="link" to="/login">Sign in</router-link>

      <slot name="right" />
    </div>
  </header>
</template>

<style scoped>
.app-header {
  position: relative;
  display: flex;
  align-items: center;
  height: 72px;
  padding: 0 32px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
}

.app-header__brand {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--text);
  text-decoration: none;
}

.app-header__mark {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: var(--primary);
}

.app-header__name {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 18px;
}

.app-header__round {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
}

.app-header__right {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-left: auto;
}

.app-header__score {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 15px;
  color: var(--text);
}

.app-header__user {
  font-size: 14px;
  font-weight: 600;
  color: var(--primary);
  text-decoration: none;
}
</style>
