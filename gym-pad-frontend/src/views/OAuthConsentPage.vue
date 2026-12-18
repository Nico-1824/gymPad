<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import type { OAuthAuthorizationDetails } from '@supabase/supabase-js'
import AppHeader from '@/components/AppHeader.vue'
import {
    approveOAuthAuthorization,
    denyOAuthAuthorization,
    getOAuthAuthorizationDetails,
} from '@/api/oauth'
import { errorMessage } from '@/api/workouts'
import { isSafeOAuthCallbackUrl, navigateToExternalUrl } from '@/util/safeRedirect'

const route = useRoute()
const loading = ref(true)
const deciding = ref(false)
const errorMsg = ref('')
const details = ref<OAuthAuthorizationDetails | null>(null)

const authorizationId = computed(() => {
    const raw = route.query.authorization_id
    const value = Array.isArray(raw) ? raw[0] : raw
    return typeof value === 'string' ? value.trim() : ''
})

const requestedScopes = computed(() => {
    const scope = details.value?.scope?.trim()
    if (!scope) return []
    return scope.split(/\s+/).filter(Boolean)
})

function redirectToClient(redirectUrl: string) {
    if (!isSafeOAuthCallbackUrl(redirectUrl)) {
        errorMsg.value = 'Received an invalid callback URL from the authorization server.'
        return
    }
    navigateToExternalUrl(redirectUrl)
}

async function loadAuthorization() {
    if (!authorizationId.value) {
        errorMsg.value = 'Missing authorization request ID.'
        loading.value = false
        return
    }

    loading.value = true
    errorMsg.value = ''
    try {
        const result = await getOAuthAuthorizationDetails(authorizationId.value)
        if (!('authorization_id' in result)) {
            redirectToClient(result.redirect_url)
            return
        }
        details.value = result
    } catch (err) {
        errorMsg.value = errorMessage(err)
    } finally {
        loading.value = false
    }
}

async function approve() {
    if (!authorizationId.value || deciding.value) return
    deciding.value = true
    errorMsg.value = ''
    try {
        const redirectUrl = await approveOAuthAuthorization(authorizationId.value)
        redirectToClient(redirectUrl)
    } catch (err) {
        errorMsg.value = errorMessage(err)
        deciding.value = false
    }
}

async function deny() {
    if (!authorizationId.value || deciding.value) return
    deciding.value = true
    errorMsg.value = ''
    try {
        const redirectUrl = await denyOAuthAuthorization(authorizationId.value)
        redirectToClient(redirectUrl)
    } catch (err) {
        errorMsg.value = errorMessage(err)
        deciding.value = false
    }
}

onMounted(loadAuthorization)
</script>

<template>
    <div class="page">
        <AppHeader />

        <div class="page-column">
            <div v-if="loading" class="surface">
                <div class="skeleton-line title"></div>
                <div class="skeleton-line"></div>
                <div class="skeleton-line short"></div>
            </div>

            <div v-else-if="errorMsg && !details" class="surface state-card error" role="alert">
                <div class="state-icon" aria-hidden="true">!</div>
                <h2>Couldn't connect app</h2>
                <p>{{ errorMsg }}</p>
                <RouterLink to="/" class="btn btn-secondary">Back to GymPad</RouterLink>
            </div>

            <section v-else-if="details" class="surface consent-card">
                <h2 class="consent-title">Connect {{ details.client.name }}?</h2>
                <p class="consent-lead">
                    <strong>{{ details.client.name }}</strong> wants to access your GymPad account so it can
                    import and update your workouts.
                </p>

                <p v-if="errorMsg" class="error-banner" role="alert">{{ errorMsg }}</p>

                <dl class="consent-meta">
                    <div>
                        <dt>Signed in as</dt>
                        <dd>{{ details.user.email }}</dd>
                    </div>
                    <div>
                        <dt>Redirects to</dt>
                        <dd class="mono">{{ details.redirect_uri }}</dd>
                    </div>
                    <div v-if="requestedScopes.length">
                        <dt>Requested access</dt>
                        <dd>
                            <ul class="scope-list">
                                <li v-for="scope in requestedScopes" :key="scope">{{ scope }}</li>
                            </ul>
                        </dd>
                    </div>
                </dl>

                <div class="consent-actions">
                    <button type="button" class="btn btn-secondary" :disabled="deciding" @click="deny">
                        Deny
                    </button>
                    <button type="button" class="btn btn-primary" :disabled="deciding" @click="approve">
                        {{ deciding ? 'Connecting…' : 'Approve' }}
                    </button>
                </div>
            </section>
        </div>
    </div>
</template>

<style scoped>
.consent-card {
    display: flex;
    flex-direction: column;
    gap: 1rem;
}

.consent-title {
    margin: 0;
    font-size: clamp(1.25rem, 5vw, 1.5rem);
}

.consent-lead {
    margin: 0;
    color: var(--muted);
    line-height: 1.45;
}

.consent-lead strong {
    color: var(--text);
}

.consent-meta {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    margin: 0;
    padding: 0.85rem 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--chip-bg);
}

.consent-meta dt {
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
}

.consent-meta dd {
    margin: 0.2rem 0 0;
    overflow-wrap: anywhere;
}

.mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.85rem;
}

.scope-list {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0.25rem 0 0;
    padding: 0;
    list-style: none;
}

.scope-list li {
    padding: 0.2rem 0.55rem;
    border-radius: 999px;
    background: white;
    border: 1px solid var(--border);
    font-size: 0.8rem;
    font-weight: 600;
}

.consent-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
}

@media (max-width: 480px) {
    .consent-actions .btn {
        flex: 1;
    }
}
</style>
