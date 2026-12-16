<script setup lang="ts">
import { watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import RestTimer from '@/components/RestTimer.vue'
import { useRestTimer } from '@/composables/useRestTimer'
import { usePreferences } from '@/composables/usePreferences'
import { supabase } from '@/util/supabase'
import { clearAppStorage } from '@/util/appStorage'
import { keepPushSubscriptionSaved, removePushSubscriptionForThisDevice } from '@/util/push'

const route = useRoute()
const restTimer = useRestTimer()
const { preferences, loadFromDatabase, resetToDefaults } = usePreferences()

function forgetPreviousAccount() {
  void restTimer.cancel()
  void removePushSubscriptionForThisDevice()
  clearAppStorage()
  resetToDefaults()
}

function followSession() {
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') forgetPreviousAccount()
    const sessionStarted = event === 'INITIAL_SESSION' || event === 'SIGNED_IN'
    const runOutsideAuthCallbackToAvoidDeadlock = () =>
      setTimeout(() => {
        void loadFromDatabase()
        void keepPushSubscriptionSaved()
      }, 0)
    if (session && sessionStarted) runOutsideAuthCallbackToAvoidDeadlock()
  })
}

followSession()
watch(
  () => preferences.value.show_rest_timer,
  (show) => {
    if (!show) void restTimer.cancel()
  },
)
const onSignedInPage = () => route.meta.requiresAuth === true
</script>

<template>
  <RouterView />
  <RestTimer v-if="onSignedInPage()" />
</template>

<style scoped></style>
