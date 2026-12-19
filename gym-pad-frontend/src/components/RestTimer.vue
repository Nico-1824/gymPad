<script setup lang="ts">
import { computed } from 'vue'
import { useRestTimer } from '@/composables/useRestTimer'
import { useIosInstallTutorial } from '@/composables/useIosInstallTutorial'
import { needsHomeScreenInstall, userTurnedNotificationsOff } from '@/util/alerts'

const timer = useRestTimer()
const iosInstallTutorial = useIosInstallTutorial()

const RADIUS = 26
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

const time = computed(() => {
    const s = timer.remainingSeconds.value
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
})

const showInstallHint = computed(() => needsHomeScreenInstall())
const showNotificationsOffHint = computed(() => !showInstallHint.value && userTurnedNotificationsOff())
</script>

<template>
    <div v-if="timer.finished.value" class="rest-panel rest-done" role="status">
        <span class="done-text">Rest over — ready for your next set.</span>
        <button type="button" class="btn btn-ghost" @click="timer.dismiss">Dismiss</button>
    </div>

    <div v-else-if="timer.running.value && timer.minimizedToPill.value" class="rest-pill">
        <button type="button" class="pill-main" aria-label="Show rest timer" @click="timer.expandFromPill">
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <circle cx="10" cy="11" r="6.5" />
                <path d="M10 8v3l2 1.5M8 2.5h4" stroke-linecap="round" />
            </svg>
            <span class="pill-time">{{ time }}</span>
        </button>
        <button type="button" class="pill-cancel" aria-label="Cancel rest timer" @click="timer.cancel">×</button>
    </div>

    <section v-else-if="timer.running.value" class="rest-panel" aria-label="Rest timer">
        <div class="rest-top">
            <svg class="ring" viewBox="0 0 60 60" aria-hidden="true">
                <circle class="ring-track" cx="30" cy="30" :r="RADIUS" />
                <circle
                    class="ring-fill"
                    cx="30"
                    cy="30"
                    :r="RADIUS"
                    :stroke-dasharray="CIRCUMFERENCE"
                    :stroke-dashoffset="CIRCUMFERENCE * timer.elapsedFraction.value"
                />
            </svg>
            <div class="rest-info">
                <span class="rest-time" role="timer">{{ time }}</span>
                <span class="rest-label">Rest<template v-if="timer.label.value"> · {{ timer.label.value }}</template></span>
            </div>
        </div>

        <div class="rest-actions">
            <button type="button" class="btn btn-secondary" @click="timer.addSeconds(-15)">−15s</button>
            <button type="button" class="btn btn-secondary" @click="timer.addSeconds(15)">+15s</button>
            <span class="spacer"></span>
            <button type="button" class="btn btn-ghost" @click="timer.minimizeToPill">Hide</button>
            <button type="button" class="btn btn-primary" @click="timer.cancel">Skip</button>
        </div>

        <p v-if="showInstallHint" class="hint">
            Tip: add GymPad to your Home Screen to get an alert when your rest ends.
            <button type="button" class="hint-link" @click="iosInstallTutorial.openTutorial">See how</button>
        </p>
        <p v-else-if="showNotificationsOffHint" class="hint">
            Notifications are off for GymPad, so you won't get an alert when your rest ends. You can turn them on in
            your settings.
        </p>
    </section>

    <div
        v-if="timer.running.value || timer.finished.value"
        class="keep-last-card-above-timer"
        :class="{ small: timer.minimizedToPill.value || timer.finished.value }"
        aria-hidden="true"
    ></div>
</template>

<style scoped>
.rest-panel {
    position: fixed;
    left: 50%;
    bottom: max(1rem, env(safe-area-inset-bottom));
    transform: translateX(-50%);
    z-index: 50;
    width: min(560px, calc(100% - 2rem));
    padding: 1rem 1.25rem;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-lg);
    background: var(--card-bg);
    box-shadow: var(--shadow-raised);
    animation: slide-up 0.25s ease-out;
}

@keyframes slide-up {
    from {
        opacity: 0;
        transform: translate(-50%, 1rem);
    }
}

@media (prefers-reduced-motion: reduce) {
    .rest-panel {
        animation: none;
    }
}

.rest-top {
    display: flex;
    align-items: center;
    gap: 1rem;
}

.ring {
    width: 3.75rem;
    height: 3.75rem;
    flex-shrink: 0;
    transform: rotate(-90deg); /* start the ring at 12 o'clock */
}

.ring circle {
    fill: none;
    stroke-width: 6;
}

.ring-track {
    stroke: var(--chip-bg);
}

.ring-fill {
    stroke: var(--accent);
    stroke-linecap: round;
    transition: stroke-dashoffset 0.25s linear;
}

.rest-info {
    display: flex;
    flex-direction: column;
    min-width: 0;
}

.rest-time {
    font-size: 2rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums; /* digits don't jiggle as they change */
    line-height: 1.1;
}

.rest-label {
    color: var(--muted);
    font-size: 0.9rem;
    overflow-wrap: anywhere;
}

.rest-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-top: 0.85rem;
}

.spacer {
    flex: 1;
}

.hint {
    margin: 0.75rem 0 0;
    font-size: 0.8rem;
    color: var(--muted);
}

.hint-link {
    padding: 0;
    margin-left: 0.25rem;
    border: none;
    background: none;
    color: var(--accent-ink);
    font: inherit;
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
}

.hint-link:focus-visible {
    outline: 2px solid var(--text);
    outline-offset: 2px;
    border-radius: 3px;
}

.rest-done {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    border-color: var(--success);
    background: var(--success-bg);
    box-shadow: var(--shadow-raised);
}

.done-text {
    font-weight: 600;
    color: var(--success-dark);
}

/* ---------- Minimized pill ---------- */
.rest-pill {
    position: fixed;
    right: max(1rem, env(safe-area-inset-right));
    bottom: max(1rem, env(safe-area-inset-bottom));
    z-index: 50;
    display: flex;
    align-items: center;
    border-radius: 999px;
    background: var(--text);
    color: white;
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.25);
    overflow: hidden;
}

.rest-pill button {
    min-height: 2.75rem;
    border: none;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
}

.pill-main {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0 0.5rem 0 1rem;
    font-weight: 600;
}

.pill-time {
    font-variant-numeric: tabular-nums;
}

.pill-cancel {
    padding: 0 1rem 0 0.5rem;
    font-size: 1.25rem;
    opacity: 0.7;
}

.pill-cancel:hover {
    opacity: 1;
}

.keep-last-card-above-timer {
    height: 10rem;
    background: var(--bg);
}

.keep-last-card-above-timer.small {
    height: 5rem;
}
</style>
