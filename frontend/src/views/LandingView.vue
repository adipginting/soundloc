<script setup lang="ts">
import { useRouter } from 'vue-router'

import Waveform from '@/components/Waveform.vue'
import { useGameStore } from '@/stores/game'

const router = useRouter()
const store = useGameStore()

async function start(mode: 'classic' | 'daily') {
  await (mode === 'daily' ? store.startDaily() : store.startGame())
  if (store.hasGame) {
    await router.push({ name: 'play' })
  }
}
</script>

<template>
  <div class="screen landing">
    <header class="landing__nav">
      <div class="landing__brand">
        <span class="landing__mark" aria-hidden="true"></span>
        <span class="display landing__name">SoundLoc</span>
      </div>
      <nav class="landing__links">
        <a class="link" href="#how">How it works</a>
        <router-link class="link" to="/leaderboard">Leaderboard</router-link>
        <a class="link" href="https://github.com" target="_blank" rel="noopener">GitHub</a>
      </nav>
    </header>

    <main class="landing__hero">
      <p class="eyebrow">Audio geography game</p>
      <h1 class="display landing__title">Guess the place.<br />Trust your ears.</h1>
      <p class="muted landing__subtitle">
        Listen to a real field recording from somewhere on Earth, drop a pin on the map,
        and find out how close you got.
      </p>

      <div class="landing__actions">
        <button
          class="btn btn--primary landing__cta"
          type="button"
          :disabled="store.loading"
          @click="start('classic')"
        >
          {{ store.loading ? 'Starting…' : 'Play' }}
        </button>
        <button
          class="btn btn--ghost landing__cta"
          type="button"
          :disabled="store.loading"
          @click="start('daily')"
        >
          Daily challenge
        </button>
        <router-link class="btn btn--ghost landing__cta" to="/multiplayer">With a friend</router-link>
      </div>
      <p v-if="store.error" class="error landing__error">{{ store.error }}</p>

      <Waveform class="landing__wave" :progress="1" :bars="48" />
    </main>

    <footer id="how" class="landing__footer faint">
      Field recordings © their authors, licensed under Creative Commons · Coordinates revealed at the end of each round.
    </footer>
  </div>
</template>

<style scoped>
.landing__nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 64px;
  border-bottom: 1px solid var(--border);
}

.landing__brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.landing__mark {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: var(--primary);
}

.landing__name {
  font-size: 22px;
}

.landing__links {
  display: flex;
  gap: 28px;
}

.landing__hero {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 48px 24px;
}

.landing__title {
  margin-top: 14px;
  font-size: clamp(42px, 6vw, 68px);
  line-height: 1.12;
}

.landing__subtitle {
  margin-top: 22px;
  max-width: 640px;
  font-size: 19px;
  line-height: 1.6;
}

.landing__actions {
  display: flex;
  gap: 16px;
  margin-top: 40px;
}

.landing__cta {
  width: 220px;
}

.landing__error {
  margin-top: 16px;
}

.landing__wave {
  margin-top: 56px;
  width: min(720px, 100%);
  height: 64px;
}

.landing__footer {
  padding: 20px;
  text-align: center;
  font-size: 13px;
}
</style>
