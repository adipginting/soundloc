<script setup lang="ts">
import L from 'leaflet'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { getAppConfig } from '@/api/config'
import type { LatLon } from '@/api/types'

export interface MapMarker {
  lat: number
  lon: number
  color: string
  label?: string
}

const props = withDefaults(
  defineProps<{
    interactive?: boolean
    guess?: LatLon | null
    actual?: LatLon | null
    answerRevealed?: boolean
    markers?: MapMarker[]
    fitMarkers?: boolean
  }>(),
  { interactive: false, guess: null, actual: null, answerRevealed: false, markers: () => [], fitMarkers: false },
)

const emit = defineEmits<{ (event: 'pick', value: LatLon): void }>()

const container = ref<HTMLDivElement | null>(null)
let map: L.Map | null = null
let guessMarker: L.CircleMarker | null = null
let actualMarker: L.CircleMarker | null = null
let connector: L.Polyline | null = null
let extraMarkers: L.CircleMarker[] = []

function drawGuess() {
  if (!map || !props.guess) return
  const point: L.LatLngTuple = [props.guess.lat, props.guess.lon]
  if (guessMarker) {
    guessMarker.setLatLng(point)
  } else {
    guessMarker = L.circleMarker(point, {
      radius: 9,
      color: '#0b1220',
      weight: 3,
      fillColor: '#f59e0b',
      fillOpacity: 1,
    }).addTo(map)
  }
  if (!props.answerRevealed && props.markers.length === 0) {
    map.setView(point, Math.max(map.getZoom(), 3))
  }
}

function drawActual() {
  if (!map || !props.actual || !props.answerRevealed) return
  const point: L.LatLngTuple = [props.actual.lat, props.actual.lon]
  if (actualMarker) {
    actualMarker.setLatLng(point)
  } else {
    actualMarker = L.circleMarker(point, {
      radius: 9,
      color: '#0b1220',
      weight: 3,
      fillColor: '#34d399',
      fillOpacity: 1,
    }).addTo(map)
  }

  if (guessMarker && props.guess) {
    const guessPoint: L.LatLngTuple = [props.guess.lat, props.guess.lon]
    if (connector) {
      connector.setLatLngs([guessPoint, point])
    } else {
      connector = L.polyline([guessPoint, point], {
        color: '#22d3ee',
        weight: 2,
        opacity: 0.7,
        dashArray: '6 6',
      }).addTo(map)
    }
    map.fitBounds(L.latLngBounds([guessPoint, point]), { padding: [64, 64], maxZoom: 8 })
  } else {
    map.setView(point, 4)
  }
}

function drawMarkers() {
  if (!map) return
  extraMarkers.forEach((marker) => marker.remove())
  extraMarkers = []
  props.markers.forEach((item) => {
    const marker = L.circleMarker([item.lat, item.lon], {
      radius: 8,
      color: '#0b1220',
      weight: 3,
      fillColor: item.color,
      fillOpacity: 1,
    }).addTo(map as L.Map)
    if (item.label) {
      marker.bindTooltip(item.label, {
        permanent: true,
        direction: 'top',
        offset: [0, -8],
        className: 'soundloc-tooltip',
      })
    }
    extraMarkers.push(marker)
  })

  if (props.fitMarkers && props.markers.length > 1) {
    map.fitBounds(
      L.latLngBounds(props.markers.map((item) => [item.lat, item.lon] as L.LatLngTuple)),
      { padding: [80, 80], maxZoom: 8 },
    )
  } else if (props.markers.length === 1) {
    map.setView([props.markers[0].lat, props.markers[0].lon], 5)
  }
}

onMounted(async () => {
  if (!container.value) return
  map = L.map(container.value, { worldCopyJump: true, minZoom: 1 }).setView([20, 0], 2)

  map.on('click', (event: L.LeafletMouseEvent) => {
    if (props.interactive) {
      emit('pick', { lat: event.latlng.lat, lon: event.latlng.lng })
    }
  })

  const config = await getAppConfig()
  if (!map) return
  L.tileLayer(config.tileUrl, {
    maxZoom: config.tileMaxZoom,
    attribution: config.tileAttribution,
  }).addTo(map)

  window.setTimeout(() => map?.invalidateSize(), 100)
  drawGuess()
  drawActual()
  drawMarkers()
})

watch(() => props.guess, drawGuess, { deep: true })
watch(() => props.actual, drawActual, { deep: true })
watch(() => props.answerRevealed, drawActual)
watch(() => props.markers, drawMarkers, { deep: true })

onBeforeUnmount(() => {
  map?.remove()
  map = null
})
</script>

<template>
  <div ref="container" class="map-panel"></div>
</template>

<style scoped>
.map-panel {
  width: 100%;
  height: 100%;
  border-radius: inherit;
  background: var(--surface-alt);
}
</style>
