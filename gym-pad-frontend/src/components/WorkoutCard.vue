<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import type { Workout } from '@/types/workout'
import NameForm from '@/components/NameForm.vue'
import { calendarDaysSince, freshness, lastDoneText } from '@/util/lastDone'

const PREVIEW_LIMIT = 3

const props = defineProps<{
  workout: Workout
  editing: boolean
  busy?: boolean
}>()

const emit = defineEmits<{
  edit: []
  cancel: []
  rename: [name: string]
  delete: []
}>()

const hasExercises = computed(() => props.workout.exercises.length > 0)
const previewExercises = computed(() => props.workout.exercises.slice(0, PREVIEW_LIMIT))
const hiddenExerciseCount = computed(() => Math.max(0, props.workout.exercises.length - PREVIEW_LIMIT))

const daysSinceDone = computed(() =>
  props.workout.last_completed_at ? calendarDaysSince(props.workout.last_completed_at) : null,
)
const freshnessTone = computed(() => (daysSinceDone.value === null ? null : freshness(daysSinceDone.value)))

const menuOpen = ref(false)
const menu = useTemplateRef<HTMLElement>('menu')

function closeOnOutsidePointer(event: PointerEvent) {
  if (!menu.value?.contains(event.target as Node)) menuOpen.value = false
}

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') menuOpen.value = false
}

function listenForMenuDismiss(open: boolean) {
  if (open) {
    document.addEventListener('pointerdown', closeOnOutsidePointer)
    document.addEventListener('keydown', closeOnEscape)
  } else {
    document.removeEventListener('pointerdown', closeOnOutsidePointer)
    document.removeEventListener('keydown', closeOnEscape)
  }
}

watch(menuOpen, listenForMenuDismiss)
onBeforeUnmount(() => listenForMenuDismiss(false))

function rename() {
  menuOpen.value = false
  emit('edit')
}

function remove() {
  menuOpen.value = false
  emit('delete')
}
</script>

<template>
  <article class="workout-card surface" :class="[freshnessTone, { 'menu-open': menuOpen }]">
    <NameForm
      v-if="editing"
      :initial="workout.workout_name"
      placeholder="Workout name"
      submit-label="Save"
      :busy="busy"
      @submit="emit('rename', $event)"
      @cancel="emit('cancel')"
    />
    <template v-else>
      <div class="top">
        <h2>
          <RouterLink
            :to="{ name: 'workout', params: { id: workout.workout_id } }"
            class="stretched-link"
          >
            {{ workout.workout_name }}
          </RouterLink>
        </h2>
        <div ref="menu" class="card-menu">
          <button
            type="button"
            class="btn btn-ghost menu-toggle"
            aria-haspopup="menu"
            :aria-expanded="menuOpen"
            :aria-label="`Options for ${workout.workout_name}`"
            :disabled="busy"
            @click="menuOpen = !menuOpen"
          >
            ⋯
          </button>
          <div v-if="menuOpen" class="menu-list surface" role="menu">
            <button type="button" role="menuitem" class="btn btn-ghost" @click="rename">Rename</button>
            <button type="button" role="menuitem" class="btn btn-ghost danger" @click="remove">
              Delete
            </button>
          </div>
        </div>
      </div>

      <p v-if="daysSinceDone !== null" class="last-done" :class="freshnessTone">
        {{ lastDoneText(daysSinceDone) }}
      </p>

      <ul v-if="hasExercises" class="preview">
        <li v-for="exercise in previewExercises" :key="exercise.exercise_id">{{ exercise.name }}</li>
        <li v-if="hiddenExerciseCount" class="more">+{{ hiddenExerciseCount }} more</li>
      </ul>
      <p v-else class="summary">No exercises yet. Tap to add some →</p>
    </template>
  </article>
</template>

<style scoped>
.workout-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  min-width: 0;
  min-height: 11.5rem;
  padding: 1.05rem 1.1rem;
  border-left-width: 4px;
  border-left-color: var(--border-strong);
  transition: transform 0.15s, border-color 0.15s, box-shadow 0.15s;
}

.workout-card.menu-open {
  z-index: 2;
}

.workout-card.fresh {
  border-left-color: var(--success);
}

.workout-card.aging {
  border-left-color: var(--warning);
}

.workout-card.stale {
  border-left-color: var(--danger);
}

@media (hover: hover) {
  .workout-card:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow-raised);
  }

  .workout-card:hover .stretched-link {
    text-decoration: underline;
    text-decoration-color: var(--accent);
    text-underline-offset: 3px;
  }
}

.top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.35rem;
}

a {
  color: inherit;
  text-decoration: none;
}

h2 {
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: clamp(1.1rem, 3vw, 1.3rem);
  font-weight: 680;
  line-height: 1.22;
}

.stretched-link::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
}

.stretched-link:focus-visible {
  outline: none;
}

.workout-card:has(.stretched-link:focus-visible) {
  outline: 2px solid var(--text);
  outline-offset: 2px;
}

.card-menu {
  position: relative;
  z-index: 1;
  flex-shrink: 0;
  margin: -0.35rem -0.45rem 0 0;
}

.menu-toggle {
  padding: 0.2rem 0.55rem;
  font-size: 1.2rem;
  line-height: 1;
}

.menu-list {
  position: absolute;
  top: calc(100% + 0.25rem);
  right: 0;
  display: flex;
  flex-direction: column;
  min-width: 8.5rem;
  padding: 0.35rem;
  box-shadow: var(--shadow-raised);
}

.menu-list .btn {
  justify-content: flex-start;
  text-align: left;
}

.last-done {
  margin: 0;
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--muted);
}

.last-done.fresh {
  color: var(--success-dark);
}

.last-done.aging {
  color: var(--warning);
}

.last-done.stale {
  color: var(--danger);
}

.preview {
  margin: auto 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: 0.9rem;
  color: var(--text);
}

.preview li {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.preview .more {
  color: var(--muted);
}

.summary {
  margin: auto 0 0;
  font-size: 0.9rem;
  color: var(--muted);
}
</style>
