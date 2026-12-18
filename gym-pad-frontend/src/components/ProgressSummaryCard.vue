<script setup lang="ts">
import { computed } from 'vue'
import type { ProgressSummary } from '@/types/workout'

const props = defineProps<{
  summary: ProgressSummary
}>()

const hasMuscleGroups = computed(() => props.summary.improvingMuscleGroups.length > 0)
</script>

<template>
  <section
    v-if="summary.status === 'ready' && summary.highestWeightIncrease"
    class="surface progress-card"
    :class="{ 'single-column': !hasMuscleGroups }"
    aria-label="30-day progress summary"
  >
    <div class="metric">
      <span class="metric-label">Highest increase · 30d</span>
      <div class="increase-row">
        <span class="exercise-name">{{ summary.highestWeightIncrease.exerciseName }}</span>
        <span class="delta-badge">+{{ summary.highestWeightIncrease.deltaLbs }} lbs</span>
      </div>
    </div>

    <div v-if="hasMuscleGroups" class="metric">
      <span class="metric-label">Improving</span>
      <ul class="group-list">
        <li
          v-for="item in summary.improvingMuscleGroups"
          :key="item.muscleGroup"
          class="group-pill"
        >
          {{ item.muscleGroup }}
        </li>
      </ul>
    </div>
  </section>

  <section
    v-else-if="summary.status === 'insufficient_data'"
    class="surface progress-card empty-prompt"
    aria-label="Progress tracking"
  >
    <span class="prompt-icon" aria-hidden="true">
      <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M3.5 14.5 8.5 9.5 11.5 12.5 16.5 6.5" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M12.5 6.5h4v4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </span>
    <p class="prompt-text">Keep showing up — complete a workout twice to see your gains grow.</p>
  </section>
</template>

<style scoped>
.progress-card {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  align-items: center;
  gap: 0.9rem 1.25rem;
  padding: 0.9rem 1.15rem;
}

.progress-card.single-column {
  grid-template-columns: minmax(0, 1fr);
}

.metric {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  min-width: 0;
}

.metric-label {
  font-size: 0.76rem;
  font-weight: 640;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--muted);
}

.increase-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.45rem 0.6rem;
  min-width: 0;
}

.exercise-name {
  font-size: 1.02rem;
  font-weight: 680;
  color: var(--text);
  overflow-wrap: anywhere;
}

.delta-badge {
  display: inline-flex;
  align-items: center;
  padding: 0.16rem 0.55rem;
  border-radius: 999px;
  border: 1px solid #b8dfc8;
  background: var(--success-bg);
  color: var(--success-dark);
  font-size: 0.84rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.group-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.group-pill {
  padding: 0.18rem 0.62rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--chip-bg);
  color: var(--text);
  font-size: 0.84rem;
  font-weight: 600;
}

.empty-prompt {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  padding: 0.75rem 1.05rem;
}

.prompt-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 1.85rem;
  height: 1.85rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--chip-bg);
  color: var(--accent-ink);
}

.prompt-text {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--muted);
}

@media (max-width: 560px) {
  .progress-card:not(.empty-prompt) {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
  }
}
</style>
