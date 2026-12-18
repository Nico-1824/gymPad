import { z } from 'zod'
import {
    MAX_NAME_LENGTH,
    MAX_REPS,
    MAX_SETS,
    MAX_WEIGHT,
    MIN_NAME_LENGTH,
    MIN_REPS,
    MIN_SETS,
    MIN_WEIGHT,
} from '../../src/util/exerciseLimits.js'

export const MAX_WORKOUTS_PER_IMPORT = 25
export const MAX_EXERCISES_PER_WORKOUT = 50
export const MAX_TOTAL_EXERCISES_PER_IMPORT = 250
export const LBS_PER_KG = 2.20462262185

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const ISO_TIMESTAMP_WITH_ZONE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/

export const weightUnitSchema = z.enum(['lbs', 'kg'])

export const importExerciseInputSchema = z.object({
    name: z
        .string()
        .trim()
        .min(MIN_NAME_LENGTH, 'Exercise name is required')
        .max(MAX_NAME_LENGTH, `Exercise name must be at most ${MAX_NAME_LENGTH} characters`)
        .describe('Custom exercise name (1-100 characters)'),
    sets: z
        .number()
        .int('Sets must be a whole number')
        .min(MIN_SETS, `Sets must be at least ${MIN_SETS}`)
        .max(MAX_SETS, `Sets must be at most ${MAX_SETS}`)
        .describe(`Number of sets (${MIN_SETS}-${MAX_SETS})`),
    reps: z
        .number()
        .int('Reps must be a whole number')
        .min(MIN_REPS, `Reps must be at least ${MIN_REPS}`)
        .max(MAX_REPS, `Reps must be at most ${MAX_REPS}`)
        .describe(`Number of reps (${MIN_REPS}-${MAX_REPS})`),
    weight: z
        .number()
        .finite('Weight must be a finite number')
        .min(MIN_WEIGHT, `Weight must be at least ${MIN_WEIGHT}`)
        .nullable()
        .optional()
        .describe('Weight amount (0-9999 lbs after any kg conversion), or null/omitted for bodyweight'),
    unit: weightUnitSchema
        .optional()
        .describe('Weight unit ("lbs" or "kg"). Defaults to "lbs". Values in "kg" are converted and rounded to whole lbs.'),
})

export const importWorkoutInputSchema = z.object({
    workout_name: z
        .string()
        .trim()
        .min(MIN_NAME_LENGTH, 'Workout name is required')
        .max(MAX_NAME_LENGTH, `Workout name must be at most ${MAX_NAME_LENGTH} characters`)
        .describe('Workout plan name (1-100 characters). Matches existing workouts case-insensitively to merge.'),
    last_completed_at: z
        .string()
        .trim()
        .min(1)
        .nullable()
        .optional()
        .describe('Optional completion date as YYYY-MM-DD or ISO-8601 timestamp with timezone. Omit or null if unknown.'),
    exercises: z
        .array(importExerciseInputSchema)
        .max(MAX_EXERCISES_PER_WORKOUT, `At most ${MAX_EXERCISES_PER_WORKOUT} exercises per workout`)
        .describe(`Exercises in this workout plan (up to ${MAX_EXERCISES_PER_WORKOUT})`),
})

export const importWorkoutsToolInputShape = {
    workouts: z
        .array(importWorkoutInputSchema)
        .min(1, 'Provide at least 1 workout to import')
        .max(MAX_WORKOUTS_PER_IMPORT, `At most ${MAX_WORKOUTS_PER_IMPORT} workouts per import`)
        .describe(`Workout plans to import (1-${MAX_WORKOUTS_PER_IMPORT} workouts, up to ${MAX_TOTAL_EXERCISES_PER_IMPORT} total exercises)`),
    dry_run: z
        .boolean()
        .default(true)
        .describe('When true (default), validates and returns a create/merge preview without saving. Call again with dry_run: false after user confirmation.'),
}

export const importWorkoutsToolInputSchema = z.object(importWorkoutsToolInputShape)

