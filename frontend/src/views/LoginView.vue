<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import AppHeader from '@/components/AppHeader.vue'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()

const mode = ref<'login' | 'register'>('login')
const email = ref('')
const displayName = ref('')
const password = ref('')

const isRegister = computed(() => mode.value === 'register')
const title = computed(() => (isRegister.value ? 'Create an account' : 'Welcome back'))
const subtitle = computed(() =>
  isRegister.value
    ? 'Save your scores and appear on the all-time leaderboard.'
    : 'Sign in to keep your history and rank against other listeners.',
)
const submitLabel = computed(() => (isRegister.value ? 'Create account' : 'Sign in'))

async function submit() {
  const ok = isRegister.value
    ? await auth.register(email.value, displayName.value, password.value)
    : await auth.login(email.value, password.value)
  if (ok) {
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    await router.push(redirect)
  }
}

function switchMode() {
  mode.value = isRegister.value ? 'login' : 'register'
  auth.error = ''
}
</script>

<template>
  <div class="screen">
    <AppHeader />

    <div class="screen__body auth">
      <div class="card auth__card">
        <p class="eyebrow">{{ isRegister ? 'Register' : 'Sign in' }}</p>
        <h1 class="display auth__title">{{ title }}</h1>
        <p class="muted auth__subtitle">{{ subtitle }}</p>

        <form class="auth__form" @submit.prevent="submit">
          <label class="auth__field">
            <span class="auth__label">Email</span>
            <input v-model="email" class="auth__input" type="email" autocomplete="email" required />
          </label>

          <label v-if="isRegister" class="auth__field">
            <span class="auth__label">Display name</span>
            <input
              v-model="displayName"
              class="auth__input"
              type="text"
              autocomplete="nickname"
              minlength="2"
              maxlength="100"
              required
            />
          </label>

          <label class="auth__field">
            <span class="auth__label">Password</span>
            <input
              v-model="password"
              class="auth__input"
              type="password"
              :autocomplete="isRegister ? 'new-password' : 'current-password'"
              :minlength="isRegister ? 8 : undefined"
              required
            />
            <span v-if="isRegister" class="faint auth__hint">At least 8 characters.</span>
          </label>

          <p v-if="auth.error" class="error">{{ auth.error }}</p>

          <button class="btn btn--primary btn--block" type="submit" :disabled="auth.loading">
            {{ auth.loading ? 'Please wait…' : submitLabel }}
          </button>
        </form>

        <p class="auth__switch muted">
          {{ isRegister ? 'Already have an account?' : 'New here?' }}
          <button class="link auth__switch-btn" type="button" @click="switchMode">
            {{ isRegister ? 'Sign in' : 'Create one' }}
          </button>
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.auth {
  display: flex;
  justify-content: center;
  padding-top: 72px;
}

.auth__card {
  width: min(440px, 100%);
}

.auth__title {
  margin-top: 8px;
  font-size: 30px;
}

.auth__subtitle {
  margin-top: 8px;
  font-size: 14px;
}

.auth__form {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin-top: 28px;
}

.auth__field {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.auth__label {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 1px;
  text-transform: uppercase;
  color: var(--text-faint);
}

.auth__input {
  height: 48px;
  padding: 0 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg);
  color: var(--text);
  font-family: inherit;
  font-size: 15px;
}

.auth__input:focus {
  outline: none;
  border-color: var(--primary);
}

.auth__hint {
  font-size: 12px;
}

.auth__switch {
  margin-top: 22px;
  font-size: 14px;
}

.auth__switch-btn {
  color: var(--primary);
  font-weight: 600;
}
</style>
