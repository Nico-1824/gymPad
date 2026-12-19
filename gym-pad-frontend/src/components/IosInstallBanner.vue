<script setup lang="ts">
const emit = defineEmits<{
    open: []
    dismiss: []
}>()
</script>

<template>
    <aside class="surface install-banner" aria-label="Add GymPad to your Home Screen">
        <div class="banner-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 14V4" stroke-linecap="round" />
                <path d="M8.5 7.5 12 4l3.5 3.5" stroke-linecap="round" stroke-linejoin="round" />
                <path
                    d="M7 10H5.5A1.5 1.5 0 0 0 4 11.5v7A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 18.5 10H17"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                />
            </svg>
        </div>

        <div class="banner-body">
            <p class="banner-title">Add GymPad to your Home Screen</p>
            <p class="banner-copy">Use it full-screen and get rest-timer alerts while locked.</p>
            <div class="banner-actions">
                <button type="button" class="btn btn-primary banner-cta" @click="emit('open')">Show me how</button>
            </div>
        </div>

        <button
            type="button"
            class="btn btn-ghost dismiss-btn"
            aria-label="Dismiss Home Screen guide"
            @click="emit('dismiss')"
        >
            ✕
        </button>
    </aside>
</template>

<style scoped>
.install-banner {
    display: flex;
    align-items: flex-start;
    gap: 0.85rem;
    padding: 0.95rem 1rem;
    border-color: var(--border-strong);
    background: var(--card-bg);
}

.banner-icon {
    flex-shrink: 0;
    width: 2.5rem;
    height: 2.5rem;
    display: grid;
    place-items: center;
    border-radius: 10px;
    background: var(--accent-soft);
    color: var(--accent-ink);
}

.banner-body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
}

.banner-title {
    margin: 0;
    font-size: 0.98rem;
    font-weight: 650;
    line-height: 1.3;
}

.banner-copy {
    margin: 0;
    font-size: 0.88rem;
    color: var(--muted);
    line-height: 1.4;
}

.banner-actions {
    margin-top: 0.5rem;
}

.banner-cta {
    padding: 0.45rem 0.9rem;
    font-size: 0.9rem;
}

.dismiss-btn {
    flex-shrink: 0;
    margin: -0.25rem -0.35rem 0 0;
}
</style>
