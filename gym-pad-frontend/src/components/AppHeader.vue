<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import BrandMark from '@/components/BrandMark.vue'
import { supabase } from '@/util/supabase'
import { errorMessage } from '@/api/workouts'
import { useRestTimer } from '@/composables/useRestTimer'
import { useAuthSession } from '@/composables/useAuthSession'
import { removePushSubscriptionForThisDevice } from '@/util/push'

const route = useRoute()
const router = useRouter()
const restTimer = useRestTimer()
const { signedIn: sessionSignedIn, setSignedIn } = useAuthSession()
const header = ref<HTMLElement | null>(null)
const menuOpen = ref(false)
const signedIn = computed(
  () => route.meta.requiresAuth === true || (route.name === 'home' && sessionSignedIn.value),
)

const closeMenu = () => (menuOpen.value = false)

function closeOnOutsideTap(event: PointerEvent) {
  if (menuOpen.value && !header.value?.contains(event.target as Node)) closeMenu()
}

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') closeMenu()
}

async function signOut() {
  closeMenu()
  await Promise.all([restTimer.cancel(), removePushSubscriptionForThisDevice()])
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  if (error) {
    alert(`Couldn't sign out: ${errorMessage(error)}`)
    return
  }
  setSignedIn(false)
  await router.replace({ name: 'login' })
}

watch(() => route.fullPath, closeMenu)
onMounted(() => {
  document.addEventListener('pointerdown', closeOnOutsideTap)
  document.addEventListener('keydown', closeOnEscape)
})
onUnmounted(() => {
  document.removeEventListener('pointerdown', closeOnOutsideTap)
  document.removeEventListener('keydown', closeOnEscape)
})
</script>

<template>
  <header ref="header" class="app-header">
    <div class="header-inner">
      <RouterLink to="/" class="brand-link" aria-label="GymPad home">
        <BrandMark size="sm" />
      </RouterLink>

      <template v-if="signedIn">
        <nav class="desktop-nav" aria-label="Account navigation">
          <RouterLink to="/" class="nav-item">Workouts</RouterLink>
          <RouterLink to="/settings" class="nav-item">Settings</RouterLink>
          <button type="button" class="nav-item nav-signout" @click="signOut">Sign out</button>
        </nav>

        <div class="mobile-menu-wrap">
          <button
            type="button"
            class="menu-toggle"
            :aria-expanded="menuOpen"
            aria-controls="app-menu"
            @click="menuOpen = !menuOpen"
          >
            Menu <span class="chevron" :class="{ open: menuOpen }" aria-hidden="true">▾</span>
          </button>

          <nav v-if="menuOpen" id="app-menu" class="menu" aria-label="Account navigation">
            <RouterLink to="/" class="menu-item" @click="closeMenu">Workouts</RouterLink>
            <RouterLink to="/settings" class="menu-item" @click="closeMenu">Settings</RouterLink>
            <button type="button" class="menu-item" @click="signOut">Sign out</button>
          </nav>
        </div>
      </template>

      <RouterLink v-else to="/" class="back-home">Overview</RouterLink>
    </div>
  </header>
</template>

<style scoped>
.app-header {
  width: 100%;
  max-width: 960px;
  margin: 0 auto 1.35rem;
  padding-bottom: 0.85rem;
  border-bottom: 1px solid var(--border);
}

.header-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}

.brand-link {
  display: inline-flex;
  align-items: center;
  color: inherit;
  text-decoration: none;
  border-radius: var(--radius-sm);
}

.brand-link:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 4px;
}

.desktop-nav {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

.nav-item {
  display: inline-flex;
  align-items: center;
  min-height: 2.4rem;
  padding: 0.35rem 0.75rem;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 0.94rem;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.nav-item:hover,
.nav-item:focus-visible {
  background: var(--bg-subtle);
  color: var(--text);
}

.nav-item.router-link-exact-active {
  color: var(--accent-ink);
  background: var(--chip-bg);
}

.back-home {
  color: var(--muted);
  font-size: 0.94rem;
  font-weight: 600;
  text-decoration: none;
  padding: 0.35rem 0.75rem;
  border-radius: var(--radius-sm);
  transition: background 0.15s, color 0.15s;
}

.back-home:hover {
  background: var(--bg-subtle);
  color: var(--text);
}

.mobile-menu-wrap {
  display: none;
  position: relative;
}

.menu-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  min-height: 2.5rem;
  padding: 0.35rem 0.8rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--card-bg);
  color: var(--text);
  font: inherit;
  font-size: 0.94rem;
  font-weight: 600;
  cursor: pointer;
}

.chevron {
  font-size: 0.75em;
  color: var(--muted);
  transition: transform 0.15s;
}

.chevron.open {
  transform: rotate(180deg);
}

.menu {
  position: absolute;
  top: calc(100% + 0.45rem);
  right: 0;
  z-index: 60;
  display: flex;
  flex-direction: column;
  min-width: 10.5rem;
  padding: 0.35rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-raised);
  background: var(--card-bg);
}

.menu-item {
  display: flex;
  align-items: center;
  min-height: 2.75rem;
  padding: 0 0.85rem;
  border: none;
  border-radius: var(--radius-sm);
  background: none;
  color: var(--text);
  font: inherit;
  font-weight: 600;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}

.menu-item:hover,
.menu-item:focus-visible {
  background: var(--bg-subtle);
}

.menu-item.router-link-exact-active {
  color: var(--accent-ink);
}

@media (max-width: 540px) {
  .desktop-nav {
    display: none;
  }

  .mobile-menu-wrap {
    display: block;
  }
}

@media (prefers-reduced-motion: reduce) {
  .chevron {
    transition: none;
  }
}
</style>
