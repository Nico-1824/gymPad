import {
  createRouter,
  createWebHistory,
  type RouteLocationNormalized,
  type RouteLocationRaw,
  type RouterHistory,
} from 'vue-router'
import { supabase } from '@/util/supabase'
import { safeInternalRedirect } from '@/util/safeRedirect'
import { setSignedIn } from '@/composables/useAuthSession'
import HomePage from '@/views/HomePage.vue'
import LoginPage from '@/views/LoginPage.vue'
import WorkoutPage from '@/views/WorkoutPage.vue'
import SettingsPage from '@/views/SettingsPage.vue'
import OAuthConsentPage from '@/views/OAuthConsentPage.vue'

export type SessionCheck = () => Promise<boolean>

export const appRoutes = [
  { path: '/', name: 'home', component: HomePage },
  { path: '/login', name: 'login', component: LoginPage },
  {
    path: '/workouts/:id',
    name: 'workout',
    component: WorkoutPage,
    props: true,
    meta: { requiresAuth: true },
  },
  { path: '/settings', name: 'settings', component: SettingsPage, meta: { requiresAuth: true } },
  {
    path: '/oauth/consent',
    name: 'oauth-consent',
    component: OAuthConsentPage,
    meta: { requiresAuth: true },
  },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

export function resolveRouteAccess(
  to: Pick<RouteLocationNormalized, 'meta' | 'name' | 'fullPath' | 'query'>,
  hasSession: boolean,
): RouteLocationRaw | undefined {
  if (to.meta.requiresAuth && !hasSession) {
    const query = to.fullPath !== '/' ? { redirect: to.fullPath } : undefined
    return { name: 'login', query }
  }
  if (to.name === 'login' && hasSession) return safeInternalRedirect(to.query.redirect)
  return undefined
}

async function hasSupabaseSession(): Promise<boolean> {
  const {
    data: { session },
  } = await supabase.auth.getSession()
  return Boolean(session)
}

export function createAppRouter(
  history: RouterHistory = createWebHistory(import.meta.env.BASE_URL),
  checkSession: SessionCheck = hasSupabaseSession,
) {
  const router = createRouter({
    history,
    routes: appRoutes,
    scrollBehavior(to) {
      if (to.hash) return { el: to.hash, behavior: 'smooth' }
      return { top: 0 }
    },
  })

  router.beforeEach(async (to) => {
    const hasSession = await checkSession()
    setSignedIn(hasSession)
    return resolveRouteAccess(to, hasSession)
  })

  return router
}

const router = createAppRouter()

export default router
