<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { detectIosBrowser, type IosBrowser, type TutorialBrowser } from '@/util/iosInstall'

const props = defineProps<{
    detectedBrowser?: IosBrowser
}>()

const emit = defineEmits<{
    close: []
}>()

const resolvedBrowser = computed<IosBrowser>(() => props.detectedBrowser ?? detectIosBrowser())
const activeBrowser = ref<TutorialBrowser>(resolvedBrowser.value === 'chrome' ? 'chrome' : 'safari')
const showOpenInSupportedBrowserNote = computed(() => resolvedBrowser.value === 'other')
const dialogElement = ref<HTMLElement | null>(null)

function selectBrowser(browser: TutorialBrowser) {
    activeBrowser.value = browser
}

function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') emit('close')
}

onMounted(() => {
    document.addEventListener('keydown', handleKeydown)
    dialogElement.value?.focus()
})

onUnmounted(() => {
    document.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
    <div class="backdrop" @click.self="emit('close')">
        <div
            ref="dialogElement"
            class="surface dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-dialog-title"
            tabindex="-1"
        >
            <div class="dialog-header">
                <div class="dialog-heading">
                    <h2 id="ios-install-dialog-title">Add GymPad to your Home Screen</h2>
                    <p class="dialog-subtitle">
                        Open GymPad full-screen and get rest-timer alerts even when your screen is locked.
                    </p>
                </div>
                <button
                    type="button"
                    class="btn btn-ghost close-btn"
                    aria-label="Close tutorial"
                    @click="emit('close')"
                >
                    ✕
                </button>
            </div>

            <p v-if="showOpenInSupportedBrowserNote" class="browser-note" role="note">
                In-app and other iOS browsers can't add apps to your Home Screen. Open this page in Safari or Chrome
                first, then follow the steps below.
            </p>

            <div class="tabs" role="tablist" aria-label="iOS browser">
                <button
                    type="button"
                    role="tab"
                    class="tab"
                    :class="{ active: activeBrowser === 'safari' }"
                    :aria-selected="activeBrowser === 'safari'"
                    @click="selectBrowser('safari')"
                >
                    Safari
                </button>
                <button
                    type="button"
                    role="tab"
                    class="tab"
                    :class="{ active: activeBrowser === 'chrome' }"
                    :aria-selected="activeBrowser === 'chrome'"
                    @click="selectBrowser('chrome')"
                >
                    Chrome
                </button>
            </div>

            <ol class="steps">
                <li class="step">
                    <div class="step-head">
                        <span class="step-badge" aria-hidden="true">1</span>
                        <p v-if="activeBrowser === 'safari'" class="step-text">
                            Tap the <strong>Share</strong> button in Safari's bottom toolbar.
                        </p>
                        <p v-else class="step-text">
                            Tap the <strong>Share</strong> button in Chrome's top-right address bar.
                        </p>
                    </div>

                    <svg
                        v-if="activeBrowser === 'safari'"
                        class="step-mockup"
                        viewBox="0 0 320 132"
                        role="img"
                        aria-label="Safari bottom toolbar with the Share button highlighted in the center"
                    >
                        <rect x="4" y="4" width="312" height="124" rx="16" fill="#f5efe6" stroke="#dfd5c5" stroke-width="1.5" />
                        <rect x="20" y="14" width="112" height="8" rx="4" fill="#dfd5c5" opacity="0.7" />
                        <rect x="20" y="28" width="280" height="22" rx="8" fill="#ebe2d3" opacity="0.65" />

                        <rect x="5" y="54" width="310" height="73" rx="14" fill="#fffdf9" />
                        <line x1="5" y1="54" x2="315" y2="54" stroke="#dfd5c5" stroke-width="1.25" />

                        <rect x="26" y="62" width="268" height="24" rx="9" fill="#ebe2d3" />
                        <rect x="128" y="71" width="6" height="6" rx="1.2" fill="#8c8379" />
                        <path d="M129.5 71v-1.5a1.5 1.5 0 0 1 3 0V71" fill="none" stroke="#8c8379" stroke-width="1.2" />
                        <text x="140" y="78" fill="#57534e" font-family="Figtree, system-ui, sans-serif" font-size="11" font-weight="600">
                            gympad.app
                        </text>

                        <path d="M46 105l-5-4.5 5-4.5" fill="none" stroke="#8c8379" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                        <path d="M98 105l5-4.5-5-4.5" fill="none" stroke="#c8bba6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />

                        <circle cx="160" cy="100" r="17" fill="#fae5d3" stroke="#c2410c" stroke-width="2" />
                        <path d="M160 101v-9.5" fill="none" stroke="#c2410c" stroke-width="2" stroke-linecap="round" />
                        <path d="M156.5 94.5L160 91l3.5 3.5" fill="none" stroke="#c2410c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                        <path d="M155.5 97.5H154a1.5 1.5 0 0 0-1.5 1.5v7.5a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V99a1.5 1.5 0 0 0-1.5-1.5h-1.5" fill="none" stroke="#c2410c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />

                        <path d="M214 95.5h5.5a2 2 0 0 1 2 2v8a1.5 1.5 0 0 0-1.5-1.5H214zm15 0h-5.5a2 2 0 0 0-2 2v8a1.5 1.5 0 0 1 1.5-1.5h6z" fill="none" stroke="#8c8379" stroke-width="1.5" stroke-linejoin="round" />

                        <rect x="268" y="96.5" width="9.5" height="9.5" rx="2" fill="none" stroke="#8c8379" stroke-width="1.5" />
                        <path d="M271.5 96.5v-1.8a1.5 1.5 0 0 1 1.5-1.5h6.5a1.5 1.5 0 0 1 1.5 1.5v6.5a1.5 1.5 0 0 1-1.5 1.5h-1.8" fill="none" stroke="#8c8379" stroke-width="1.5" />

                        <rect x="116" y="120" width="88" height="3.5" rx="1.75" fill="#c8bba6" />
                    </svg>

                    <svg
                        v-else
                        class="step-mockup"
                        viewBox="0 0 320 132"
                        role="img"
                        aria-label="Chrome top address bar with the Share button highlighted on the right"
                    >
                        <rect x="4" y="4" width="312" height="124" rx="16" fill="#f5efe6" stroke="#dfd5c5" stroke-width="1.5" />
                        <rect x="5" y="5" width="310" height="72" rx="14" fill="#fffdf9" />
                        <line x1="5" y1="77" x2="315" y2="77" stroke="#dfd5c5" stroke-width="1.25" />

                        <text x="24" y="23" fill="#57534e" font-family="Figtree, system-ui, sans-serif" font-size="10.5" font-weight="700">
                            9:41
                        </text>
                        <rect x="274" y="15" width="18" height="8" rx="2" fill="none" stroke="#8c8379" stroke-width="1.2" />
                        <rect x="276" y="17" width="12" height="4" rx="1" fill="#8c8379" />

                        <rect x="18" y="33" width="284" height="34" rx="17" fill="#ebe2d3" />
                        <rect x="34" y="47" width="6.5" height="6.5" rx="1.2" fill="#8c8379" />
                        <path d="M35.5 47v-1.5a1.75 1.75 0 0 1 3.5 0V47" fill="none" stroke="#8c8379" stroke-width="1.2" />
                        <text x="48" y="54" fill="#1c1917" font-family="Figtree, system-ui, sans-serif" font-size="12" font-weight="600">
                            gympad.app
                        </text>

                        <circle cx="278" cy="50" r="16" fill="#fae5d3" stroke="#c2410c" stroke-width="2" />
                        <path d="M278 51v-9" fill="none" stroke="#c2410c" stroke-width="2" stroke-linecap="round" />
                        <path d="M274.5 45L278 41.5L281.5 45" fill="none" stroke="#c2410c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                        <path d="M273.5 47.5H272a1.5 1.5 0 0 0-1.5 1.5v7a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5h-1.5" fill="none" stroke="#c2410c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />

                        <rect x="20" y="90" width="96" height="8" rx="4" fill="#dfd5c5" opacity="0.8" />
                        <rect x="20" y="105" width="132" height="14" rx="6" fill="#ebe2d3" opacity="0.7" />
                        <rect x="164" y="105" width="136" height="14" rx="6" fill="#ebe2d3" opacity="0.7" />
                    </svg>
                </li>

                <li class="step">
                    <div class="step-head">
                        <span class="step-badge" aria-hidden="true">2</span>
                        <p class="step-text">
                            Scroll down the share sheet and tap <strong>Add to Home Screen</strong>.
                        </p>
                    </div>

                    <svg
                        class="step-mockup"
                        viewBox="0 0 320 140"
                        role="img"
                        aria-label="iOS share sheet with the Add to Home Screen option highlighted"
                    >
                        <rect x="4" y="4" width="312" height="132" rx="16" fill="#f5efe6" stroke="#dfd5c5" stroke-width="1.5" />
                        <rect x="142" y="11" width="36" height="4" rx="2" fill="#c8bba6" />

                        <rect x="20" y="23" width="24" height="24" rx="6" fill="#c2410c" />
                        <path d="M27 35h10" stroke="#fffdf9" stroke-width="2" stroke-linecap="round" />
                        <rect x="24.5" y="31.5" width="2.5" height="7" rx="1" fill="#fffdf9" />
                        <rect x="37" y="31.5" width="2.5" height="7" rx="1" fill="#fffdf9" />
                        <text x="52" y="34" fill="#1c1917" font-family="Figtree, system-ui, sans-serif" font-size="11.5" font-weight="700">
                            GymPad
                        </text>
                        <text x="52" y="45" fill="#57534e" font-family="Figtree, system-ui, sans-serif" font-size="9.5">
                            gympad.app
                        </text>
                        <circle cx="290" cy="35" r="9.5" fill="#ebe2d3" />
                        <path d="M287 32l6 6m0-6l-6 6" stroke="#57534e" stroke-width="1.5" stroke-linecap="round" />

                        <rect x="18" y="56" width="284" height="70" rx="12" fill="#fffdf9" stroke="#dfd5c5" stroke-width="1.25" />

                        <g opacity="0.45">
                            <text x="32" y="75" fill="#57534e" font-family="Figtree, system-ui, sans-serif" font-size="11.5" font-weight="500">
                                Copy
                            </text>
                            <rect x="275" y="65" width="9" height="11" rx="2" fill="none" stroke="#57534e" stroke-width="1.4" />
                            <path d="M278 65v-1.5a1.5 1.5 0 0 1 1.5-1.5h6a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H284" fill="none" stroke="#57534e" stroke-width="1.4" />
                        </g>

                        <line x1="28" y1="84" x2="292" y2="84" stroke="#ebe2d3" stroke-width="1" />

                        <rect x="22" y="88" width="276" height="34" rx="9" fill="#fae5d3" stroke="#c2410c" stroke-width="1.8" />
                        <text x="34" y="109" fill="#1c1917" font-family="Figtree, system-ui, sans-serif" font-size="12.5" font-weight="700">
                            Add to Home Screen
                        </text>
                        <rect x="271" y="96" width="18" height="18" rx="4.5" fill="none" stroke="#c2410c" stroke-width="1.8" />
                        <path d="M280 100.5v9M275.5 105h9" stroke="#c2410c" stroke-width="1.8" stroke-linecap="round" />
                    </svg>
                </li>

                <li class="step">
                    <div class="step-head">
                        <span class="step-badge" aria-hidden="true">3</span>
                        <p class="step-text">
                            Tap <strong>Add</strong> in the top right, then open GymPad from your Home Screen.
                        </p>
                    </div>

                    <svg
                        class="step-mockup"
                        viewBox="0 0 320 128"
                        role="img"
                        aria-label="Add to Home Screen confirmation sheet with the Add button highlighted in the top right"
                    >
                        <rect x="4" y="4" width="312" height="120" rx="16" fill="#f5efe6" stroke="#dfd5c5" stroke-width="1.5" />

                        <text x="22" y="33" fill="#57534e" font-family="Figtree, system-ui, sans-serif" font-size="11.5" font-weight="500">
                            Cancel
                        </text>
                        <text x="160" y="33" text-anchor="middle" fill="#1c1917" font-family="Figtree, system-ui, sans-serif" font-size="12" font-weight="700">
                            Add to Home Screen
                        </text>

                        <rect x="256" y="16" width="46" height="26" rx="13" fill="#fae5d3" stroke="#c2410c" stroke-width="2" />
                        <text x="279" y="33" text-anchor="middle" fill="#c2410c" font-family="Figtree, system-ui, sans-serif" font-size="12" font-weight="700">
                            Add
                        </text>

                        <rect x="18" y="52" width="284" height="58" rx="12" fill="#fffdf9" stroke="#dfd5c5" stroke-width="1.25" />

                        <rect x="30" y="61" width="40" height="40" rx="10" fill="#c2410c" />
                        <path d="M41 81h18" stroke="#fffdf9" stroke-width="2.6" stroke-linecap="round" />
                        <rect x="37" y="75" width="4" height="12" rx="1.4" fill="#fffdf9" />
                        <rect x="59" y="75" width="4" height="12" rx="1.4" fill="#fffdf9" />

                        <text x="84" y="77" fill="#1c1917" font-family="Figtree, system-ui, sans-serif" font-size="13.5" font-weight="700">
                            GymPad
                        </text>
                        <line x1="84" y1="84" x2="288" y2="84" stroke="#ebe2d3" stroke-width="1" />
                        <text x="84" y="98" fill="#57534e" font-family="Figtree, system-ui, sans-serif" font-size="10.5">
                            gympad.app
                        </text>
                    </svg>
                </li>
            </ol>

            <div class="actions">
                <button type="button" class="btn btn-primary" @click="emit('close')">Got it</button>
            </div>
        </div>
    </div>
</template>

<style scoped>
.backdrop {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding: 1rem;
    overflow-y: auto;
    background: rgb(28 25 23 / 0.45);
}

.dialog {
    width: 100%;
    max-width: 460px;
    margin-block: auto;
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    outline: none;
}

.dialog-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
}

.dialog-heading {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
}

.dialog-heading h2 {
    margin: 0;
    font-size: 1.2rem;
    font-weight: 650;
    letter-spacing: -0.015em;
    line-height: 1.25;
}

.dialog-subtitle {
    margin: 0;
    font-size: 0.9rem;
    color: var(--muted);
    line-height: 1.45;
}

.close-btn {
    flex-shrink: 0;
    margin: -0.25rem -0.35rem 0 0;
}

.browser-note {
    margin: 0;
    padding: 0.7rem 0.85rem;
    border: 1px solid #ecc999;
    border-radius: var(--radius-sm);
    background: var(--warning-bg);
    color: var(--warning);
    font-size: 0.88rem;
    font-weight: 500;
    line-height: 1.45;
}

.tabs {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.25rem;
    padding: 0.25rem;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--bg-subtle);
}

.tab {
    min-height: 2.5rem;
    padding: 0.45rem 0.75rem;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--muted);
    font: inherit;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s, color 0.15s, box-shadow 0.15s;
}

.tab.active {
    background: var(--card-bg);
    color: var(--text);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
}

.tab:focus-visible {
    outline: 2px solid var(--text);
    outline-offset: -2px;
}

.steps {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.95rem;
}

.step {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
}

.step-head {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
}

.step-badge {
    flex-shrink: 0;
    width: 1.55rem;
    height: 1.55rem;
    display: grid;
    place-items: center;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--accent-ink);
    font-size: 0.85rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
}

.step-text {
    margin: 0.05rem 0 0;
    font-size: 0.94rem;
    line-height: 1.4;
}

.step-mockup {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 12px;
}

.actions {
    display: flex;
    justify-content: flex-end;
    padding-top: 0.15rem;
}

@media (max-width: 480px) {
    .actions .btn {
        width: 100%;
    }
}
</style>
