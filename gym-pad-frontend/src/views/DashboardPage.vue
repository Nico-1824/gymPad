<script setup lang="ts">
import { ref, onMounted } from 'vue'
import type { ExerciseInput, Workout } from '@/types/workout'
import { listWorkouts, createWorkout, createWorkoutWithExercises, renameWorkout, deleteWorkoutAndItsExercises, errorMessage } from '@/api/workouts'
import AppHeader from '@/components/AppHeader.vue'
import WorkoutCard from '@/components/WorkoutCard.vue'
import NameForm from '@/components/NameForm.vue'
import ImportWorkoutDialog from '@/components/ImportWorkoutDialog.vue'
import { flushPendingCompletions } from '@/util/workoutCompletion'

const workouts = ref<Workout[]>([])
const loading = ref(true)
const loadError = ref('')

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
        workouts.value = await listWorkouts()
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

        <div class="page-column">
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
                <div class="state-icon">!</div>
                <h2>Couldn't load your workouts</h2>
                <p>{{ loadError }}</p>
                <button type="button" class="btn btn-primary" @click="loadWorkouts">Try again</button>
            </div>

            <div class="workout-container" v-else>
                <div class="toolbar full-row">
                    <h2>Your workouts</h2>
                    <div v-if="!adding" class="toolbar-actions">
                        <button type="button" class="btn btn-secondary toolbar-button" @click="startAdding">
                            + New workout
                        </button>
                        <button type="button" class="btn btn-secondary toolbar-button" @click="startImporting">
                            Import from notes
                        </button>
                    </div>
                </div>

                <p v-if="actionError" class="error-banner full-row" role="alert">{{ actionError }}</p>

                <div v-if="adding" class="surface full-row">
                    <NameForm
                        placeholder="Workout name, e.g. Push Day"
                        submit-label="Add workout"
                        :busy="saving"
                        @submit="onAdd"
                        @cancel="adding = false"
                    />
                </div>

                <div v-if="workouts.length === 0 && !adding" class="surface state-card full-row">
                    <div class="state-icon">🏋️</div>
                    <h2>No workouts yet</h2>
                    <p>Create your first workout, or import one from your notes.</p>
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
        </div>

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
.toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
}

.toolbar-actions {
    display: flex;
    gap: 0.5rem;
}

.toolbar-button {
    background: var(--card-bg);
}

.toolbar h2 {
    margin: 0;
    font-size: clamp(1.25rem, 5vw, 1.5rem);
}

/* The dashboard is wider than the other pages so the grid has room */
.page-column {
    max-width: 1100px;
}

/* Toolbar, banner, form, empty state and card grid stacked and centred */
.workout-container {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1rem;
}

/* Toolbar, error banner, add form and empty state: 500px wide, like before */
.full-row {
    width: 100%;
    max-width: 500px;
}

.workout-grid {
    --gap: 1.25rem;
    width: 100%;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--gap);
}

.workout-grid > * {
    flex: 0 0 14rem;
}

@media (max-width: 600px) {
    .workout-grid {
        --gap: 0.75rem;
    }

    .workout-grid > * {
        flex-basis: calc(50% - var(--gap) / 2);
    }
}

.skeleton-card {
    min-height: 11rem;
}

</style>
