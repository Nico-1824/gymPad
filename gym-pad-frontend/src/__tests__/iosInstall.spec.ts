import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAppStorage } from '@/util/appStorage'
import {
    detectIosBrowser,
    dismissIosInstallBanner,
    IOS_INSTALL_DISMISSED_KEY,
    isAppleMobileDevice,
    isIosInstallBannerDismissed,
    isOpenedFromHomeScreen,
    needsHomeScreenInstall,
} from '@/util/iosInstall'

const SAFARI_IPHONE_UA =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const CHROME_IPHONE_UA =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1'
const FIREFOX_IPHONE_UA =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/131.0 Mobile/15E148 Safari/605.1.15'
const INSTAGRAM_IPHONE_UA =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 Instagram 350.0.0.29.93'
const WKWEBVIEW_IPHONE_UA =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
const DESKTOP_MAC_UA =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
const ANDROID_CHROME_UA =
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'

const originalUserAgent = navigator.userAgent
const originalPlatform = navigator.platform
const originalMaxTouchPoints = navigator.maxTouchPoints
const originalStandalone = (navigator as Navigator & { standalone?: boolean }).standalone
const originalMatchMedia = window.matchMedia

function stubDevice(options: {
    userAgent: string
    platform?: string
    maxTouchPoints?: number
    standalone?: boolean
    displayModeStandalone?: boolean
}) {
    Object.defineProperty(navigator, 'userAgent', { value: options.userAgent, configurable: true })
    Object.defineProperty(navigator, 'platform', { value: options.platform ?? 'iPhone', configurable: true })
    Object.defineProperty(navigator, 'maxTouchPoints', {
        value: options.maxTouchPoints ?? 5,
        configurable: true,
    })
    Object.defineProperty(navigator, 'standalone', { value: options.standalone, configurable: true })
    window.matchMedia = vi.fn((query: string) => ({
        matches: query === '(display-mode: standalone)' && Boolean(options.displayModeStandalone),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
    }))
}

describe('iosInstall utilities', () => {
    beforeEach(() => {
        localStorage.clear()
    })

    afterEach(() => {
        Object.defineProperty(navigator, 'userAgent', { value: originalUserAgent, configurable: true })
        Object.defineProperty(navigator, 'platform', { value: originalPlatform, configurable: true })
        Object.defineProperty(navigator, 'maxTouchPoints', { value: originalMaxTouchPoints, configurable: true })
        Object.defineProperty(navigator, 'standalone', { value: originalStandalone, configurable: true })
        window.matchMedia = originalMatchMedia
        vi.restoreAllMocks()
    })

    it('detects iPhone and iPadOS devices outside standalone mode as needing install', () => {
        stubDevice({ userAgent: SAFARI_IPHONE_UA })
        expect(isAppleMobileDevice()).toBe(true)
        expect(isOpenedFromHomeScreen()).toBe(false)
        expect(needsHomeScreenInstall()).toBe(true)

        stubDevice({ userAgent: DESKTOP_MAC_UA, platform: 'MacIntel', maxTouchPoints: 5 })
        expect(isAppleMobileDevice()).toBe(true)
        expect(needsHomeScreenInstall()).toBe(true)
    })

    it('suppresses install prompt on desktop, Android, and installed iOS web apps', () => {
        stubDevice({ userAgent: DESKTOP_MAC_UA, platform: 'MacIntel', maxTouchPoints: 0 })
        expect(needsHomeScreenInstall()).toBe(false)

        stubDevice({ userAgent: ANDROID_CHROME_UA, platform: 'Linux armv8l', maxTouchPoints: 5 })
        expect(needsHomeScreenInstall()).toBe(false)

        stubDevice({ userAgent: SAFARI_IPHONE_UA, standalone: true })
        expect(isOpenedFromHomeScreen()).toBe(true)
        expect(needsHomeScreenInstall()).toBe(false)

        stubDevice({ userAgent: SAFARI_IPHONE_UA, displayModeStandalone: true })
        expect(isOpenedFromHomeScreen()).toBe(true)
        expect(needsHomeScreenInstall()).toBe(false)
    })

    it('distinguishes Safari, Chrome, and other or in-app iOS browsers', () => {
        expect(detectIosBrowser(SAFARI_IPHONE_UA)).toBe('safari')
        expect(detectIosBrowser(CHROME_IPHONE_UA)).toBe('chrome')
        expect(detectIosBrowser(FIREFOX_IPHONE_UA)).toBe('other')
        expect(detectIosBrowser(INSTAGRAM_IPHONE_UA)).toBe('other')
        expect(detectIosBrowser(WKWEBVIEW_IPHONE_UA)).toBe('other')
    })

    it('persists banner dismissal under the gympad prefix and resets on clearAppStorage', () => {
        expect(IOS_INSTALL_DISMISSED_KEY.startsWith('gympad:')).toBe(true)
        expect(isIosInstallBannerDismissed()).toBe(false)

        dismissIosInstallBanner()
        expect(isIosInstallBannerDismissed()).toBe(true)

        clearAppStorage()
        expect(isIosInstallBannerDismissed()).toBe(false)
    })
})