export type WeightUnit = z.infer<typeof weightUnitSchema>
export type ImportExerciseInput = z.infer<typeof importExerciseInputSchema>
export type ImportWorkoutInput = z.infer<typeof importWorkoutInputSchema>
export type ImportWorkoutsToolInput = z.infer<typeof importWorkoutsToolInputSchema>

export type NormalizedExercise = {
    name: string
    sets: number
    reps: number
    weight: number | null
}

export type NormalizedWorkout = {
    workout_name: string
    last_completed_at: string | null
    exercises: NormalizedExercise[]
}

export type ExistingExerciseRecord = {
    exercise_id: number
    name: string
    sets: number
    reps: number
    weight: number | null
}

export type ExistingWorkoutRecord = {
    workout_id: number
    workout_name: string
    last_completed_at: string | null
    exercises: ExistingExerciseRecord[]
}

export type NormalizationResult =
    | { ok: true; workouts: NormalizedWorkout[]; warnings: string[] }
    | { ok: false; errors: string[] }

export type ExerciseStats = {
    sets: number
    reps: number
    weight: number | null
}

export type PlannedExerciseDiff =
    | { action: 'create'; name: string; after: ExerciseStats }
    | { action: 'update'; name: string; existing_name: string; before: ExerciseStats; after: ExerciseStats }
    | { action: 'unchanged'; name: string; existing_name: string; current: ExerciseStats }

export type PlannedWorkoutDiff = {
    action: 'create' | 'merge'
    workout_name: string
    existing_workout_id: number | null
    existing_workout_name: string | null
    last_completed_at_change: { before: string | null; after: string | null; will_update: boolean }
    untouched_existing_exercises: number
    exercises: PlannedExerciseDiff[]
}

export type ImportPreviewPlan = {
    summary: {
        workouts_to_create: number
        workouts_to_merge: number
        exercises_to_create: number
        exercises_to_update: number
        exercises_unchanged: number
    }
    warnings: string[]
    workouts: PlannedWorkoutDiff[]
}

function normalizeLookupKey(name: string): string {
    return name.trim().toLowerCase()
}

export function parseImportTimestamp(raw: string | null | undefined): { ok: true; value: string | null } | { ok: false; error: string } {
    if (raw === null || raw === undefined) return { ok: true, value: null }
    const trimmed = raw.trim()
    if (!trimmed) return { ok: true, value: null }

    const dateOnlyMatch = DATE_ONLY_PATTERN.exec(trimmed)
    if (dateOnlyMatch) {
        const year = Number(dateOnlyMatch[1])
        const month = Number(dateOnlyMatch[2])
        const day = Number(dateOnlyMatch[3])
        const utcDate = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0))
        const calendarMatchesInput =
            utcDate.getUTCFullYear() === year &&
            utcDate.getUTCMonth() === month - 1 &&
            utcDate.getUTCDate() === day
        if (!calendarMatchesInput) {
            return { ok: false, error: `Invalid calendar date "${trimmed}"` }
        }
        return { ok: true, value: utcDate.toISOString() }
    }

    if (!ISO_TIMESTAMP_WITH_ZONE_PATTERN.test(trimmed)) {
        return {
            ok: false,
            error: `Invalid timestamp "${trimmed}". Use YYYY-MM-DD or an ISO-8601 timestamp with timezone (e.g. 2026-12-16T18:00:00Z).`,
        }
    }

    const parsedMs = Date.parse(trimmed)
    if (Number.isNaN(parsedMs)) {
        return { ok: false, error: `Invalid timestamp "${trimmed}"` }
    }
    return { ok: true, value: new Date(parsedMs).toISOString() }
}

function pickLaterTimestamp(first: string | null, second: string | null): string | null {
    if (!first) return second
    if (!second) return first
    return Date.parse(second) > Date.parse(first) ? second : first
}

