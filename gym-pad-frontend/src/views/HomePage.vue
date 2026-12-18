<script setup lang="ts">
import DashboardPage from '@/views/DashboardPage.vue'
import LandingPage from '@/views/LandingPage.vue'
import { useAuthSession } from '@/composables/useAuthSession'

const { signedIn } = useAuthSession()
</script>

<template>
  <DashboardPage v-if="signedIn" />
  <LandingPage v-else />
</template>
