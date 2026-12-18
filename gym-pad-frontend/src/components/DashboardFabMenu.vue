<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRestTimer } from '@/composables/useRestTimer'

const emit = defineEmits<{
    newWorkout: []
    bulkImport: []
}>()

const { running, finished, minimizedToPill } = useRestTimer()
const root = ref<HTMLElement | null>(null)
const open = ref(false)

const timerClearance = computed(() => {
    if (running.value && minimizedToPill.value) return 'above-pill'
    if (running.value || finished.value) return 'above-banner'
    return ''
})

function close() {
    open.value = false
}

function chooseNewWorkout() {
    close()
    emit('newWorkout')
}

function chooseBulkImport() {
    close()
    emit('bulkImport')
}

function closeOnOutsideTap(event: PointerEvent) {
    if (open.value && !root.value?.contains(event.target as Node)) close()
}

function closeOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape' && open.value) close()
}

onMounted(() => {
    document.addEventListener('pointerdown', closeOnOutsideTap)
    document.addEventListener('keydown', closeOnEscape)
})

onUnmounted(() => {
    document.removeEventListener('pointerdown', closeOnOutsideTap)
    document.removeEventListener('keydown', closeOnEscape)
})
</script>

<template>
    <div ref="root" class="fab-menu" :class="[timerClearance, { open }]">
        <div
            id="dashboard-fab-actions"
            class="fab-options"
            role="menu"
            :aria-hidden="!open"
        >
            <button
                type="button"
                role="menuitem"
                class="fab-option"
                :tabindex="open ? 0 : -1"
                @click="chooseBulkImport"
            >
                Bulk import
            </button>
            <button
                type="button"
                role="menuitem"
                class="fab-option"
                :tabindex="open ? 0 : -1"
                @click="chooseNewWorkout"
            >
                + New workout
            </button>
        </div>

        <button
            type="button"
            class="fab-trigger"
            :aria-expanded="open"
            aria-controls="dashboard-fab-actions"
            :aria-label="open ? 'Close add menu' : 'Add or import workouts'"
            @click="open = !open"
        >
            <span class="fab-plus" aria-hidden="true">+</span>
        </button>
    </div>
</template>

<style scoped>
.fab-menu {
    position: fixed;
    right: max(1.25rem, env(safe-area-inset-right));
    bottom: max(1.25rem, env(safe-area-inset-bottom));
    z-index: 45;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.75rem;
    transition: bottom 0.2s ease;
}

.fab-menu.above-pill {
    bottom: calc(max(1rem, env(safe-area-inset-bottom)) + 3.75rem);
}

.fab-menu.above-banner {
    bottom: calc(max(1rem, env(safe-area-inset-bottom)) + 9.5rem);
}

.fab-options {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.55rem;
    pointer-events: none;
}

.fab-menu.open .fab-options {
    pointer-events: auto;
}

.fab-option {
    min-height: 2.75rem;
    padding: 0.55rem 1.1rem;
    border: 1px solid var(--border-strong);
    border-radius: 999px;
    background: var(--card-bg);
    color: var(--text);
    font: inherit;
    font-weight: 600;
    box-shadow: var(--shadow-raised);
    cursor: pointer;
    opacity: 0;
    transform: translateY(0.75rem) scale(0.92);
    transform-origin: bottom right;
    transition: opacity 0.16s ease, transform 0.18s ease, background 0.15s;
}

.fab-menu.open .fab-option {
    opacity: 1;
    transform: translateY(0) scale(1);
}

.fab-menu.open .fab-option:first-child {
    transition-delay: 0.04s;
}

.fab-option:hover,
.fab-option:focus-visible {
    background: var(--chip-bg);
}

.fab-option:focus-visible,
.fab-trigger:focus-visible {
    outline: 3px solid rgba(24, 24, 27, 0.35);
    outline-offset: 2px;
}

.fab-trigger {
    width: 3.5rem;
    height: 3.5rem;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: var(--accent);
    color: var(--card-bg);
    font: inherit;
    display: grid;
    place-items: center;
    box-shadow: var(--shadow-raised);
    cursor: pointer;
    transition: transform 0.15s ease, background 0.15s ease;
}

.fab-trigger:hover {
    background: var(--accent-hover);
    transform: scale(1.04);
}

.fab-plus {
    font-size: 1.9rem;
    font-weight: 500;
    line-height: 1;
    transition: transform 0.18s ease;
}

.fab-menu.open .fab-plus {
    transform: rotate(45deg);
}

@media (prefers-reduced-motion: reduce) {
    .fab-menu,
    .fab-option,
    .fab-trigger,
    .fab-plus {
        transition: none;
    }
}
</style>
