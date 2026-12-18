<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import ExerciseCard from '@/components/ExerciseCard.vue'
import type { Exercise } from '@/types/workout'

type DemoPlanKey = 'push' | 'lower'

interface DemoPlan {
  key: DemoPlanKey
  name: string
  exercises: Exercise[]
  initialProgress: Array<[number, number]>
}

const DEMO_REST_SECONDS = 90
const REST_STEP_SECONDS = 15
const RING_RADIUS = 18
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

const DEMO_PLANS: Record<DemoPlanKey, DemoPlan> = {
  push: {
    key: 'push',
    name: 'Push Day',
    exercises: [
      { exercise_id: 101, name: 'Barbell Bench Press', sets: 4, reps: 8, weight: 185 },
      { exercise_id: 102, name: 'Incline Dumbbell Press', sets: 3, reps: 10, weight: 65 },
      { exercise_id: 103, name: 'Cable Lateral Raise', sets: 3, reps: 15, weight: 20 },
    ],
    initialProgress: [[101, 2]],
  },
  lower: {
    key: 'lower',
    name: 'Lower Body',
    exercises: [
      { exercise_id: 201, name: 'Back Squat', sets: 4, reps: 6, weight: 225 },
      { exercise_id: 202, name: 'Romanian Deadlift', sets: 3, reps: 8, weight: 185 },
      { exercise_id: 203, name: 'Walking Lunge', sets: 3, reps: 12, weight: 40 },
    ],
    initialProgress: [[201, 1]],
  },
}

const activePlanKey = ref<DemoPlanKey>('push')
const progressByExerciseId = ref<Map<number, number>>(new Map(DEMO_PLANS.push.initialProgress))

const restTotalSeconds = ref(DEMO_REST_SECONDS)
const restRemainingSeconds = ref(0)
const restLabel = ref('')
const restDone = ref(false)
let restIntervalId: ReturnType<typeof setInterval> | null = null

const activePlan = computed(() => DEMO_PLANS[activePlanKey.value])
const totalExercises = computed(() => activePlan.value.exercises.length)
const doneExercises = computed(
  () => activePlan.value.exercises.filter((ex) => setsDoneFor(ex) >= ex.sets).length,
)
const allDone = computed(() => totalExercises.value > 0 && doneExercises.value === totalExercises.value)
const progressPercent = computed(() =>
  totalExercises.value ? Math.round((doneExercises.value / totalExercises.value) * 100) : 0,
)

const restRunning = computed(() => restRemainingSeconds.value > 0)
const formattedRest = computed(() => {
  const seconds = restRemainingSeconds.value
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
})
const restElapsedFraction = computed(() => {
  if (restTotalSeconds.value <= 0) return 0
  return Math.min(1, Math.max(0, 1 - restRemainingSeconds.value / restTotalSeconds.value))
})

function setsDoneFor(exercise: Exercise): number {
  return progressByExerciseId.value.get(exercise.exercise_id) ?? 0
}

function writeProgress(exerciseId: number, count: number) {
  const next = new Map(progressByExerciseId.value)
  if (count <= 0) next.delete(exerciseId)
  else next.set(exerciseId, count)
  progressByExerciseId.value = next
}

function stopRestTimer() {
  if (restIntervalId !== null) {
    clearInterval(restIntervalId)
    restIntervalId = null
  }
  restRemainingSeconds.value = 0
  restDone.value = false
  restLabel.value = ''
}

function startDemoRest(exercise: Exercise, nextCount: number) {
  if (allDone.value) {
    stopRestTimer()
    return
  }
  stopRestTimer()
  restTotalSeconds.value = DEMO_REST_SECONDS
  restRemainingSeconds.value = DEMO_REST_SECONDS
  restLabel.value =
    nextCount >= exercise.sets
      ? `${exercise.name} done`
      : `${exercise.name}: set ${nextCount}/${exercise.sets} done`
  restIntervalId = setInterval(() => {
    if (restRemainingSeconds.value <= 1) {
      if (restIntervalId !== null) {
        clearInterval(restIntervalId)
        restIntervalId = null
      }
      restRemainingSeconds.value = 0
      restDone.value = true
      return
    }
    restRemainingSeconds.value -= 1
  }, 1000)
}

