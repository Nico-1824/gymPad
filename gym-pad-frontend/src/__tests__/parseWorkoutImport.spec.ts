import { describe, it, expect } from 'vitest'
import { parseWorkoutImport } from '@/util/parseWorkoutImport'
import { validateWorkoutImport, ORDER_HINT } from '@/util/validateWorkoutImport'
import { MAX_IMPORTED_EXERCISES } from '@/util/exerciseLimits'

function importText(text: string) {
    return validateWorkoutImport(parseWorkoutImport(text))
}

describe('parseWorkoutImport', () => {
    it('turns the first line into the workout and each other line into an exercise', () => {
        const result = importText('Chest Day \n Chest Press 10 3 100 \n Pull Down 10 3 85')

        expect(result.validWorkout).toEqual({
            workoutName: 'Chest Day',
            exercises: [
                { name: 'Chest Press', reps: 10, sets: 3, weight: 100 },
                { name: 'Pull Down', reps: 10, sets: 3, weight: 85 },
            ],
        })
    })

    it('ignores blank lines and surrounding whitespace', () => {
        const result = importText('\n\n  Chest Day  \n\n   Chest Press   10 3 100  \n\n')

        expect(result.validWorkout).toEqual({
            workoutName: 'Chest Day',
            exercises: [{ name: 'Chest Press', reps: 10, sets: 3, weight: 100 }],
        })
    })

    it('keeps numbers that are part of the exercise name', () => {
        const result = importText('Legs\nSmith 45 Incline 10 3 60')

        expect(result.validWorkout?.exercises).toEqual([{ name: 'Smith 45 Incline', reps: 10, sets: 3, weight: 60 }])
    })

    it('accepts kg and lbs after the weight', () => {
        const result = importText('Legs\nSquat 5 5 100kg\nDeadlift 5 1 315 lbs\nLunge 10 3 20LB')

        expect(result.validWorkout?.exercises.map((e) => e.weight)).toEqual([100, 315, 20])
    })

    it('accepts a weight of zero for bodyweight exercises', () => {
        const result = importText('Back\nPull Up 8 3 0')

        expect(result.validWorkout?.exercises).toEqual([{ name: 'Pull Up', reps: 8, sets: 3, weight: 0 }])
    })

    it('rejects a line missing its name', () => {
        const result = importText('Chest Day\n10 3 100')

        expect(result.validWorkout).toBeNull()
        expect(result.exerciseErrors[0]?.name).toBe('Missing name')
    })

    it('rejects a line missing its weight', () => {
        const result = importText('Chest Day\nChest Press 10 3')

        expect(result.validWorkout).toBeNull()
        expect(result.exerciseErrors[0]).toMatchObject({
            reps: 'Missing reps',
            sets: 'Missing sets',
            weight: 'Missing weight',
        })
    })

    it('rejects a line missing its reps', () => {
        const result = importText('Chest Day\nChest Press 3 100')

        expect(result.validWorkout).toBeNull()
        expect(result.exerciseErrors[0]?.reps).toBe('Missing reps')
    })

    it('puts the whole line in the name when it has fewer than three numbers', () => {
        const draft = parseWorkoutImport('Chest Day\nChest Press 10')

        expect(draft.exercises).toEqual([{ name: 'Chest Press 10', reps: '', sets: '', weight: '' }])
    })

    it('flags out-of-range values with a hint about the order', () => {
        const result = importText('Chest Day\nChest Press 3 100 10')

        expect(result.validWorkout).toBeNull()
        expect(result.exerciseErrors[0]?.sets).toContain(ORDER_HINT)
        expect(result.exerciseErrors[0]?.reps).toBeUndefined()
    })

    it('rejects decimal values', () => {
        const result = importText('Arms\nCurl 10 3 22.5')

        expect(result.validWorkout).toBeNull()
        expect(result.exerciseErrors[0]?.weight).toBe('Weight must be a whole number')
    })

    it('rejects an empty paste', () => {
        const result = importText('   \n\n')

        expect(result.validWorkout).toBeNull()
        expect(result.workoutNameError).toBe('Missing workout name')
        expect(result.countError).toBe('Add at least one exercise')
    })

    it('rejects a paste with only a workout name', () => {
        const result = importText('Chest Day')

        expect(result.validWorkout).toBeNull()
        expect(result.countError).toBe('Add at least one exercise')
    })

    it(`rejects more than ${MAX_IMPORTED_EXERCISES} exercises`, () => {
        const lines = Array.from({ length: MAX_IMPORTED_EXERCISES + 1 }, (_, i) => `Exercise ${i} 10 3 50`)
        const result = importText(['Big Day', ...lines].join('\n'))

        expect(result.validWorkout).toBeNull()
        expect(result.countError).toContain(String(MAX_IMPORTED_EXERCISES))
    })

    it(`accepts exactly ${MAX_IMPORTED_EXERCISES} exercises`, () => {
        const lines = Array.from({ length: MAX_IMPORTED_EXERCISES }, (_, i) => `Exercise ${i} 10 3 50`)
        const result = importText(['Big Day', ...lines].join('\n'))

        expect(result.validWorkout?.exercises).toHaveLength(MAX_IMPORTED_EXERCISES)
    })
})
