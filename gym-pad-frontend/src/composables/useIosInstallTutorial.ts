import { readonly, ref } from 'vue'
import { dismissIosInstallBanner, isIosInstallBannerDismissed } from '@/util/iosInstall'

const tutorialOpen = ref(false)
const bannerDismissed = ref(isIosInstallBannerDismissed())

function openTutorial() {
    tutorialOpen.value = true
}

function closeTutorial() {
    tutorialOpen.value = false
}

function dismissBanner() {
    dismissIosInstallBanner()
    bannerDismissed.value = true
}

function syncDismissedFromStorage() {
    bannerDismissed.value = isIosInstallBannerDismissed()
}

export function useIosInstallTutorial() {
    return {
        tutorialOpen: readonly(tutorialOpen),
        bannerDismissed: readonly(bannerDismissed),
        openTutorial,
        closeTutorial,
        dismissBanner,
        syncDismissedFromStorage,
    }
}
