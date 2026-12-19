import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import IosInstallTutorialDialog from '@/components/IosInstallTutorialDialog.vue'
import RestTimer from '@/components/RestTimer.vue'
import DashboardPage from '@/views/DashboardPage.vue'
import SettingsPage from '@/views/SettingsPage.vue'
import { useIosInstallTutorial } from '@/composables/useIosInstallTutorial'
import { IOS_INSTALL_DISMISSED_KEY } from '@/util/iosInstall'

vi.mock('@/components/AppHeader.vue', () => ({
    default: { template: '<header>GymPad</header>' },
}))

vi.mock('@/api/workouts', () => ({
    listWorkouts: vi.fn(async () => []),
    createWorkout: vi.fn(),
    createWorkoutWithExercises: vi.fn(),
    renameWorkout: vi.fn(),
    deleteWorkoutAndItsExercises: vi.fn(),
    errorMessage: (err: unknown) => (err instanceof Error ? err.message : String(err)),
}))

vi.mock('@/api/metrics', () => ({
    listExerciseWeightLogs: vi.fn(async () => []),
}))

vi.mock('@/api/oauth', () => ({
    listConnectedApps: vi.fn(async () => []),
    revokeConnectedApp: vi.fn(),
}))

vi.mock('@/util/workoutCompletion', () => ({
    flushPendingCompletions: vi.fn(async () => {}),
}))

vi.mock('@/composables/usePreferences', () => ({
    usePreferences: () => ({
        preferences: ref({ show_rest_timer: true }),
        update: vi.fn(async () => {}),
    }),
}))

const mockTimerRunning = ref(true)
const mockTimerFinished = ref(false)
const mockTimerMinimized = ref(false)

vi.mock('@/composables/useRestTimer', () => ({
    useRestTimer: () => ({
        running: mockTimerRunning,
        finished: mockTimerFinished,
        minimizedToPill: mockTimerMinimized,
        remainingSeconds: ref(75),
        elapsedFraction: ref(0.2),
        label: ref('Bench Press'),
        addSeconds: vi.fn(),
        minimizeToPill: vi.fn(),
        expandFromPill: vi.fn(),
        cancel: vi.fn(),
        dismiss: vi.fn(),
    }),
}))

const SAFARI_IPHONE_UA =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const CHROME_IPHONE_UA =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1'
const DESKTOP_MAC_UA =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'

const originalUserAgent = navigator.userAgent
const originalPlatform = navigator.platform
const originalMaxTouchPoints = navigator.maxTouchPoints
const originalStandalone = (navigator as Navigator & { standalone?: boolean }).standalone
const originalMatchMedia = window.matchMedia

function stubEnvironment(options: {
    userAgent: string
    platform?: string
    maxTouchPoints?: number
    standalone?: boolean
}) {
    Object.defineProperty(navigator, 'userAgent', { value: options.userAgent, configurable: true })
    Object.defineProperty(navigator, 'platform', { value: options.platform ?? 'iPhone', configurable: true })
    Object.defineProperty(navigator, 'maxTouchPoints', {
        value: options.maxTouchPoints ?? 5,
        configurable: true,
    })
    Object.defineProperty(navigator, 'standalone', { value: options.standalone ?? false, configurable: true })
    window.matchMedia = vi.fn((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
    }))
}

describe('IosInstallTutorialDialog', () => {
    beforeEach(() => {
        localStorage.clear()
        const tutorial = useIosInstallTutorial()
        tutorial.closeTutorial()
        tutorial.syncDismissedFromStorage()
    })

    afterEach(() => {
        Object.defineProperty(navigator, 'userAgent', { value: originalUserAgent, configurable: true })
        Object.defineProperty(navigator, 'platform', { value: originalPlatform, configurable: true })
        Object.defineProperty(navigator, 'maxTouchPoints', { value: originalMaxTouchPoints, configurable: true })
        Object.defineProperty(navigator, 'standalone', { value: originalStandalone, configurable: true })
        window.matchMedia = originalMatchMedia
        document.body.innerHTML = ''
        vi.restoreAllMocks()
    })

    it('defaults to Safari visual steps on Safari and allows switching to Chrome', async () => {
        stubEnvironment({ userAgent: SAFARI_IPHONE_UA })
        const wrapper = mount(IosInstallTutorialDialog, { attachTo: document.body })

        expect(wrapper.find('[role="note"]').exists()).toBe(false)
        expect(wrapper.text()).toContain("Safari's bottom toolbar")
        expect(wrapper.find('svg[aria-label*="Safari bottom toolbar"]').exists()).toBe(true)
        expect(wrapper.findAll('li.step')).toHaveLength(3)

        const chromeTab = wrapper.findAll('[role="tab"]').find((tab) => tab.text() === 'Chrome')
        await chromeTab?.trigger('click')

        expect(wrapper.text()).toContain("Chrome's top-right address bar")
        expect(wrapper.find('svg[aria-label*="Chrome top address bar"]').exists()).toBe(true)
        wrapper.unmount()
    })

    it('defaults to Chrome visual steps when opened in Chrome on iOS', () => {
        stubEnvironment({ userAgent: CHROME_IPHONE_UA })
        const wrapper = mount(IosInstallTutorialDialog, { attachTo: document.body })

        const chromeTab = wrapper.findAll('[role="tab"]').find((tab) => tab.text() === 'Chrome')
        expect(chromeTab?.attributes('aria-selected')).toBe('true')
        expect(wrapper.text()).toContain("Chrome's top-right address bar")
        expect(wrapper.find('svg[aria-label*="Chrome top address bar"]').exists()).toBe(true)
        wrapper.unmount()
    })

    it('shows the open-in-Safari-or-Chrome note for other and in-app iOS browsers', () => {
        const wrapper = mount(IosInstallTutorialDialog, {
            props: { detectedBrowser: 'other' },
            attachTo: document.body,
        })

        expect(wrapper.get('[role="note"]').text()).toContain('Open this page in Safari or Chrome first')
        expect(wrapper.text()).toContain("Safari's bottom toolbar")
        wrapper.unmount()
    })

    it('emits close on button click, backdrop click, and Escape key', async () => {
        const wrapper = mount(IosInstallTutorialDialog, {
            props: { detectedBrowser: 'safari' },
            attachTo: document.body,
        })

        await wrapper.get('button[aria-label="Close tutorial"]').trigger('click')
        await wrapper.get('button.btn-primary').trigger('click')
        await wrapper.get('.backdrop').trigger('click')
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))

        expect(wrapper.emitted('close')).toHaveLength(4)
        wrapper.unmount()
    })
})

