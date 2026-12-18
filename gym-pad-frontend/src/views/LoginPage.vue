<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { supabase } from '@/util/supabase'
import { safeInternalRedirect } from '@/util/safeRedirect'
import { setSignedIn } from '@/composables/useAuthSession'
import AppHeader from '@/components/AppHeader.vue'

const route = useRoute()
const router = useRouter()
const email = ref('')
const password = ref('')
const errorMsg = ref('')
const statusMsg = ref('')
const loading = ref(false)
const form = ref<HTMLFormElement | null>(null)

async function login() {
  errorMsg.value = ''
  statusMsg.value = ''
  loading.value = true
  const { error } = await supabase.auth.signInWithPassword({
    email: email.value,
    password: password.value,
  })
  loading.value = false
  if (error) {
    errorMsg.value = error.message
    return
  }
  setSignedIn(true)
  router.push(safeInternalRedirect(route.query.redirect))
}

function requiredFieldsFilled(): boolean {
  return form.value?.reportValidity() ?? false
}

async function signUp() {
  errorMsg.value = ''
  statusMsg.value = ''
  if (!requiredFieldsFilled()) return

  loading.value = true
  const { error } = await supabase.auth.signUp({
    email: email.value,
    password: password.value,
    options: { emailRedirectTo: window.location.origin },
  })
  loading.value = false
  if (error) {
    errorMsg.value = error.message
    return
  }
  statusMsg.value = 'Check your email to confirm your account.'
}
</script>

<template>
  <div class="page">
    <AppHeader />

    <main class="auth-shell">
      <section class="surface auth-card" aria-labelledby="auth-heading">
        <div class="auth-head">
          <h1 id="auth-heading">Sign in to GymPad</h1>
          <p class="subtitle">Pick up your workout plans, weights, and rest timer.</p>
        </div>

        <form ref="form" class="auth-form" @submit.prevent="login">
          <label class="field">
            <span>Email</span>
            <input
              v-model="email"
              class="text-input"
              type="email"
              placeholder="you@example.com"
              autocomplete="email"
              required
            />
          </label>

          <label class="field">
            <span>Password</span>
            <input
              v-model="password"
              class="text-input"
              type="password"
              placeholder="Your password"
              autocomplete="current-password"
              required
            />
          </label>

          <p v-if="errorMsg" class="error-banner" role="alert">{{ errorMsg }}</p>
          <p v-if="statusMsg" class="status-banner" role="status">{{ statusMsg }}</p>

          <div class="auth-actions">
            <button type="submit" class="btn btn-primary" :disabled="loading">Log in</button>
            <button type="button" class="btn btn-secondary" :disabled="loading" @click="signUp">
              Create account
            </button>
          </div>
        </form>
      </section>
    </main>
  </div>
</template>

<style scoped>
.auth-shell {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem 0 2.5rem;
}

.auth-card {
  width: 100%;
  max-width: 420px;
  padding: clamp(1.35rem, 4vw, 2rem);
  display: flex;
  flex-direction: column;
  gap: 1.35rem;
}

.auth-head {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

h1 {
  margin: 0;
  font-size: clamp(1.25rem, 4.5vw, 1.75rem);
  font-weight: 640;
  letter-spacing: -0.02em;
  line-height: 1.15;
  overflow-wrap: break-word;
}

.subtitle {
  margin: 0;
  color: var(--muted);
  font-size: 0.96rem;
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.field span {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text);
}

.auth-actions {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  margin-top: 0.25rem;
}

.auth-actions .btn {
  width: 100%;
  padding: 0.72rem 1.1rem;
}

.status-banner {
  margin: 0;
  padding: 0.75rem 1rem;
  border: 1px solid #b6dfc8;
  border-radius: var(--radius-sm);
  background: var(--success-bg);
  color: var(--success-dark);
  font-size: 0.92rem;
  font-weight: 500;
}
</style>
