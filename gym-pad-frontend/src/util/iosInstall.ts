import { APP_STORAGE_PREFIX } from '@/util/appStorage'

export type IosBrowser = 'safari' | 'chrome' | 'other'
export type TutorialBrowser = 'safari' | 'chrome'

export const IOS_INSTALL_DISMISSED_KEY = `${APP_STORAGE_PREFIX}ios-install-dismissed`

const DISMISSED_VALUE = '1'
const NON_SAFARI_IOS_PATTERN =
    /FxiOS|EdgiOS|OPiOS|DuckDuckGo|Brave|FBAN|FBAV|Instagram|Line\/|MicroMessenger|Twitter|LinkedInApp|Snapchat|WhatsApp|GSA\//i

export function isAppleMobileDevice(): boolean {
    const iPadOsPretendingToBeAMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
    return /iPad|iPhone|iPod/.test(navigator.userAgent) || iPadOsPretendingToBeAMac
}

export function isOpenedFromHomeScreen(): boolean {
    const legacyIosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
    return window.matchMedia?.('(display-mode: standalone)').matches || legacyIosStandalone
}

export function needsHomeScreenInstall(): boolean {
    return isAppleMobileDevice() && !isOpenedFromHomeScreen()
}

export function detectIosBrowser(userAgent: string = navigator.userAgent): IosBrowser {
    if (/CriOS/i.test(userAgent)) return 'chrome'
    if (NON_SAFARI_IOS_PATTERN.test(userAgent)) return 'other'
    if (/Safari/i.test(userAgent) && /Version\//i.test(userAgent)) return 'safari'
    return 'other'
}

export function isIosInstallBannerDismissed(): boolean {
    try {
        return localStorage.getItem(IOS_INSTALL_DISMISSED_KEY) === DISMISSED_VALUE
    } catch {
        return false
    }
}

export function dismissIosInstallBanner(): void {
    try {
        localStorage.setItem(IOS_INSTALL_DISMISSED_KEY, DISMISSED_VALUE)
    } catch {
        return
    }
}
