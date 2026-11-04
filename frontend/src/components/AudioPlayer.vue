<script setup lang="ts">
import { computed, ref } from 'vue'

import type { ClipAudio } from '@/api/types'
import Waveform from './Waveform.vue'

const props = defineProps<{ clip: ClipAudio }>()

const audio = ref<HTMLAudioElement | null>(null)
const playing = ref(false)
const current = ref(0)
const duration = ref(props.clip.durationSeconds ?? 0)

const progress = computed(() => (duration.value > 0 ? current.value / duration.value : 0))

const attributionText = computed(() => {
  const { author, license } = props.clip.attribution
  return [author, license].filter(Boolean).join(' · ')
})

function toggle() {
  const element = audio.value
  if (!element) return
  if (element.paused) {
    void element.play()
  } else {
    element.pause()
  }
}

function onLoaded() {
  const element = audio.value
  if (element && Number.isFinite(element.duration)) {
    duration.value = element.duration
  }
}

function onTime() {
  const element = audio.value
  if (!element) return
  current.value = element.currentTime
  if (Number.isFinite(element.duration) && element.duration > 0) {
    duration.value = element.duration
  }
}

function onEnded() {
  playing.value = false
  current.value = 0
}

function format(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  const minutes = Math.floor(safe / 60)
  const rest = (safe % 60).toString().padStart(2, '0')
  return `${minutes}:${rest}`
}
</script>

<template>
  <div class="card player">
    <p class="eyebrow">Now playing</p>
    <h2 class="player__title">{{ clip.title }}</h2>
    <p v-if="clip.description" class="muted player__desc">{{ clip.description }}</p>

    <div class="player__controls">
      <button
        class="player__button"
        type="button"
        :aria-label="playing ? 'Pause recording' : 'Play recording'"
        @click="toggle"
      >
        <span v-if="!playing" class="player__glyph player__glyph--play"></span>
        <span v-else class="player__glyph player__glyph--pause"></span>
      </button>
      <Waveform :progress="progress" :bars="28" class="player__wave" />
    </div>

    <div class="player__progress">
      <div class="player__track">
        <div class="player__fill" :style="{ width: `${progress * 100}%` }"></div>
      </div>
      <div class="player__times">
        <span>{{ format(current) }}</span>
        <span>{{ format(duration) }}</span>
      </div>
    </div>

    <p class="faint player__attribution">{{ attributionText || 'Attribution is revealed after your guess' }}</p>

    <audio
      ref="audio"
      :src="clip.audioUrl"
      preload="metadata"
      @loadedmetadata="onLoaded"
      @timeupdate="onTime"
      @play="playing = true"
      @pause="playing = false"
      @ended="onEnded"
    ></audio>
  </div>
</template>

<style scoped>
.player__title {
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 600;
  margin-top: 8px;
}

.player__desc {
  margin-top: 4px;
  font-size: 13px;
}

.player__controls {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-top: 20px;
}

.player__button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  flex: 0 0 56px;
  border: none;
  border-radius: 50%;
  background: var(--primary);
  cursor: pointer;
}

.player__button:hover {
  filter: brightness(1.08);
}

.player__glyph--play {
  width: 0;
  height: 0;
  margin-left: 4px;
  border-top: 9px solid transparent;
  border-bottom: 9px solid transparent;
  border-left: 15px solid var(--bg);
}

.player__glyph--pause {
  width: 14px;
  height: 18px;
  border-left: 5px solid var(--bg);
  border-right: 5px solid var(--bg);
}

.player__wave {
  flex: 1;
  height: 52px;
}

.player__progress {
  margin-top: 18px;
}

.player__track {
  height: 4px;
  border-radius: 2px;
  background: var(--surface-alt);
  overflow: hidden;
}

.player__fill {
  height: 100%;
  background: var(--primary);
}

.player__times {
  display: flex;
  justify-content: space-between;
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-faint);
}

.player__attribution {
  margin-top: 14px;
  font-size: 12px;
}
</style>
