import { describe, it, expect } from 'vitest'
import { validateImportedExercise, validateWorkoutImport } from '@/util/validateWorkoutImport'
import { MAX_NAME_LENGTH } from '@/util/exerciseLimits'

const validRow = { name: 'Chest Press', reps: '10', sets: '3', weight: '100' }

describe('validateImportedExercise', () => {
    it('accepts a row edited in the review step', () => {
        expect(validateImportedExercise({ name: ' Chest Press ', reps: ' 12', sets: '4 ', weight: '80 kg' })).toEqual({
            exercise: { name: 'Chest Press', reps: 12, sets: 4, weight: 80 },
            errors: {},
        })
    })

    it('treats whitespace-only fields as missing', () => {
        const { exercise, errors } = validateImportedExercise({ name: '  ', reps: ' ', sets: '', weight: ' ' })

        expect(exercise).toBeNull()
        expect(errors).toEqual({
            name: 'Missing name',
            reps: 'Missing reps',
            sets: 'Missing sets',
            weight: 'Missing weight',
        })
    })

    it('only allows a unit suffix on the weight', () => {
        const { errors } = validateImportedExercise({ ...validRow, reps: '10kg' })

        expect(errors).toEqual({ reps: 'Reps must be a whole number' })
    })

    it('rejects negative numbers', () => {
        const { errors } = validateImportedExercise({ ...validRow, weight: '-5' })

        expect(errors).toEqual({ weight: 'Weight must be a whole number' })
    })

    it(`rejects names over ${MAX_NAME_LENGTH} characters`, () => {
        const { errors } = validateImportedExercise({ ...validRow, name: 'x'.repeat(MAX_NAME_LENGTH + 1) })

        expect(errors.name).toContain(String(MAX_NAME_LENGTH))
    })
})

describe('validateWorkoutImport', () => {
    it('returns no workout while any row is invalid, with errors per row', () => {
        const result = validateWorkoutImport({
            workoutName: 'Chest Day',
            exercises: [validRow, { ...validRow, sets: '30' }],
        })

        expect(result.validWorkout).toBeNull()
        expect(result.exerciseErrors[0]).toEqual({})
        expect(result.exerciseErrors[1]?.sets).toBeDefined()
    })

    it(`rejects a workout name over ${MAX_NAME_LENGTH} characters`, () => {
        const result = validateWorkoutImport({ workoutName: 'x'.repeat(MAX_NAME_LENGTH + 1), exercises: [validRow] })

        expect(result.validWorkout).toBeNull()
        expect(result.workoutNameError).toContain(String(MAX_NAME_LENGTH))
    })
})
