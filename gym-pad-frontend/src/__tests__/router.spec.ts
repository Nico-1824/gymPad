import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { flushPromises, mount } from '@vue/test-utils'
import { setSignedIn } from '@/composables/useAuthSession'
import { createAppRouter } from '@/router'
import HomePage from '@/views/HomePage.vue'

vi.mock('@/views/DashboardPage.vue', () => ({
  default: { template: '<div data-test="dashboard-view">Dashboard</div>' },
}))

vi.mock('@/views/LandingPage.vue', () => ({
  default: { template: '<div data-test="landing-view">Landing</div>' },
}))

describe('app router guards and home entry', () => {
  beforeEach(() => {
    setSignedIn(false)
  })

  it('keeps signed-out visitors on / and renders LandingPage', async () => {
    const router = createAppRouter(createMemoryHistory(), async () => false)
    await router.push('/')
    await router.isReady()

    expect(router.currentRoute.value.name).toBe('home')
    expect(router.currentRoute.value.fullPath).toBe('/')

    const wrapper = mount(HomePage, { global: { plugins: [router] } })
    await flushPromises()
    expect(wrapper.find('[data-test="landing-view"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="dashboard-view"]').exists()).toBe(false)
  })

  it('keeps signed-in users on / and renders DashboardPage', async () => {
    const router = createAppRouter(createMemoryHistory(), async () => true)
    await router.push('/')
    await router.isReady()

    expect(router.currentRoute.value.name).toBe('home')

    const wrapper = mount(HomePage, { global: { plugins: [router] } })
    await flushPromises()
    expect(wrapper.find('[data-test="dashboard-view"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="landing-view"]').exists()).toBe(false)
  })

  it('redirects signed-out deep links to /login with the original redirect query', async () => {
    const router = createAppRouter(createMemoryHistory(), async () => false)
    await router.push('/workouts/42')
    await router.isReady()

    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/workouts/42')

    await router.push('/oauth/consent?authorization_id=abc')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/oauth/consent?authorization_id=abc')

    await router.push('/settings')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/settings')
  })

  it('redirects signed-in users away from /login to a safe internal path', async () => {
    const router = createAppRouter(createMemoryHistory(), async () => true)
    await router.push('/login?redirect=%2Fworkouts%2F42')
    await router.isReady()

    expect(router.currentRoute.value.fullPath).toBe('/workouts/42')

    await router.push('/login?redirect=https%3A%2F%2Fevil.example')
    expect(router.currentRoute.value.fullPath).toBe('/')
  })

  it('redirects unknown paths to / so signed-out visitors see LandingPage', async () => {
    const router = createAppRouter(createMemoryHistory(), async () => false)
    await router.push('/unknown-page')
    await router.isReady()

    expect(router.currentRoute.value.name).toBe('home')
    expect(router.currentRoute.value.fullPath).toBe('/')

    const wrapper = mount(HomePage, { global: { plugins: [router] } })
    await flushPromises()
    expect(wrapper.find('[data-test="landing-view"]').exists()).toBe(true)
  })
})
