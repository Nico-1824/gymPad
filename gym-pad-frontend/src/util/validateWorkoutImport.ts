import type { ExerciseInput } from '@/types/workout'
import {
    MAX_IMPORTED_EXERCISES,
    MAX_NAME_LENGTH,
    MAX_REPS,
    MAX_SETS,
    MAX_WEIGHT,
    MIN_REPS,
    MIN_SETS,
    MIN_WEIGHT,
} from '@/util/exerciseLimits'

export type ImportedExerciseDraft = {
    name: string
    reps: string
    sets: string
    weight: string
}

export type WorkoutImportDraft = {
    workoutName: string
    exercises: ImportedExerciseDraft[]
}

export type ExerciseFieldErrors = Partial<Record<keyof ImportedExerciseDraft, string>>

export type ImportedExerciseValidation = {
    exercise: ExerciseInput | null
    errors: ExerciseFieldErrors
}

export type WorkoutImportValidation = {
    workoutNameError: string | null
    countError: string | null
    exerciseErrors: ExerciseFieldErrors[]
    validWorkout: { workoutName: string; exercises: ExerciseInput[] } | null
}

export const ORDER_HINT = 'is the order reps, sets, weight?'

const WHOLE_NUMBER = /^\d+$/
const WEIGHT_UNIT_SUFFIX = /\s*(kg|lbs?)$/i

export function validateName(name: string, label: string): string | null {
    const trimmed = name.trim()
    if (!trimmed) return `Missing ${label.toLowerCase()}`
    if (trimmed.length > MAX_NAME_LENGTH) return `${label} must be ${MAX_NAME_LENGTH} characters or fewer`
    return null
}

function parseWholeNumberInRange(
    raw: string,
    label: string,
    min: number,
    max: number,
): { value: number } | { error: string } {
    const trimmed = raw.trim()
    if (!trimmed) return { error: `Missing ${label.toLowerCase()}` }
    if (!WHOLE_NUMBER.test(trimmed)) return { error: `${label} must be a whole number` }
    const value = Number(trimmed)
    if (value < min || value > max) return { error: `${label} must be ${min}–${max} — ${ORDER_HINT}` }
    return { value }
}

export function validateImportedExercise(draft: ImportedExerciseDraft): ImportedExerciseValidation {
    const errors: ExerciseFieldErrors = {}

    const nameError = validateName(draft.name, 'Name')
    if (nameError) errors.name = nameError

    const reps = parseWholeNumberInRange(draft.reps, 'Reps', MIN_REPS, MAX_REPS)
    if ('error' in reps) errors.reps = reps.error

    const sets = parseWholeNumberInRange(draft.sets, 'Sets', MIN_SETS, MAX_SETS)
    if ('error' in sets) errors.sets = sets.error

    const weightWithoutUnit = draft.weight.trim().replace(WEIGHT_UNIT_SUFFIX, '')
    const weight = parseWholeNumberInRange(weightWithoutUnit, 'Weight', MIN_WEIGHT, MAX_WEIGHT)
    if ('error' in weight) errors.weight = weight.error

    if ('error' in reps || 'error' in sets || 'error' in weight || nameError) return { exercise: null, errors }

    return {
        exercise: { name: draft.name.trim(), reps: reps.value, sets: sets.value, weight: weight.value },
        errors,
    }
}

export function validateWorkoutImport(draft: WorkoutImportDraft): WorkoutImportValidation {
    const workoutNameError = validateName(draft.workoutName, 'Workout name')

    let countError: string | null = null
    if (draft.exercises.length === 0) countError = 'Add at least one exercise'
    else if (draft.exercises.length > MAX_IMPORTED_EXERCISES)
        countError = `You can import up to ${MAX_IMPORTED_EXERCISES} exercises at a time`

    const validations = draft.exercises.map(validateImportedExercise)
    const exerciseErrors = validations.map((v) => v.errors)
    const validExercises = validations.flatMap((v) => (v.exercise ? [v.exercise] : []))

    const everythingIsValid =
        !workoutNameError && !countError && validExercises.length === draft.exercises.length

    return {
        workoutNameError,
        countError,
        exerciseErrors,
        validWorkout: everythingIsValid
            ? { workoutName: draft.workoutName.trim(), exercises: validExercises }
            : null,
    }
}
