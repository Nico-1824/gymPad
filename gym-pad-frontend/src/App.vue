<script setup lang="ts">
import { computed, onUnmounted, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import RestTimer from '@/components/RestTimer.vue'
import IosInstallTutorialDialog from '@/components/IosInstallTutorialDialog.vue'
import { useRestTimer } from '@/composables/useRestTimer'
import { usePreferences } from '@/composables/usePreferences'
import { useAuthSession } from '@/composables/useAuthSession'
import { useIosInstallTutorial } from '@/composables/useIosInstallTutorial'
import { supabase } from '@/util/supabase'
import { clearAppStorage } from '@/util/appStorage'
import { keepPushSubscriptionSaved, removePushSubscriptionForThisDevice } from '@/util/push'

const route = useRoute()
const restTimer = useRestTimer()
const iosInstallTutorial = useIosInstallTutorial()
const { preferences, loadFromDatabase, resetToDefaults } = usePreferences()
const { signedIn, setSignedIn } = useAuthSession()

function forgetPreviousAccount() {
  void restTimer.cancel()
  iosInstallTutorial.closeTutorial()
  void removePushSubscriptionForThisDevice()
  clearAppStorage()
  iosInstallTutorial.syncDismissedFromStorage()
  resetToDefaults()
}

function followSession() {
  let syncedUserId: string | null = null
  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((event, session) => {
    setSignedIn(Boolean(session))
    if (event === 'SIGNED_OUT') {
      syncedUserId = null
      forgetPreviousAccount()
      return
    }
    if (!session) {
      syncedUserId = null
      return
    }
    const sessionStarted = event === 'INITIAL_SESSION' || event === 'SIGNED_IN'
    const userId = session.user.id
    if (!sessionStarted || syncedUserId === userId) return
    syncedUserId = userId
    const runOutsideAuthCallbackToAvoidDeadlock = () =>
      setTimeout(() => {
        if (syncedUserId !== userId) return
        void loadFromDatabase()
        void keepPushSubscriptionSaved()
      }, 0)
    runOutsideAuthCallbackToAvoidDeadlock()
  })
  onUnmounted(() => subscription.unsubscribe())
}

followSession()
watch(
  () => preferences.value.show_rest_timer,
  (show) => {
    if (!show) void restTimer.cancel()
  },
)
const onSignedInPage = computed(() => signedIn.value && route.name !== 'login')
</script>

<template>
  <RouterView />
  <RestTimer v-if="onSignedInPage" />
  <IosInstallTutorialDialog
    v-if="onSignedInPage && iosInstallTutorial.tutorialOpen.value"
    @close="iosInstallTutorial.closeTutorial"
  />
</template>

<style scoped></style>
