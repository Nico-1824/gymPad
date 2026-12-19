<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { MUSCLE_GROUPS, type ExerciseSuggestion, type MuscleGroup } from '@/types/workout'

const props = withDefaults(
  defineProps<{
    muscleGroup: MuscleGroup | null
    suggestions: ExerciseSuggestion[]
    loading: boolean
    error: string
    busy?: boolean
    allowAddToPlan?: boolean
    allowMuscleChange?: boolean
  }>(),
  {
    allowAddToPlan: true,
    allowMuscleChange: true,
  },
)

const emit = defineEmits<{
  useToday: [canonicalName: string]
  addToPlan: [canonicalName: string]
  selectMuscle: [muscleGroup: MuscleGroup]
}>()

const pickingMuscle = ref(false)

watch(
  () => props.muscleGroup,
  (nextGroup) => {
    if (nextGroup) pickingMuscle.value = false
  },
)

const showingPicker = computed(() => !props.loading && (pickingMuscle.value || props.muscleGroup === null))

function onSelectMuscle(group: MuscleGroup) {
  pickingMuscle.value = false
  emit('selectMuscle', group)
}
</script>

<template>
  <section
    class="swap-panel"
    aria-label="Exercise alternatives"
    @click.stop
    @pointerdown.stop
  >
    <div class="swap-header">
      <span class="swap-title">
        <template v-if="loading">Finding alternatives…</template>
        <template v-else-if="showingPicker">Pick a muscle group</template>
        <template v-else>Alternatives · {{ muscleGroup }}</template>
      </span>
      <button
        v-if="!loading && muscleGroup && allowMuscleChange"
        type="button"
        class="swap-switch"
        :disabled="busy"
        @click.stop="pickingMuscle = !pickingMuscle"
      >
        {{ pickingMuscle ? 'Back' : 'Change muscle' }}
      </button>
    </div>

    <p v-if="error" class="swap-error" role="alert">{{ error }}</p>

    <div v-if="loading" class="swap-loading" aria-busy="true">
      <div class="skeleton-line"></div>
      <div class="skeleton-line short"></div>
      <span class="sr-only" role="status">Loading alternatives…</span>
    </div>

    <div v-else-if="showingPicker" class="muscle-picker" role="group" aria-label="Muscle groups">
      <button
        v-for="group in MUSCLE_GROUPS"
        :key="group"
        type="button"
        class="muscle-chip"
        :class="{ active: group === muscleGroup }"
        :disabled="busy"
        @click.stop="onSelectMuscle(group)"
      >
        {{ group }}
      </button>
    </div>

    <ul v-else-if="suggestions.length > 0" class="suggestion-list">
      <li v-for="item in suggestions" :key="item.id" class="suggestion-row">
        <button
          type="button"
          class="suggestion-primary"
          :disabled="busy"
          @click.stop="emit('useToday', item.canonical_name)"
        >
          <span class="suggestion-name">{{ item.canonical_name }}</span>
          <span class="suggestion-hint">Use today</span>
        </button>
        <button
          v-if="allowAddToPlan"
          type="button"
          class="btn btn-secondary suggestion-plan"
          :disabled="busy"
          :aria-label="`Add ${item.canonical_name} to workout plan`"
          @click.stop="emit('addToPlan', item.canonical_name)"
        >
          + To plan
        </button>
      </li>
    </ul>

    <p v-else class="swap-empty">
      No unused baseline alternatives left for {{ muscleGroup }}.
    </p>
  </section>
</template>

<style scoped>
.swap-panel {
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--border);
  cursor: default;
}

.swap-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.55rem;
}

.swap-title {
  font-size: 0.78rem;
  font-weight: 660;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--muted);
}

.swap-switch {
  padding: 0.2rem 0.45rem;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--accent-ink);
  font: inherit;
  font-size: 0.82rem;
  font-weight: 620;
  cursor: pointer;
}

.swap-switch:hover:not(:disabled) {
  background: var(--accent-soft);
}

.swap-switch:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 2px;
}

.swap-error {
  margin: 0 0 0.5rem;
  padding: 0.45rem 0.65rem;
  border: 1px solid #f3c1c1;
  border-radius: var(--radius-sm);
  background: var(--danger-bg);
  color: var(--danger);
  font-size: 0.84rem;
}

.swap-loading {
  padding: 0.2rem 0;
}

.muscle-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.muscle-chip {
  padding: 0.35rem 0.68rem;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  background: var(--chip-bg);
  color: var(--text);
  font: inherit;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}

.muscle-chip:hover:not(:disabled) {
  background: var(--bg-subtle);
  border-color: var(--text);
}

.muscle-chip.active {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--card-bg);
}

.muscle-chip:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 2px;
}

.suggestion-list {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  max-height: 15rem;
  overflow-y: auto;
  margin: 0;
  padding: 0;
  list-style: none;
}

.suggestion-row {
  display: flex;
  align-items: stretch;
  gap: 0.4rem;
}

.suggestion-primary {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem 0.7rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--chip-bg);
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.suggestion-primary:hover:not(:disabled) {
  background: var(--bg-subtle);
  border-color: var(--border-strong);
}

.suggestion-primary:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 2px;
}

.suggestion-name {
  font-size: 0.92rem;
  font-weight: 620;
  overflow-wrap: anywhere;
}

.suggestion-hint {
  flex-shrink: 0;
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--accent-ink);
  white-space: nowrap;
}

.suggestion-plan {
  flex-shrink: 0;
  padding: 0.45rem 0.65rem;
  font-size: 0.8rem;
  white-space: nowrap;
}

.swap-empty {
  margin: 0.2rem 0 0;
  font-size: 0.86rem;
  color: var(--muted);
}

@media (max-width: 480px) {
  .suggestion-primary {
    padding: 0.5rem 0.6rem;
  }

  .suggestion-hint {
    display: none;
  }
}
</style>
