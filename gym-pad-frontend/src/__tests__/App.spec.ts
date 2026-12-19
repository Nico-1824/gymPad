import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'

type AuthListener = (event: AuthChangeEvent, session: Session | null) => void

const mocks = vi.hoisted(() => ({
  authListener: null as AuthListener | null,
  unsubscribe: vi.fn<() => void>(),
  loadFromDatabase: vi.fn<() => Promise<void>>(),
  resetToDefaults: vi.fn<() => void>(),
  keepPushSubscriptionSaved: vi.fn<() => Promise<void>>(),
  removePushSubscriptionForThisDevice: vi.fn<() => Promise<void>>(),
  cancelRestTimer: vi.fn<() => Promise<void>>(),
  clearAppStorage: vi.fn<() => void>(),
}))

vi.mock('vue-router', () => ({
  RouterView: { template: '<div />' },
  useRoute: () => ({ name: 'home' }),
}))

vi.mock('@/components/RestTimer.vue', () => ({
  default: { template: '<div />' },
}))

vi.mock('@/components/IosInstallTutorialDialog.vue', () => ({
  default: { template: '<div />' },
}))

vi.mock('@/util/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn<
        (listener: AuthListener) => { data: { subscription: { unsubscribe: () => void } } }
      >((listener: AuthListener) => {
        mocks.authListener = listener
        return { data: { subscription: { unsubscribe: mocks.unsubscribe } } }
      }),
    },
  },
}))

vi.mock('@/composables/usePreferences', async () => {
  const { readonly, ref } = await import('vue')
  const preferences = ref({ show_rest_timer: true })
  return {
    usePreferences: () => ({
      preferences: readonly(preferences),
      loadFromDatabase: mocks.loadFromDatabase,
      resetToDefaults: mocks.resetToDefaults,
    }),
  }
})

vi.mock('@/composables/useRestTimer', () => ({
  useRestTimer: () => ({
    cancel: mocks.cancelRestTimer,
  }),
}))

vi.mock('@/util/push', () => ({
  keepPushSubscriptionSaved: mocks.keepPushSubscriptionSaved,
  removePushSubscriptionForThisDevice: mocks.removePushSubscriptionForThisDevice,
}))

vi.mock('@/util/appStorage', () => ({
  APP_STORAGE_PREFIX: 'gympad:',
  clearAppStorage: mocks.clearAppStorage,
}))

import App from '@/App.vue'

function sessionFor(userId: string): Session {
  return { user: { id: userId } } as Session
}

describe('App auth session synchronization', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    mocks.authListener = null
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('deduplicates INITIAL_SESSION and SIGNED_IN for the same user', () => {
    const wrapper = mount(App)
    expect(mocks.authListener).not.toBeNull()

    mocks.authListener!('INITIAL_SESSION', sessionFor('user-1'))
    mocks.authListener!('SIGNED_IN', sessionFor('user-1'))
    vi.runAllTimers()

    expect(mocks.loadFromDatabase).toHaveBeenCalledOnce()
    expect(mocks.keepPushSubscriptionSaved).toHaveBeenCalledOnce()

    wrapper.unmount()
    expect(mocks.unsubscribe).toHaveBeenCalledOnce()
  })

  it('loads again when signing back in after SIGNED_OUT', () => {
    const wrapper = mount(App)

    mocks.authListener!('INITIAL_SESSION', sessionFor('user-1'))
    vi.runAllTimers()
    mocks.authListener!('SIGNED_OUT', null)
    mocks.authListener!('SIGNED_IN', sessionFor('user-1'))
    vi.runAllTimers()

    expect(mocks.loadFromDatabase).toHaveBeenCalledTimes(2)
    expect(mocks.keepPushSubscriptionSaved).toHaveBeenCalledTimes(2)
    expect(mocks.resetToDefaults).toHaveBeenCalledOnce()
    expect(mocks.clearAppStorage).toHaveBeenCalledOnce()

    wrapper.unmount()
  })

  it('loads again when switching to a different user', () => {
    const wrapper = mount(App)

    mocks.authListener!('INITIAL_SESSION', sessionFor('user-1'))
    vi.runAllTimers()
    mocks.authListener!('SIGNED_IN', sessionFor('user-2'))
    vi.runAllTimers()

    expect(mocks.loadFromDatabase).toHaveBeenCalledTimes(2)
    expect(mocks.keepPushSubscriptionSaved).toHaveBeenCalledTimes(2)

    wrapper.unmount()
  })

  it('skips queued startup sync if SIGNED_OUT occurs before the timer runs', () => {
    const wrapper = mount(App)

    mocks.authListener!('INITIAL_SESSION', sessionFor('user-1'))
    mocks.authListener!('SIGNED_OUT', null)
    vi.runAllTimers()

    expect(mocks.loadFromDatabase).not.toHaveBeenCalled()
    expect(mocks.keepPushSubscriptionSaved).not.toHaveBeenCalled()

    wrapper.unmount()
  })
})
