import { createPinia } from 'pinia'
import { createApp } from 'vue'

import 'leaflet/dist/leaflet.css'
import './style.css'

import App from './App.vue'
import { logger } from './lib/logger'
import router from './router'
import { useAuthStore } from './stores/auth'

window.addEventListener('error', (event) => {
  logger.error({ message: event.message, source: event.filename }, 'window error')
})
window.addEventListener('unhandledrejection', (event) => {
  logger.error({ reason: String(event.reason) }, 'unhandled rejection')
})

const pinia = createPinia()
const app = createApp(App)

app.use(pinia)
app.use(router)

useAuthStore(pinia).restore()

logger.info({ mode: import.meta.env.MODE }, 'soundloc ui started')

app.mount('#app')
