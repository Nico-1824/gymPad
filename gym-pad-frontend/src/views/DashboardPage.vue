<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import type { ExerciseInput, ExerciseWeightLog, Workout } from '@/types/workout'
import {
  listWorkouts,
  createWorkout,
  createWorkoutWithExercises,
  renameWorkout,
  deleteWorkoutAndItsExercises,
  errorMessage,
} from '@/api/workouts'
import { listExerciseWeightLogs } from '@/api/metrics'
import AppHeader from '@/components/AppHeader.vue'
import DashboardFabMenu from '@/components/DashboardFabMenu.vue'
import ProgressSummaryCard from '@/components/ProgressSummaryCard.vue'
import WorkoutCard from '@/components/WorkoutCard.vue'
import NameForm from '@/components/NameForm.vue'
import ImportWorkoutDialog from '@/components/ImportWorkoutDialog.vue'
import IosInstallBanner from '@/components/IosInstallBanner.vue'
import { useIosInstallTutorial } from '@/composables/useIosInstallTutorial'
import { needsHomeScreenInstall } from '@/util/iosInstall'
import { computeProgressSummary } from '@/util/progressMetrics'
import { flushPendingCompletions } from '@/util/workoutCompletion'

const workouts = ref<Workout[]>([])
const weightLogs = ref<ExerciseWeightLog[]>([])
const logsLoaded = ref(false)
const loading = ref(true)
const loadError = ref('')

const progressSummary = computed(() => computeProgressSummary(weightLogs.value))
const iosInstallTutorial = useIosInstallTutorial()
const showInstallBanner = computed(
  () => needsHomeScreenInstall() && !iosInstallTutorial.bannerDismissed.value,
)

const adding = ref(false)
const editingId = ref<number | null>(null)
const saving = ref(false)
const actionError = ref('')

const importing = ref(false)
const importSaving = ref(false)
const importError = ref('')

