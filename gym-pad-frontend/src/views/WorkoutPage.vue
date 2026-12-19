<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { Exercise, ExerciseInput, ExerciseSuggestion, MuscleGroup, Workout } from '@/types/workout'
import { getWorkout, createExercise, updateExercise, deleteExercise, errorMessage } from '@/api/workouts'
import { classifyExerciseNow, listSuggestionsByMuscleGroup } from '@/api/recommendations'
import AppHeader from '@/components/AppHeader.vue'
import ExerciseCard from '@/components/ExerciseCard.vue'
import ExerciseForm from '@/components/ExerciseForm.vue'
import { useSetProgress } from '@/composables/useSetProgress'
import { useExerciseOrder } from '@/composables/useExerciseOrder'
import { useExerciseSwaps } from '@/composables/useExerciseSwaps'
import { useRestTimer, DEFAULT_REST_SECONDS } from '@/composables/useRestTimer'
import { usePreferences } from '@/composables/usePreferences'
import { orderExercises } from '@/util/exerciseOrder'
import { buildPlanAdditionDraft, filterExerciseSuggestions } from '@/util/exerciseSwaps'
import { cancelPendingCompletion, recordCompletion } from '@/util/workoutCompletion'

const props = defineProps<{ id: string }>()
const workoutIdFromUrl = () => props.id

const workout = ref<Workout | null>(null)
const loading = ref(true)
const loadError = ref('')

const adding = ref(false)
const addDraft = ref<ExerciseInput | undefined>(undefined)
const addFormKey = ref(0)
const editingId = ref<number | null>(null)
const swappingId = ref<number | null>(null)
const swapMuscleGroup = ref<MuscleGroup | null>(null)
const swapLoading = ref(false)
const swapError = ref('')
const suggestionsByMuscle = ref<Partial<Record<MuscleGroup, ExerciseSuggestion[]>>>({})
const saving = ref(false)
const actionError = ref('')
let swapRequestSeq = 0

const workoutId = computed(() => workout.value?.workout_id ?? null)
const exerciseListSection = ref<HTMLElement | null>(null)
const addFormSection = ref<HTMLElement | null>(null)

const { setsDone, isDone, setSetsDone, logSet, finish, clear, forgetDeletedExercise, reset } =
    useSetProgress(workoutId)
const {
    orderState,
    markLogged,
    markUndone,
    forgetDeletedExercise: forgetDeletedExerciseOrder,
    reset: resetOrder,
} = useExerciseOrder(workoutId)
const {
    swappedName,
    setSwap,
    clearSwap,
    forgetDeletedExercise: forgetDeletedExerciseSwap,
    reset: resetSwaps,
} = useExerciseSwaps(workoutId)

const activeSwapSuggestions = computed(() => {
    const group = swapMuscleGroup.value
    if (!group || !workout.value) return []
    const catalogRows = suggestionsByMuscle.value[group] ?? []
    const excluded = workout.value.exercises.flatMap((ex) => {
        const activeSwap = swappedName(ex.exercise_id)
        return activeSwap ? [ex.name, activeSwap] : [ex.name]
    })
    return filterExerciseSuggestions(catalogRows, excluded)
})

const orderedExercises = computed(() =>
    orderExercises(workout.value?.exercises ?? [], orderState.value.recentIds, isDone),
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
    const activeName = swappedName(exercise.exercise_id) ?? exercise.name
    const label = isDone(exercise)
        ? `${activeName} done`
        : `${activeName}: set ${setsDone(exercise)}/${exercise.sets} done`
    restTimer.startFromTap(DEFAULT_REST_SECONDS, label)
}

