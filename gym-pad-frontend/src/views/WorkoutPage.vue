<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Exercise, ExerciseInput, Workout } from '@/types/workout'
import { getWorkout, createExercise, updateExercise, deleteExercise, errorMessage } from '@/api/workouts'
import AppHeader from '@/components/AppHeader.vue'
import ExerciseCard from '@/components/ExerciseCard.vue'
import ExerciseForm from '@/components/ExerciseForm.vue'
import { useSetProgress } from '@/composables/useSetProgress'
import { useRestTimer, DEFAULT_REST_SECONDS } from '@/composables/useRestTimer'
import { usePreferences } from '@/composables/usePreferences'
import { cancelPendingCompletion, recordCompletion } from '@/util/workoutCompletion'

const props = defineProps<{ id: string }>()
const workoutIdFromUrl = () => props.id

const workout = ref<Workout | null>(null)
const loading = ref(true)
const loadError = ref('')

const adding = ref(false)
const editingId = ref<number | null>(null)
const saving = ref(false)
const actionError = ref('')

const { setsDone, isDone, setSetsDone, logSet, finish, clear, forgetDeletedExercise, reset } = useSetProgress(
    computed(() => workout.value?.workout_id ?? null),
)
const totalCount = computed(() => workout.value?.exercises.length ?? 0)
const doneCount = computed(() => workout.value?.exercises.filter(isDone).length ?? 0)
const allDone = computed(() => totalCount.value > 0 && doneCount.value === totalCount.value)

const COUNTS_AS_DONE_RATIO = 0.5
const countsAsDone = computed(() => totalCount.value > 0 && doneCount.value / totalCount.value >= COUNTS_AS_DONE_RATIO)

function recordingCompletion(change: () => void, resetTimerOnActivity = false) {
    const countedBefore = countsAsDone.value
    change()
    if (!workout.value) return
    if ((!countedBefore && countsAsDone.value) || (resetTimerOnActivity && countsAsDone.value)) {
        void recordCompletion(workout.value.workout_id)
    }
}

const restTimer = useRestTimer()
const { preferences } = usePreferences()

function restAfterProgress(exercise: Exercise) {
    if (allDone.value) return restTimer.cancel()
    if (!preferences.value.show_rest_timer) return
    const label = isDone(exercise)
        ? `${exercise.name} done`
        : `${exercise.name}: set ${setsDone(exercise)}/${exercise.sets} done`
    restTimer.startFromTap(DEFAULT_REST_SECONDS, label)
}

function onLogSet(exercise: Exercise) {
    recordingCompletion(() => logSet(exercise), true)
    restAfterProgress(exercise)
}

function onSetSetsDone(exercise: Exercise, count: number) {
    const loggedMore = count > setsDone(exercise)
    recordingCompletion(() => setSetsDone(exercise, count), loggedMore)
    if (loggedMore) restAfterProgress(exercise)
}

function onToggleFinished(exercise: Exercise) {
    if (isDone(exercise)) return clear(exercise)
    recordingCompletion(() => finish(exercise), true)
    restAfterProgress(exercise)
}

function onReset() {
    reset()
    if (workout.value) void cancelPendingCompletion(workout.value.workout_id)
}

async function loadWorkout() {
    loading.value = true
    loadError.value = ''
    adding.value = false
    editingId.value = null
    try {
        const id = Number(props.id)
        workout.value = Number.isInteger(id) ? await getWorkout(id) : null
    } catch (err) {
        loadError.value = errorMessage(err)
    } finally {
        loading.value = false
    }
}

function startAdding() {
    editingId.value = null
    actionError.value = ''
    adding.value = true
}

function startEditing(id: number) {
    adding.value = false
    actionError.value = ''
    editingId.value = id
}

async function onAdd(input: ExerciseInput) {
    if (!workout.value) return
    saving.value = true
    actionError.value = ''
    try {
        workout.value.exercises.push(await createExercise(workout.value.workout_id, input))
        adding.value = false
    } catch (err) {
        actionError.value = `Couldn't add exercise: ${errorMessage(err)}`
    } finally {
        saving.value = false
    }
}

async function onSave(exerciseId: number, input: ExerciseInput) {
    if (!workout.value) return
    saving.value = true
    actionError.value = ''
    try {
        const existing = workout.value.exercises.find((e) => e.exercise_id === exerciseId)
        const updated = await updateExercise(exerciseId, input, existing?.name)
        const list = workout.value.exercises
        recordingCompletion(
            () => list.splice(list.findIndex((e) => e.exercise_id === exerciseId), 1, updated),
            true,
        )
        editingId.value = null
    } catch (err) {
        actionError.value = `Couldn't save exercise: ${errorMessage(err)}`
    } finally {
        saving.value = false
    }
}