async function loadWorkouts() {
  loading.value = true
  loadError.value = ''
  try {
    await flushPendingCompletions()
    const [loadedWorkouts, loadedLogs] = await Promise.all([
      listWorkouts(),
      listExerciseWeightLogs()
        .then((logs) => {
          logsLoaded.value = true
          return logs
        })
        .catch(() => {
          logsLoaded.value = false
          return [] as ExerciseWeightLog[]
        }),
    ])
    workouts.value = loadedWorkouts
    weightLogs.value = loadedLogs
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

async function onAdd(name: string) {
  saving.value = true
  actionError.value = ''
  try {
    workouts.value.push(await createWorkout(name))
    adding.value = false
  } catch (err) {
    actionError.value = `Couldn't add workout: ${errorMessage(err)}`
  } finally {
    saving.value = false
  }
}

function startImporting() {
  adding.value = false
  importError.value = ''
  importing.value = true
}

async function onImport(workout: { workoutName: string; exercises: ExerciseInput[] }) {
  importSaving.value = true
  importError.value = ''
  try {
    workouts.value.push(await createWorkoutWithExercises(workout.workoutName, workout.exercises))
    importing.value = false
  } catch (err) {
    importError.value = `Couldn't create workout: ${errorMessage(err)}`
  } finally {
    importSaving.value = false
  }
}

async function onRename(workout: Workout, name: string) {
  saving.value = true
  actionError.value = ''
  try {
    await renameWorkout(workout.workout_id, name)
    workout.workout_name = name
    editingId.value = null
  } catch (err) {
    actionError.value = `Couldn't rename workout: ${errorMessage(err)}`
  } finally {
    saving.value = false
  }
}

async function onDelete(workout: Workout) {
  const count = workout.exercises.length
  const extra = count ? ` and its ${count} exercise${count === 1 ? '' : 's'}` : ''
  if (!confirm(`Delete "${workout.workout_name}"${extra}? This can't be undone.`)) return

  saving.value = true
  actionError.value = ''
  try {
    await deleteWorkoutAndItsExercises(workout.workout_id)
    workouts.value = workouts.value.filter((w) => w.workout_id !== workout.workout_id)
  } catch (err) {
    actionError.value = `Couldn't delete workout: ${errorMessage(err)}`
  } finally {
    saving.value = false
  }
}

onMounted(loadWorkouts)
</script>

<template>
  <div class="page">
    <AppHeader />

    <main class="page-column dashboard-column">
      <div v-if="loading" class="workout-container">
        <div class="workout-grid">
          <div v-for="n in 4" :key="n" class="surface skeleton-card" aria-hidden="true">
            <div class="skeleton-line title"></div>
            <div class="skeleton-line"></div>
            <div class="skeleton-line short"></div>
          </div>
        </div>
        <span class="sr-only" role="status">Loading workouts…</span>
      </div>

      <div v-else-if="loadError" class="surface state-card error" role="alert">
        <div class="state-icon" aria-hidden="true">!</div>
        <h2>Couldn't load your workouts</h2>
        <p>{{ loadError }}</p>
        <button type="button" class="btn btn-primary" @click="loadWorkouts">Try again</button>
      </div>

      <div v-else class="workout-container">
        <div class="toolbar">
          <h1>Your workouts</h1>
          <span v-if="workouts.length" class="workout-count">{{ workouts.length }} plans</span>
        </div>

        <IosInstallBanner
          v-if="showInstallBanner"
          @open="iosInstallTutorial.openTutorial"
          @dismiss="iosInstallTutorial.dismissBanner"
        />

        <ProgressSummaryCard v-if="workouts.length && logsLoaded" :summary="progressSummary" />

        <p v-if="actionError" class="error-banner" role="alert">{{ actionError }}</p>

        <div v-if="adding" class="surface add-card">
          <NameForm
            placeholder="Workout name, e.g. Push Day"
            submit-label="Add workout"
            :busy="saving"
            @submit="onAdd"
            @cancel="adding = false"
          />
        </div>

        <div v-if="workouts.length === 0 && !adding" class="surface state-card empty-card">
          <div class="state-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M6 12h12" stroke-linecap="round" />
              <rect x="3.5" y="8" width="2.5" height="8" rx="1" />
              <rect x="18" y="8" width="2.5" height="8" rx="1" />
            </svg>
          </div>
          <h2>No workouts yet</h2>
          <p>Tap + below to create your first workout or bulk import a plan.</p>
        </div>

        <div v-if="workouts.length" class="workout-grid">
          <WorkoutCard
            v-for="w in workouts"
            :key="w.workout_id"
            :workout="w"
            :editing="editingId === w.workout_id"
            :busy="saving"
            @edit="startEditing(w.workout_id)"
            @cancel="editingId = null"
            @rename="onRename(w, $event)"
            @delete="onDelete(w)"
          />
        </div>
      </div>
    </main>

    <DashboardFabMenu
      v-if="!loading && !loadError && !adding && !importing"
      @new-workout="startAdding"
      @bulk-import="startImporting"
    />

    <ImportWorkoutDialog
      v-if="importing"
      :busy="importSaving"
      :error="importError"
      @create="onImport"
      @close="importing = false"
    />
  </div>
</template>

<style scoped>
.dashboard-column {
  max-width: 960px;
}

.workout-container {
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
  padding-bottom: 5.5rem;
}

.toolbar {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
}

.toolbar h1 {
  margin: 0;
  font-size: clamp(1.45rem, 4vw, 1.9rem);
  font-weight: 640;
  letter-spacing: -0.02em;
}

.workout-count {
  font-size: 0.92rem;
  font-weight: 600;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.add-card,
.empty-card {
  max-width: 560px;
  width: 100%;
}

.workout-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
  gap: 1rem;
  width: 100%;
}

@media (max-width: 540px) {
  .workout-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
  }
}

@media (max-width: 360px) {
  .workout-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.skeleton-card {
  min-height: 11.5rem;
}
</style>
