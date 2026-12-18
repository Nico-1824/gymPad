import { supabase } from '@/util/supabase'
import type { Exercise, ExerciseInput, Workout } from '@/types/workout'

const EXERCISE_COLUMNS = 'exercise_id, name, sets, reps, weight, muscle_group'
const WORKOUT_COLUMNS = `workout_id, workout_name, last_completed_at, exercises(${EXERCISE_COLUMNS})`
const CLASSIFY_BATCH_SIZE = 8

type ExerciseClassificationTarget = {
    exercise_id: number
    name: string
}

async function runClassifyBatchesSequentially(targets: ExerciseClassificationTarget[]): Promise<void> {
    for (let index = 0; index < targets.length; index += CLASSIFY_BATCH_SIZE) {
        const batch = targets.slice(index, index + CLASSIFY_BATCH_SIZE)
        try {
            await supabase.functions.invoke('classify-exercise', { body: { exercises: batch } })
        } catch {}
    }
}

export function classifyExercisesInBackground(exercises: ExerciseClassificationTarget[]): void {
    const targets = exercises
        .map((item) => ({ exercise_id: item.exercise_id, name: item.name.trim() }))
        .filter((item) => item.name.length > 0)
    if (targets.length === 0) return

    void runClassifyBatchesSequentially(targets)
}

export async function listWorkouts(): Promise<Workout[]> {
    const { data, error } = await supabase
        .from('workouts')
        .select(WORKOUT_COLUMNS)
        .order('created_at', { ascending: true })
        .order('created_at', { referencedTable: 'exercises', ascending: true })
        .order('exercise_id', { referencedTable: 'exercises', ascending: true })
    if (error) throw error
    return data
}

export async function getWorkout(workoutId: number): Promise<Workout | null> {
    const { data, error } = await supabase
        .from('workouts')
        .select(WORKOUT_COLUMNS)
        .eq('workout_id', workoutId)
        .order('created_at', { referencedTable: 'exercises', ascending: true })
        .order('exercise_id', { referencedTable: 'exercises', ascending: true })
        .maybeSingle()
    if (error) throw error
    return data
}

export async function createWorkout(name: string): Promise<Workout> {
    const userIdIsFilledInByDatabaseDefault = { workout_name: name }
    const { data, error } = await supabase
        .from('workouts')
        .insert(userIdIsFilledInByDatabaseDefault)
        .select(WORKOUT_COLUMNS)
        .single()
    if (error) throw error
    return data
}

export async function createWorkoutWithExercises(workoutName: string, exercises: ExerciseInput[]): Promise<Workout> {
    const { data: createdWorkoutId, error } = await supabase.rpc('create_workout_with_exercises', {
        new_workout_name: workoutName,
        new_exercises: exercises,
    })
    if (error) throw error
    const workout = await getWorkout(createdWorkoutId)
    if (!workout) throw new Error('The workout was created but could not be loaded.')
    classifyExercisesInBackground(workout.exercises)
    return workout
}

export async function renameWorkout(workoutId: number, name: string): Promise<void> {
    const { error } = await supabase
        .from('workouts')
        .update({ workout_name: name })
        .eq('workout_id', workoutId)
    if (error) throw error
}

export async function recordWorkoutDone(workoutId: number, dateWhichDone: Date): Promise<void> {
    const { error } = await supabase.rpc('schedule_workout_snapshot', {
        target_workout_id: workoutId,
        completion_time: dateWhichDone.toISOString(),
    })
    if (error) throw error
}

export async function cancelPendingWorkoutSnapshot(workoutId: number): Promise<void> {
    const { error } = await supabase
        .from('pending_workout_snapshots')
        .delete()
        .eq('workout_id', workoutId)
    if (error) throw error
}

export async function deleteWorkoutAndItsExercises(workoutId: number): Promise<void> {
    const { error } = await supabase.from('workouts').delete().eq('workout_id', workoutId)
    if (error) throw error
}

export async function createExercise(workoutId: number, input: ExerciseInput): Promise<Exercise> {
    const { data, error } = await supabase
        .from('exercises')
        .insert({ ...input, workout_id: workoutId })
        .select(EXERCISE_COLUMNS)
        .single()
    if (error) throw error
    classifyExercisesInBackground([data])
    return data
}

export async function updateExercise(
    exerciseId: number,
    input: ExerciseInput,
    previousName?: string,
): Promise<Exercise> {
    const nameChanged =
        previousName === undefined || previousName.trim() !== input.name.trim()
    const payload = nameChanged ? { ...input, muscle_group: null } : input
    const { data, error } = await supabase
        .from('exercises')
        .update(payload)
        .eq('exercise_id', exerciseId)
        .select(EXERCISE_COLUMNS)
        .single()
    if (error) throw error
    if (nameChanged) classifyExercisesInBackground([data])
    return data
}

export async function deleteExercise(exerciseId: number): Promise<void> {
    const { error } = await supabase.from('exercises').delete().eq('exercise_id', exerciseId)
    if (error) throw error
}

export function errorMessage(err: unknown): string {
    if (err && typeof err === 'object' && 'message' in err) return String(err.message)
    return 'Something went wrong.'
}