function normalizeWeightToLbs(
    rawWeight: number | null | undefined,
    unit: WeightUnit | undefined,
    exerciseLabel: string,
    warnings: string[],
): { ok: true; value: number | null } | { ok: false; error: string } {
    if (rawWeight === null || rawWeight === undefined) return { ok: true, value: null }
    if (!Number.isFinite(rawWeight) || rawWeight < MIN_WEIGHT) {
        return { ok: false, error: `${exerciseLabel}: weight must be at least ${MIN_WEIGHT}` }
    }

    let weightInLbs: number
    if (unit === 'kg') {
        weightInLbs = Math.round(rawWeight * LBS_PER_KG)
        warnings.push(`${exerciseLabel}: converted ${rawWeight} kg to ${weightInLbs} lbs`)
    } else if (!Number.isInteger(rawWeight)) {
        weightInLbs = Math.round(rawWeight)
        warnings.push(`${exerciseLabel}: rounded ${rawWeight} lbs to ${weightInLbs} lbs`)
    } else {
        weightInLbs = rawWeight
    }

    if (weightInLbs > MAX_WEIGHT) {
        return {
            ok: false,
            error: `${exerciseLabel}: weight ${weightInLbs} lbs exceeds maximum of ${MAX_WEIGHT} lbs`,
        }
    }
    return { ok: true, value: weightInLbs }
}

export function normalizeImportBatch(rawWorkouts: ImportWorkoutInput[]): NormalizationResult {
    const errors: string[] = []
    const warnings: string[] = []

    if (rawWorkouts.length < 1 || rawWorkouts.length > MAX_WORKOUTS_PER_IMPORT) {
        errors.push(`Import must contain between 1 and ${MAX_WORKOUTS_PER_IMPORT} workouts`)
        return { ok: false, errors }
    }

    const totalRawExercises = rawWorkouts.reduce((sum, workout) => sum + workout.exercises.length, 0)
    if (totalRawExercises > MAX_TOTAL_EXERCISES_PER_IMPORT) {
        errors.push(
            `Import contains ${totalRawExercises} exercises, exceeding the limit of ${MAX_TOTAL_EXERCISES_PER_IMPORT} total exercises`,
        )
        return { ok: false, errors }
    }

    const collapsedWorkouts: NormalizedWorkout[] = []
    const workoutIndexByKey = new Map<string, number>()

    for (let workoutIdx = 0; workoutIdx < rawWorkouts.length; workoutIdx++) {
        const rawWorkout = rawWorkouts[workoutIdx]
        if (!rawWorkout) continue

        const workoutName = rawWorkout.workout_name.trim()
        if (workoutName.length < MIN_NAME_LENGTH || workoutName.length > MAX_NAME_LENGTH) {
            errors.push(`Workout #${workoutIdx + 1}: name must be ${MIN_NAME_LENGTH}-${MAX_NAME_LENGTH} characters`)
            continue
        }

        if (rawWorkout.exercises.length > MAX_EXERCISES_PER_WORKOUT) {
            errors.push(
                `Workout "${workoutName}": has ${rawWorkout.exercises.length} exercises, exceeding the limit of ${MAX_EXERCISES_PER_WORKOUT}`,
            )
            continue
        }

        const parsedDate = parseImportTimestamp(rawWorkout.last_completed_at)
        if (!parsedDate.ok) {
            errors.push(`Workout "${workoutName}": ${parsedDate.error}`)
            continue
        }

        const normalizedExercises: NormalizedExercise[] = []
        for (let exerciseIdx = 0; exerciseIdx < rawWorkout.exercises.length; exerciseIdx++) {
            const rawExercise = rawWorkout.exercises[exerciseIdx]
            if (!rawExercise) continue

            const exerciseName = rawExercise.name.trim()
            const exerciseLabel = `${workoutName} / ${exerciseName || `exercise #${exerciseIdx + 1}`}`

            if (exerciseName.length < MIN_NAME_LENGTH || exerciseName.length > MAX_NAME_LENGTH) {
                errors.push(`${exerciseLabel}: name must be ${MIN_NAME_LENGTH}-${MAX_NAME_LENGTH} characters`)
                continue
            }
            if (!Number.isInteger(rawExercise.sets) || rawExercise.sets < MIN_SETS || rawExercise.sets > MAX_SETS) {
                errors.push(`${exerciseLabel}: sets must be an integer between ${MIN_SETS} and ${MAX_SETS}`)
                continue
            }
            if (!Number.isInteger(rawExercise.reps) || rawExercise.reps < MIN_REPS || rawExercise.reps > MAX_REPS) {
                errors.push(`${exerciseLabel}: reps must be an integer between ${MIN_REPS} and ${MAX_REPS}`)
                continue
            }

            const weightResult = normalizeWeightToLbs(rawExercise.weight, rawExercise.unit, exerciseLabel, warnings)
            if (!weightResult.ok) {
                errors.push(weightResult.error)
                continue
            }

            normalizedExercises.push({
                name: exerciseName,
                sets: rawExercise.sets,
                reps: rawExercise.reps,
                weight: weightResult.value,
            })
        }

        const workoutKey = normalizeLookupKey(workoutName)
        const existingIndex = workoutIndexByKey.get(workoutKey)
        if (existingIndex === undefined) {
            const target: NormalizedWorkout = {
                workout_name: workoutName,
                last_completed_at: parsedDate.value,
                exercises: [],
            }
            mergeExercisesIntoWorkout(target, normalizedExercises, warnings)
            workoutIndexByKey.set(workoutKey, collapsedWorkouts.length)
            collapsedWorkouts.push(target)
        } else {
            const target = collapsedWorkouts[existingIndex]
            if (target) {
                warnings.push(`Merged duplicate workout "${workoutName}" within import payload into "${target.workout_name}"`)
                target.last_completed_at = pickLaterTimestamp(target.last_completed_at, parsedDate.value)
                mergeExercisesIntoWorkout(target, normalizedExercises, warnings)
                if (target.exercises.length > MAX_EXERCISES_PER_WORKOUT) {
                    errors.push(
                        `Workout "${target.workout_name}": combined exercises (${target.exercises.length}) exceed the limit of ${MAX_EXERCISES_PER_WORKOUT}`,
                    )
                }
            }
        }
    }

    if (errors.length > 0) return { ok: false, errors }
    return { ok: true, workouts: collapsedWorkouts, warnings }
}

