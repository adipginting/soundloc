<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{ progress?: number; bars?: number }>(), {
  progress: 0,
  bars: 30,
})

const PATTERN = [10, 18, 30, 44, 56, 40, 26, 16, 24, 38, 52, 60, 42, 28, 18, 12, 22, 36, 50, 58, 36, 24, 14, 20, 34, 48, 54, 32, 20, 12]

const heights = computed(() => {
  const out: number[] = []
  for (let i = 0; i < props.bars; i += 1) {
    out.push(PATTERN[i % PATTERN.length])
  }
  return out
})

const activeCount = computed(() => Math.round((props.progress ?? 0) * heights.value.length))
</script>

<template>
  <div class="waveform" aria-hidden="true">
    <span
      v-for="(height, index) in heights"
      :key="index"
      class="waveform__bar"
      :class="{ 'waveform__bar--active': index < activeCount }"
      :style="{ height: `${height}%` }"
    ></span>
  </div>
</template>

<style scoped>
.waveform {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 60px;
}

.waveform__bar {
  flex: 1;
  min-width: 3px;
  border-radius: 2px;
  background: var(--surface-alt);
  transition: background 120ms linear;
}

.waveform__bar--active {
  background: var(--primary);
}
</style>
