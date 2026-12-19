import { describe, it, expect, beforeEach } from 'vitest'
import { ref } from 'vue'
import {
    buildPlanAdditionDraft,
    filterExerciseSuggestions,
    isMuscleGroup,
    parseSavedSwaps,
} from '@/util/exerciseSwaps'
import { useExerciseSwaps } from '@/composables/useExerciseSwaps'
import { MAX_NAME_LENGTH } from '@/util/exerciseLimits'
import type { ExerciseSuggestion } from '@/types/workout'

describe('exerciseSwaps helpers', () => {
    it('validates the 14 canonical muscle groups', () => {
        expect(isMuscleGroup('Biceps')).toBe(true)
        expect(isMuscleGroup('Rear Delts')).toBe(true)
        expect(isMuscleGroup('Arms')).toBe(false)
        expect(isMuscleGroup(null)).toBe(false)
    })

    it('parses valid saved swaps and drops malformed entries', () => {
        expect(
            parseSavedSwaps({
                1: '  Pull   Up ',
                2: '',
                3: 'x'.repeat(MAX_NAME_LENGTH + 1),
                0: 'Ignored Zero',
                '-5': 'Ignored Negative',
                abc: 'Ignored String Key',
                4: 123,
            }),
        ).toEqual({ 1: 'Pull Up' })

        expect(parseSavedSwaps(null)).toEqual({})
        expect(parseSavedSwaps(['Pull Up'])).toEqual({})
    })

    it('filters out excluded workout exercises and deduplicates suggestions case-insensitively', () => {
        const catalog: ExerciseSuggestion[] = [
            { id: 1, canonical_name: 'Barbell Bench Press', muscle_group: 'Chest' },
            { id: 2, canonical_name: 'Dumbbell Bench Press', muscle_group: 'Chest' },
            { id: 3, canonical_name: 'Cable Fly', muscle_group: 'Chest' },
            { id: 4, canonical_name: 'cable   fly', muscle_group: 'Chest' },
            { id: 5, canonical_name: 'Push Up', muscle_group: 'Chest' },
        ]

        expect(
            filterExerciseSuggestions(catalog, ['  barbell  bench press ', 'Push Up']).map(
                (item) => item.canonical_name,
            ),
        ).toEqual(['Dumbbell Bench Press', 'Cable Fly'])
    })

    it('builds a plan addition draft preserving sets and reps with blank weight', () => {
        expect(buildPlanAdditionDraft('  Pull Up ', { sets: 4, reps: 10 })).toEqual({
            name: 'Pull Up',
            sets: 4,
            reps: 10,
            weight: null,
        })
    })
})

describe('useExerciseSwaps', () => {
    beforeEach(() => {
        localStorage.clear()
    })

    it('persists swaps under a gympad daily key, prunes old days, and clears on revert or reset', () => {
        localStorage.setItem('gympad:swaps:7:2020-01-01', JSON.stringify({ 1: 'Old Swap' }))
        localStorage.setItem('gympad:swaps:8:2020-01-01', JSON.stringify({ 1: 'Other Workout' }))

        const workoutId = ref<number | null>(7)
        const swaps = useExerciseSwaps(workoutId)

        expect(localStorage.getItem('gympad:swaps:7:2020-01-01')).toBeNull()
        expect(localStorage.getItem('gympad:swaps:8:2020-01-01')).not.toBeNull()
        expect(swaps.swappedName(1)).toBeNull()

        swaps.setSwap(1, 'Dumbbell Bench Press')
        expect(swaps.swappedName(1)).toBe('Dumbbell Bench Press')

        const reloaded = useExerciseSwaps(ref<number | null>(7))
        expect(reloaded.swappedName(1)).toBe('Dumbbell Bench Press')

        reloaded.clearSwap(1)
        expect(reloaded.swappedName(1)).toBeNull()

        reloaded.setSwap(2, 'Cable Fly')
        reloaded.reset()
        expect(reloaded.swappedName(2)).toBeNull()
    })
})