describe('iOS install tutorial entry points', () => {
    beforeEach(() => {
        localStorage.clear()
        const tutorial = useIosInstallTutorial()
        tutorial.closeTutorial()
        tutorial.syncDismissedFromStorage()
    })

    afterEach(() => {
        Object.defineProperty(navigator, 'userAgent', { value: originalUserAgent, configurable: true })
        Object.defineProperty(navigator, 'platform', { value: originalPlatform, configurable: true })
        Object.defineProperty(navigator, 'maxTouchPoints', { value: originalMaxTouchPoints, configurable: true })
        Object.defineProperty(navigator, 'standalone', { value: originalStandalone, configurable: true })
        window.matchMedia = originalMatchMedia
        vi.restoreAllMocks()
    })

    it('shows the Dashboard banner on iOS browser, opens the tutorial, and persists dismissal', async () => {
        stubEnvironment({ userAgent: SAFARI_IPHONE_UA })
        const tutorial = useIosInstallTutorial()
        const wrapper = mount(DashboardPage)
        await flushPromises()

        expect(wrapper.find('aside.install-banner').exists()).toBe(true)

        await wrapper.get('button.banner-cta').trigger('click')
        expect(tutorial.tutorialOpen.value).toBe(true)

        await wrapper.get('button[aria-label="Dismiss Home Screen guide"]').trigger('click')
        expect(wrapper.find('aside.install-banner').exists()).toBe(false)
        expect(localStorage.getItem(IOS_INSTALL_DISMISSED_KEY)).toBe('1')
    })

    it('hides the Dashboard banner on desktop and standalone iOS', async () => {
        stubEnvironment({ userAgent: DESKTOP_MAC_UA, platform: 'MacIntel', maxTouchPoints: 0 })
        const desktopWrapper = mount(DashboardPage)
        await flushPromises()
        expect(desktopWrapper.find('aside.install-banner').exists()).toBe(false)

        stubEnvironment({ userAgent: SAFARI_IPHONE_UA, standalone: true })
        const standaloneWrapper = mount(DashboardPage)
        await flushPromises()
        expect(standaloneWrapper.find('aside.install-banner').exists()).toBe(false)
    })

    it('lets users open the tutorial from the RestTimer hint on iOS browser', async () => {
        stubEnvironment({ userAgent: SAFARI_IPHONE_UA })
        const tutorial = useIosInstallTutorial()
        const wrapper = mount(RestTimer)

        const trigger = wrapper.get('button.hint-link')
        expect(trigger.text()).toBe('See how')

        await trigger.trigger('click')
        expect(tutorial.tutorialOpen.value).toBe(true)
    })

    it('hides the RestTimer install hint on non-iOS browsers', () => {
        stubEnvironment({ userAgent: DESKTOP_MAC_UA, platform: 'MacIntel', maxTouchPoints: 0 })
        const wrapper = mount(RestTimer)

        expect(wrapper.find('button.hint-link').exists()).toBe(false)
    })

    it('shows the Add to Home Screen guide in Settings only when install is needed', async () => {
        stubEnvironment({ userAgent: SAFARI_IPHONE_UA })
        const tutorial = useIosInstallTutorial()
        const iosWrapper = mount(SettingsPage)
        await flushPromises()

        const viewGuideButton = iosWrapper.findAll('button').find((button) => button.text() === 'View guide')
        expect(viewGuideButton).toBeDefined()
        await viewGuideButton?.trigger('click')
        expect(tutorial.tutorialOpen.value).toBe(true)

        stubEnvironment({ userAgent: DESKTOP_MAC_UA, platform: 'MacIntel', maxTouchPoints: 0 })
        const desktopWrapper = mount(SettingsPage)
        await flushPromises()
        expect(desktopWrapper.text()).not.toContain('Add to Home Screen')
    })
})