async function onDelete(exerciseId: number, name: string) {
    if (!workout.value) return
    if (!confirm(`Delete "${name}"? This can't be undone.`)) return

    saving.value = true
    actionError.value = ''
    try {
        await deleteExercise(exerciseId)
        const remaining = workout.value.exercises.filter((e) => e.exercise_id !== exerciseId)
        recordingCompletion(() => {
            if (workout.value) workout.value.exercises = remaining
            forgetDeletedExercise(exerciseId)
        })
    } catch (err) {
        actionError.value = `Couldn't delete exercise: ${errorMessage(err)}`
    } finally {
        saving.value = false
    }
}

watch(workoutIdFromUrl, loadWorkout, { immediate: true })
</script>

<template>
    <div class="page">
        <AppHeader />

    <main class="page-column">
      <RouterLink to="/" class="back">← All workouts</RouterLink>

            <template v-if="loading">
                <div class="skeleton-line title page-title-skeleton" aria-hidden="true"></div>
                <div v-for="n in 3" :key="n" class="surface" aria-hidden="true">
                    <div class="skeleton-line title"></div>
                    <div class="skeleton-line"></div>
                </div>
                <span class="sr-only" role="status">Loading workout…</span>
            </template>

            <div v-else-if="loadError" class="surface state-card error" role="alert">
                <div class="state-icon">!</div>
                <h2>Couldn't load this workout</h2>
                <p>{{ loadError }}</p>
                <button type="button" class="btn btn-primary" @click="loadWorkout">Try again</button>
            </div>

            <div v-else-if="!workout" class="surface state-card">
                <div class="state-icon">?</div>
                <h2>Workout not found</h2>
                <p>It may have been deleted.</p>
                <RouterLink to="/" class="btn btn-primary">Back to workouts</RouterLink>
            </div>

            <template v-else>
        <div class="toolbar">
          <h1>{{ workout.workout_name }}</h1>
          <button v-if="!adding" type="button" class="btn btn-primary" @click="startAdding">
            + Add exercise
          </button>
        </div>

        <div v-if="totalCount > 0" class="progress" :class="{ complete: allDone }">
          <div class="progress-text">
            <span v-if="allDone">Workout complete</span>
            <span v-else>{{ (doneCount / totalCount * 100).toFixed(0) }}% done · Tap to log a set · swipe → when done</span>
            <button v-if="doneCount > 0" type="button" class="btn btn-ghost" @click="onReset">
              Reset
            </button>
          </div>
                    <div
                        class="progress-track"
                        role="progressbar"
                        :aria-valuenow="doneCount"
                        aria-valuemin="0"
                        :aria-valuemax="totalCount"
                        aria-label="Exercises done"
                    >
                        <div class="progress-fill" :style="{ width: `${(doneCount / totalCount) * 100}%` }"></div>
                    </div>
                </div>

                <p v-if="actionError" class="error-banner" role="alert">{{ actionError }}</p>

                <div v-if="adding" class="surface">
                    <ExerciseForm
                        submit-label="Add exercise"
                        :busy="saving"
                        @submit="onAdd"
                        @cancel="adding = false"
                    />
                </div>

        <div v-if="workout.exercises.length === 0 && !adding" class="surface state-card">
          <div class="state-icon" aria-hidden="true">+</div>
          <h2>No exercises yet</h2>
          <p>Add the exercises you do in this workout.</p>
        </div>

                <ExerciseCard
                    v-for="ex in workout.exercises"
                    :key="ex.exercise_id"
                    :exercise="ex"
                    :editing="editingId === ex.exercise_id"
                    :sets-done="setsDone(ex)"
                    :busy="saving"
                    @log-set="onLogSet(ex)"
                    @set-sets-done="onSetSetsDone(ex, $event)"
                    @toggle-finished="onToggleFinished(ex)"
                    @edit="startEditing(ex.exercise_id)"
                    @cancel="editingId = null"
                    @save="onSave(ex.exercise_id, $event)"
                    @delete="onDelete(ex.exercise_id, ex.name)"
                />
      </template>
    </main>
  </div>
</template>

<style scoped>
.back {
  align-self: flex-start;
  color: var(--muted);
  font-size: 0.92rem;
  font-weight: 600;
  text-decoration: none;
  background: var(--card-bg);
  border: 1px solid var(--border);
  padding: 0.35rem 0.7rem;
  border-radius: var(--radius-sm);
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}

.back:hover {
  background: var(--bg-subtle);
  border-color: var(--border-strong);
  color: var(--text);
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.toolbar h1 {
  margin: 0;
  font-size: clamp(1.45rem, 5vw, 1.85rem);
  font-weight: 640;
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}

.progress {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--muted);
}

.progress-text {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  min-height: 2rem;
}

.progress.complete .progress-text {
  color: var(--success-dark);
}

.progress-track {
  height: 0.5rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--card-bg);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: inherit;
  background: var(--success);
  transition: width 0.3s ease;
}

.page-title-skeleton {
  width: 50%;
  height: 1.75rem;
}

.state-card a.btn {
  display: inline-flex;
  margin-top: 1.25rem;
  text-decoration: none;
}
</style>