function adjustRest(delta: number) {
  const next = Math.max(0, restRemainingSeconds.value + delta)
  if (next === 0) {
    stopRestTimer()
    return
  }
  restRemainingSeconds.value = next
  if (next > restTotalSeconds.value) restTotalSeconds.value = next
}

function onLogSet(exercise: Exercise) {
  const nextCount = Math.min(exercise.sets, setsDoneFor(exercise) + 1)
  writeProgress(exercise.exercise_id, nextCount)
  startDemoRest(exercise, nextCount)
}

function onSetSetsDone(exercise: Exercise, count: number) {
  const previous = setsDoneFor(exercise)
  const clamped = Math.max(0, Math.min(exercise.sets, count))
  writeProgress(exercise.exercise_id, clamped)
  if (clamped > previous) startDemoRest(exercise, clamped)
}

function onToggleFinished(exercise: Exercise) {
  if (setsDoneFor(exercise) >= exercise.sets) {
    writeProgress(exercise.exercise_id, 0)
    return
  }
  writeProgress(exercise.exercise_id, exercise.sets)
  startDemoRest(exercise, exercise.sets)
}

function switchPlan(key: DemoPlanKey) {
  activePlanKey.value = key
  progressByExerciseId.value = new Map(DEMO_PLANS[key].initialProgress)
  stopRestTimer()
}

function resetPlan() {
  progressByExerciseId.value = new Map()
  stopRestTimer()
}

onBeforeUnmount(stopRestTimer)

defineExpose({
  activePlanKey,
  switchPlan,
  resetPlan,
})
</script>

<template>
  <div class="demo-shell">
    <div class="demo-header">
      <div class="demo-plans" role="tablist" aria-label="Sample workouts">
        <button
          type="button"
          role="tab"
          class="plan-tab"
          :class="{ active: activePlanKey === 'push' }"
          :aria-selected="activePlanKey === 'push'"
          @click="switchPlan('push')"
        >
          Push Day
        </button>
        <button
          type="button"
          role="tab"
          class="plan-tab"
          :class="{ active: activePlanKey === 'lower' }"
          :aria-selected="activePlanKey === 'lower'"
          @click="switchPlan('lower')"
        >
          Lower Body
        </button>
      </div>
      <button type="button" class="btn btn-ghost reset-btn" @click="resetPlan">Reset</button>
    </div>

    <div class="demo-progress" :class="{ complete: allDone }">
      <div class="demo-progress-row">
        <span v-if="allDone">Workout complete</span>
        <span v-else>{{ progressPercent }}% done · Tap a card to log a set · swipe right to finish</span>
        <span class="demo-fraction">{{ doneExercises }}/{{ totalExercises }}</span>
      </div>
      <div
        class="demo-track"
        role="progressbar"
        :aria-valuenow="doneExercises"
        aria-valuemin="0"
        :aria-valuemax="totalExercises"
        aria-label="Sample workout progress"
      >
        <div class="demo-fill" :style="{ width: `${progressPercent}%` }"></div>
      </div>
    </div>

    <div class="demo-cards">
      <ExerciseCard
        v-for="exercise in activePlan.exercises"
        :key="exercise.exercise_id"
        :exercise="exercise"
        :editing="false"
        :sets-done="setsDoneFor(exercise)"
        :read-only-actions="true"
        @log-set="onLogSet(exercise)"
        @set-sets-done="onSetSetsDone(exercise, $event)"
        @toggle-finished="onToggleFinished(exercise)"
      />
    </div>

    <div v-if="restDone" class="demo-rest done" role="status">
      <span>Rest finished — ready for the next set.</span>
      <button type="button" class="btn btn-ghost" @click="restDone = false">Dismiss</button>
    </div>

    <div v-else-if="restRunning" class="demo-rest" aria-label="Sample rest timer">
      <div class="demo-rest-main">
        <svg class="demo-ring" viewBox="0 0 44 44" aria-hidden="true">
          <circle class="ring-bg" cx="22" cy="22" :r="RING_RADIUS" />
          <circle
            class="ring-fg"
            cx="22"
            cy="22"
            :r="RING_RADIUS"
            :stroke-dasharray="RING_CIRCUMFERENCE"
            :stroke-dashoffset="RING_CIRCUMFERENCE * restElapsedFraction"
          />
        </svg>
        <div class="demo-rest-copy">
          <span class="demo-rest-time" role="timer">{{ formattedRest }}</span>
          <span class="demo-rest-label">Rest · {{ restLabel }}</span>
        </div>
      </div>
      <div class="demo-rest-controls">
        <button type="button" class="btn btn-secondary btn-compact" @click="adjustRest(-REST_STEP_SECONDS)">
          −15s
        </button>
        <button type="button" class="btn btn-secondary btn-compact" @click="adjustRest(REST_STEP_SECONDS)">
          +15s
        </button>
        <button type="button" class="btn btn-primary btn-compact" @click="stopRestTimer">Skip</button>
      </div>
    </div>

    <p v-else class="demo-rest-idle">
      Log any set above to start the 1:30 rest timer. Stored in memory only — nothing writes to a database.
    </p>
  </div>