function prefersReducedMotion() {
    return (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
}

async function scrollToMovedExercise() {
    await nextTick()
    const section = exerciseListSection.value
    if (!section) return
    const topIsAboveViewport = section.getBoundingClientRect().top < 0
    if (!topIsAboveViewport) return
    const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth'
    section.scrollIntoView?.({ behavior, block: 'start' })
}

function logProgressAndOrder(exercise: Exercise, applyProgress: () => void) {
    const wasFirst = orderedExercises.value[0]?.exercise_id === exercise.exercise_id
    recordingCompletion(() => {
        applyProgress()
        markLogged(exercise.exercise_id)
    }, true)
    restAfterProgress(exercise)
    const movedToTop =
        !wasFirst && !isDone(exercise) && orderedExercises.value[0]?.exercise_id === exercise.exercise_id
    if (movedToTop) void scrollToMovedExercise()
}

function onLogSet(exercise: Exercise) {
    if (isDone(exercise)) return
    logProgressAndOrder(exercise, () => logSet(exercise))
}

function onSetSetsDone(exercise: Exercise, count: number) {
    const previousSets = setsDone(exercise)
    const clampedCount = Math.max(0, Math.min(count, exercise.sets))
    if (clampedCount === previousSets) return
    if (clampedCount > previousSets) {
        logProgressAndOrder(exercise, () => setSetsDone(exercise, clampedCount))
        return
    }
    recordingCompletion(() => {
        setSetsDone(exercise, clampedCount)
        markUndone(exercise.exercise_id, setsDone(exercise))
    }, false)
}

function onToggleFinished(exercise: Exercise) {
    if (isDone(exercise)) {
        clear(exercise)
        markUndone(exercise.exercise_id, 0)
        return
    }
    recordingCompletion(() => {
        finish(exercise)
        markLogged(exercise.exercise_id)
    }, true)
    restAfterProgress(exercise)
}

function closeSwapPanel() {
    swapRequestSeq += 1
    swappingId.value = null
    swapMuscleGroup.value = null
    swapLoading.value = false
    swapError.value = ''
}

async function fetchSuggestionsForMuscle(group: MuscleGroup, requestSeq: number) {
    swapMuscleGroup.value = group
    swapError.value = ''
    if (suggestionsByMuscle.value[group]) {
        swapLoading.value = false
        return
    }
    swapLoading.value = true
    try {
        const rows = await listSuggestionsByMuscleGroup(group)
        if (requestSeq !== swapRequestSeq) return
        suggestionsByMuscle.value = { ...suggestionsByMuscle.value, [group]: rows }
    } catch (err) {
        if (requestSeq !== swapRequestSeq) return
        swapError.value = `Couldn't load alternatives: ${errorMessage(err)}`
    } finally {
        if (requestSeq === swapRequestSeq) swapLoading.value = false
    }
}

async function onToggleSwap(exercise: Exercise) {
    if (swappingId.value === exercise.exercise_id) {
        closeSwapPanel()
        return
    }

    editingId.value = null
    adding.value = false
    addDraft.value = undefined
    actionError.value = ''
    swapError.value = ''
    swappingId.value = exercise.exercise_id

    const requestSeq = ++swapRequestSeq
    if (exercise.muscle_group) {
        await fetchSuggestionsForMuscle(exercise.muscle_group, requestSeq)
        return
    }

    swapMuscleGroup.value = null
    swapLoading.value = true
    try {
        const detected = await classifyExerciseNow(exercise.exercise_id, exercise.name)
        if (requestSeq !== swapRequestSeq) return
        if (detected) {
            const target = workout.value?.exercises.find((item) => item.exercise_id === exercise.exercise_id)
            if (target) target.muscle_group = detected
            await fetchSuggestionsForMuscle(detected, requestSeq)
            return
        }
        swapLoading.value = false
    } catch {
        if (requestSeq !== swapRequestSeq) return
        swapLoading.value = false
    }
}

async function onSelectSwapMuscle(group: MuscleGroup) {
    const requestSeq = ++swapRequestSeq
    await fetchSuggestionsForMuscle(group, requestSeq)
}

function onUseSwapToday(exerciseId: number, canonicalName: string) {
    setSwap(exerciseId, canonicalName)
    closeSwapPanel()
}

function onRevertSwap(exerciseId: number) {
    clearSwap(exerciseId)
}

async function onAddSwapToPlan(sourceExercise: Exercise, canonicalName: string) {
    closeSwapPanel()
    editingId.value = null
    actionError.value = ''
    addDraft.value = buildPlanAdditionDraft(canonicalName, sourceExercise)
    addFormKey.value += 1
    adding.value = true
    await nextTick()
    const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth'
    addFormSection.value?.scrollIntoView?.({ behavior, block: 'nearest' })
}

function onReset() {
    reset()
    resetOrder()
    resetSwaps()
    closeSwapPanel()
    if (workout.value) void cancelPendingCompletion(workout.value.workout_id)
}

async function loadWorkout() {
    loading.value = true
    loadError.value = ''
    adding.value = false
    addDraft.value = undefined
    editingId.value = null
    closeSwapPanel()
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
    closeSwapPanel()
    actionError.value = ''
    addDraft.value = undefined
    addFormKey.value += 1
    adding.value = true
}

function cancelAdding() {
    adding.value = false
    addDraft.value = undefined
}

function startEditing(id: number) {
    adding.value = false
    addDraft.value = undefined
    closeSwapPanel()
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
        addDraft.value = undefined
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
        const nameChanged = existing !== undefined && existing.name.trim() !== input.name.trim()
        const updated = await updateExercise(exerciseId, input, existing?.name)
        const list = workout.value.exercises
        recordingCompletion(
            () => list.splice(list.findIndex((e) => e.exercise_id === exerciseId), 1, updated),
            true,
        )
        if (nameChanged) clearSwap(exerciseId)
        if (swappingId.value === exerciseId) closeSwapPanel()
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
            forgetDeletedExerciseOrder(exerciseId)
            forgetDeletedExerciseSwap(exerciseId)
        })
        if (swappingId.value === exerciseId) closeSwapPanel()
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

                <div v-if="adding" ref="addFormSection" class="surface">
                    <ExerciseForm
                        :key="addFormKey"
                        :initial="addDraft"
                        submit-label="Add exercise"
                        :busy="saving"
                        @submit="onAdd"
                        @cancel="cancelAdding"
                    />
                </div>

        <div v-if="workout.exercises.length === 0 && !adding" class="surface state-card">
          <div class="state-icon" aria-hidden="true">+</div>
          <h2>No exercises yet</h2>
          <p>Add the exercises you do in this workout.</p>
        </div>

                <div v-if="orderedExercises.length > 0" ref="exerciseListSection" class="exercise-list-section">
                    <TransitionGroup name="exercise-list" tag="div" class="exercise-list">
                        <ExerciseCard
                            v-for="ex in orderedExercises"
                            :key="ex.exercise_id"
                            :exercise="ex"
                            :editing="editingId === ex.exercise_id"
                            :sets-done="setsDone(ex)"
                            :busy="saving"
                            :swapped-name="swappedName(ex.exercise_id)"
                            :swapping="swappingId === ex.exercise_id"
                            :swap-muscle-group="swappingId === ex.exercise_id ? swapMuscleGroup : null"
                            :swap-suggestions="swappingId === ex.exercise_id ? activeSwapSuggestions : []"
                            :swap-loading="swappingId === ex.exercise_id && swapLoading"
                            :swap-error="swappingId === ex.exercise_id ? swapError : ''"
                            @log-set="onLogSet(ex)"
                            @set-sets-done="onSetSetsDone(ex, $event)"
                            @toggle-finished="onToggleFinished(ex)"
                            @edit="startEditing(ex.exercise_id)"
                            @cancel="editingId = null"
                            @save="onSave(ex.exercise_id, $event)"
                            @delete="onDelete(ex.exercise_id, ex.name)"
                            @toggle-swap="onToggleSwap(ex)"
                            @use-swap-today="onUseSwapToday(ex.exercise_id, $event)"
                            @revert-swap="onRevertSwap(ex.exercise_id)"
                            @add-swap-to-plan="onAddSwapToPlan(ex, $event)"
                            @select-swap-muscle="onSelectSwapMuscle"
                        />
                    </TransitionGroup>
                </div>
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

.exercise-list-section {
  scroll-margin-top: 1rem;
}

.exercise-list {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
}

.exercise-list-move {
  transition: transform 0.28s ease;
}

@media (prefers-reduced-motion: reduce) {
  .exercise-list-move {
    transition: none;
  }
}
</style>