function mergeExercisesIntoWorkout(
    target: NormalizedWorkout,
    incomingExercises: NormalizedExercise[],
    warnings: string[],
): void {
    const exerciseIndexByKey = new Map<string, number>()
    target.exercises.forEach((exercise, idx) => {
        exerciseIndexByKey.set(normalizeLookupKey(exercise.name), idx)
    })

    for (const incoming of incomingExercises) {
        const key = normalizeLookupKey(incoming.name)
        const existingIdx = exerciseIndexByKey.get(key)
        if (existingIdx === undefined) {
            exerciseIndexByKey.set(key, target.exercises.length)
            target.exercises.push({ ...incoming })
        } else {
            const existing = target.exercises[existingIdx]
            if (existing) {
                warnings.push(
                    `${target.workout_name} / ${existing.name}: duplicate exercise in payload collapsed (using latest values)`,
                )
                target.exercises[existingIdx] = {
                    name: existing.name,
                    sets: incoming.sets,
                    reps: incoming.reps,
                    weight: incoming.weight,
                }
            }
        }
    }
}

function statsMatch(first: ExerciseStats, second: ExerciseStats): boolean {
    return first.sets === second.sets && first.reps === second.reps && first.weight === second.weight
}

export function planImportDiff(
    normalizedWorkouts: NormalizedWorkout[],
    existingWorkouts: ExistingWorkoutRecord[],
    warnings: string[] = [],
): ImportPreviewPlan {
    const existingByKey = new Map<string, ExistingWorkoutRecord>()
    for (const workout of existingWorkouts) {
        const key = normalizeLookupKey(workout.workout_name)
        if (!existingByKey.has(key)) existingByKey.set(key, workout)
    }

    const summary = {
        workouts_to_create: 0,
        workouts_to_merge: 0,
        exercises_to_create: 0,
        exercises_to_update: 0,
        exercises_unchanged: 0,
    }
    const plannedWorkouts: PlannedWorkoutDiff[] = []

    for (const incomingWorkout of normalizedWorkouts) {
        const existingWorkout = existingByKey.get(normalizeLookupKey(incomingWorkout.workout_name))

        if (!existingWorkout) {
            summary.workouts_to_create += 1
            summary.exercises_to_create += incomingWorkout.exercises.length
            plannedWorkouts.push({
                action: 'create',
                workout_name: incomingWorkout.workout_name,
                existing_workout_id: null,
                existing_workout_name: null,
                last_completed_at_change: {
                    before: null,
                    after: incomingWorkout.last_completed_at,
                    will_update: incomingWorkout.last_completed_at !== null,
                },
                untouched_existing_exercises: 0,
                exercises: incomingWorkout.exercises.map((exercise) => ({
                    action: 'create',
                    name: exercise.name,
                    after: { sets: exercise.sets, reps: exercise.reps, weight: exercise.weight },
                })),
            })
            continue
        }

        summary.workouts_to_merge += 1
        const existingExerciseByKey = new Map<string, ExistingExerciseRecord>()
        for (const existingExercise of existingWorkout.exercises) {
            const key = normalizeLookupKey(existingExercise.name)
            if (!existingExerciseByKey.has(key)) existingExerciseByKey.set(key, existingExercise)
        }

        const matchedExistingIds = new Set<number>()
        const plannedExercises: PlannedExerciseDiff[] = []

        for (const incomingExercise of incomingWorkout.exercises) {
            const existingExercise = existingExerciseByKey.get(normalizeLookupKey(incomingExercise.name))
            const after: ExerciseStats = {
                sets: incomingExercise.sets,
                reps: incomingExercise.reps,
                weight: incomingExercise.weight,
            }

            if (!existingExercise) {
                summary.exercises_to_create += 1
                plannedExercises.push({
                    action: 'create',
                    name: incomingExercise.name,
                    after,
                })
                continue
            }

            matchedExistingIds.add(existingExercise.exercise_id)
            const before: ExerciseStats = {
                sets: existingExercise.sets,
                reps: existingExercise.reps,
                weight: existingExercise.weight,
            }

            if (statsMatch(before, after)) {
                summary.exercises_unchanged += 1
                plannedExercises.push({
                    action: 'unchanged',
                    name: incomingExercise.name,
                    existing_name: existingExercise.name,
                    current: before,
                })
            } else {
                summary.exercises_to_update += 1
                plannedExercises.push({
                    action: 'update',
                    name: incomingExercise.name,
                    existing_name: existingExercise.name,
                    before,
                    after,
                })
            }
        }

        const nextCompletedAt = pickLaterTimestamp(existingWorkout.last_completed_at, incomingWorkout.last_completed_at)
        const willAdvanceDate =
            incomingWorkout.last_completed_at !== null &&
            nextCompletedAt !== existingWorkout.last_completed_at &&
            (existingWorkout.last_completed_at === null ||
                Date.parse(incomingWorkout.last_completed_at) > Date.parse(existingWorkout.last_completed_at))

        plannedWorkouts.push({
            action: 'merge',
            workout_name: incomingWorkout.workout_name,
            existing_workout_id: existingWorkout.workout_id,
            existing_workout_name: existingWorkout.workout_name,
            last_completed_at_change: {
                before: existingWorkout.last_completed_at,
                after: willAdvanceDate ? incomingWorkout.last_completed_at : existingWorkout.last_completed_at,
                will_update: willAdvanceDate,
            },
            untouched_existing_exercises: existingWorkout.exercises.length - matchedExistingIds.size,
            exercises: plannedExercises,
        })
    }

    return {
        summary,
        warnings: [...warnings],
        workouts: plannedWorkouts,
    }
}