</template>

<style scoped>
.demo-shell {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  padding: 1.15rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-subtle);
  box-shadow: var(--shadow-card);
}

.demo-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.demo-plans {
  display: inline-flex;
  gap: 0.25rem;
  padding: 0.25rem;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg);
}

.plan-tab {
  min-height: 2.25rem;
  padding: 0.35rem 0.9rem;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.plan-tab.active {
  background: var(--card-bg);
  color: var(--text);
  box-shadow: 0 1px 3px rgba(28, 25, 23, 0.1);
}

.plan-tab:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 2px;
}

.reset-btn {
  color: var(--text);
}

.demo-progress {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.demo-progress-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--muted);
}

.demo-progress.complete .demo-progress-row {
  color: var(--success-dark);
}

.demo-fraction {
  font-variant-numeric: tabular-nums;
  color: var(--text);
}

.demo-track {
  height: 0.45rem;
  border-radius: 999px;
  background: var(--card-bg);
  border: 1px solid var(--border);
  overflow: hidden;
}

.demo-fill {
  height: 100%;
  background: var(--success);
  transition: width 0.25s ease;
}

.demo-cards {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.demo-rest {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.85rem 1rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--card-bg);
}

.demo-rest.done {
  border-color: var(--success);
  background: var(--success-bg);
  color: var(--success-dark);
  font-weight: 600;
}

.demo-rest-main {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}

.demo-ring {
  width: 2.75rem;
  height: 2.75rem;
  flex-shrink: 0;
  transform: rotate(-90deg);
}

.demo-ring circle {
  fill: none;
  stroke-width: 4.5;
}

.ring-bg {
  stroke: var(--chip-bg);
}

.ring-fg {
  stroke: var(--accent);
  stroke-linecap: round;
  transition: stroke-dashoffset 0.25s linear;
}

.demo-rest-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.demo-rest-time {
  font-size: 1.4rem;
  font-weight: 700;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.demo-rest-label {
  font-size: 0.85rem;
  color: var(--muted);
  overflow-wrap: anywhere;
}

.demo-rest-controls {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.btn-compact {
  padding: 0.4rem 0.75rem;
  font-size: 0.875rem;
}

.demo-rest-idle {
  margin: 0;
  padding: 0.7rem 0.9rem;
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--card-bg);
  font-size: 0.875rem;
  color: var(--muted);
}

@media (max-width: 480px) {
  .demo-shell {
    padding: 0.85rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .demo-fill,
  .ring-fg {
    transition: none;
  }
}
</style>
