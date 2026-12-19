<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppHeader from '@/components/AppHeader.vue'
import { usePreferences } from '@/composables/usePreferences'
import { useIosInstallTutorial } from '@/composables/useIosInstallTutorial'
import { needsHomeScreenInstall } from '@/util/iosInstall'
import { errorMessage } from '@/api/workouts'
import { listConnectedApps, revokeConnectedApp, type ConnectedAppGrant } from '@/api/oauth'

const { preferences, update } = usePreferences()
const iosInstallTutorial = useIosInstallTutorial()
const showInstallGuide = computed(() => needsHomeScreenInstall())
const saving = ref(false)
const saveError = ref('')

const connectedApps = ref<ConnectedAppGrant[]>([])
const loadingApps = ref(true)
const appsError = ref('')
const revokingClientId = ref<string | null>(null)

async function setShowRestTimer(event: Event) {
    const show = (event.target as HTMLInputElement).checked
    saving.value = true
    saveError.value = ''
    try {
        await update({ show_rest_timer: show })
    } catch (err) {
        saveError.value = `Couldn't save your setting: ${errorMessage(err)}`
    } finally {
        saving.value = false
    }
}

async function loadConnectedApps() {
    loadingApps.value = true
    appsError.value = ''
    try {
        connectedApps.value = await listConnectedApps()
    } catch (err) {
        appsError.value = `Couldn't load connected apps: ${errorMessage(err)}`
    } finally {
        loadingApps.value = false
    }
}

async function revokeApp(clientId: string) {
    if (revokingClientId.value) return
    revokingClientId.value = clientId
    appsError.value = ''
    try {
        await revokeConnectedApp(clientId)
        connectedApps.value = connectedApps.value.filter((grant) => grant.client.id !== clientId)
    } catch (err) {
        appsError.value = `Couldn't revoke access: ${errorMessage(err)}`
    } finally {
        revokingClientId.value = null
    }
}

function formatGrantedDate(isoTimestamp: string): string {
    const parsed = new Date(isoTimestamp)
    if (Number.isNaN(parsed.getTime())) return ''
    return parsed.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

onMounted(loadConnectedApps)
</script>

<template>
    <div class="page">
        <AppHeader />

        <main class="page-column">
            <h1 class="page-title">Settings</h1>

            <p v-if="saveError" class="error-banner" role="alert">{{ saveError }}</p>

            <label class="surface setting">
                <span class="setting-text">
                    <span class="setting-name">Rest timer</span>
                    <span class="setting-description">Show rest timer after completing a set</span>
                </span>
                <input
                    type="checkbox"
                    role="switch"
                    class="switch"
                    :checked="preferences.show_rest_timer"
                    :disabled="saving"
                    @change="setShowRestTimer"
                />
            </label>

            <div v-if="showInstallGuide" class="surface setting install-setting">
                <span class="setting-text">
                    <span class="setting-name">Add to Home Screen</span>
                    <span class="setting-description">Visual guide for full-screen mode and rest-timer alerts</span>
                </span>
                <button type="button" class="btn btn-secondary" @click="iosInstallTutorial.openTutorial">
                    View guide
                </button>
            </div>

            <section class="surface connected-apps" aria-labelledby="connected-apps-heading">
                <div class="section-header">
                    <h3 id="connected-apps-heading" class="setting-name">Connected apps</h3>
                    <span class="setting-description">AI assistants authorized to import workouts</span>
                </div>

                <p v-if="appsError" class="error-banner" role="alert">{{ appsError }}</p>

                <div v-if="loadingApps" class="apps-skeleton" aria-busy="true">
                    <div class="skeleton-line short"></div>
                </div>

                <p v-else-if="connectedApps.length === 0 && !appsError" class="empty-apps">
                    No connected apps.
                </p>

                <ul v-else-if="connectedApps.length > 0" class="app-list">
                    <li v-for="grant in connectedApps" :key="grant.client.id" class="app-row">
                        <div class="app-info">
                            <span class="app-name">{{ grant.client.name }}</span>
                            <span v-if="formatGrantedDate(grant.granted_at)" class="setting-description">
                                Connected {{ formatGrantedDate(grant.granted_at) }}
                            </span>
                        </div>
                        <button
                            type="button"
                            class="btn btn-ghost danger"
                            :disabled="revokingClientId === grant.client.id"
                            @click="revokeApp(grant.client.id)"
                        >
                            {{ revokingClientId === grant.client.id ? 'Revoking…' : 'Revoke' }}
                        </button>
                    </li>
                </ul>
            </section>
        </main>
    </div>
</template>

<style scoped>
.page-title {
    margin: 0;
    font-size: clamp(1.45rem, 5vw, 1.85rem);
    font-weight: 640;
    letter-spacing: -0.02em;
}

.setting {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    cursor: pointer;
}

.install-setting {
    cursor: default;
}

.setting-text,
.section-header,
.app-info {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
}

.setting-name {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
}

.setting-description {
    color: var(--muted);
    font-size: 0.9rem;
}

.connected-apps {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
}

.empty-apps {
    margin: 0;
    color: var(--muted);
    font-size: 0.9rem;
}

.app-list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
}

.app-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding-top: 0.65rem;
    border-top: 1px solid var(--border);
}

.app-name {
    font-weight: 600;
    overflow-wrap: anywhere;
}

.switch {
    appearance: none;
    position: relative;
    flex-shrink: 0;
    width: 3rem;
    height: 1.75rem;
    margin: 0;
    border-radius: 999px;
    background: var(--border);
    cursor: pointer;
    transition: background 0.15s;
}

.switch::after {
    content: '';
    position: absolute;
    top: 0.2rem;
    left: 0.2rem;
    width: 1.35rem;
    height: 1.35rem;
    border-radius: 50%;
    background: white;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
    transition: transform 0.15s;
}

.switch:checked {
    background: var(--accent);
}

.switch:checked::after {
    transform: translateX(1.25rem);
}

.switch:focus-visible {
    outline: 2px solid var(--accent-hover);
    outline-offset: 2px;
}

.switch:disabled {
    opacity: 0.6;
    cursor: wait;
}

@media (prefers-reduced-motion: reduce) {
    .switch,
    .switch::after {
        transition: none;
    }
}
</style>
