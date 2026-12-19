import { describe, it, expect } from 'vitest'
import {
    EMBEDDING_DIMENSIONS,
    MAX_CLASSIFY_BATCH_SIZE,
    MAX_EXERCISE_NAME_LENGTH,
    MUSCLE_GROUPS,
    SIMILARITY_THRESHOLD,
    formatEmbeddingVector,
    hasValidSecret,
    isMuscleGroup,
    normalizeExerciseNameForEmbedding,
    parseClassifyItems,
    resolveMuscleGroupFromMatch,
} from '../../supabase/functions/classify-exercise/classify'

describe('classify-exercise helpers', () => {
    it('recognizes all 14 canonical muscle groups and rejects deprecated or invalid labels', () => {
        expect(MUSCLE_GROUPS).toEqual([
            'Chest',
            'Lats',
            'Upper Back',
            'Lower Back',
            'Delts',
            'Rear Delts',
            'Biceps',
            'Triceps',
            'Forearms',
            'Quads',
            'Hamstrings',
            'Glutes',
            'Calves',
            'Core',
        ])
        for (const group of MUSCLE_GROUPS) {
            expect(isMuscleGroup(group)).toBe(true)
        }
        expect(isMuscleGroup('Arms')).toBe(false)
        expect(isMuscleGroup('Legs')).toBe(false)
        expect(isMuscleGroup('Back')).toBe(false)
        expect(isMuscleGroup('Shoulders')).toBe(false)
        expect(isMuscleGroup('Upper')).toBe(false)
        expect(isMuscleGroup('chest')).toBe(false)
        expect(isMuscleGroup('')).toBe(false)
        expect(isMuscleGroup(null)).toBe(false)
    })

    it('resolves the matched muscle group at or above the similarity threshold and falls back to null below', () => {
        expect(
            resolveMuscleGroupFromMatch({
                canonical_name: 'Bench Press',
                muscle_group: 'Chest',
                similarity: SIMILARITY_THRESHOLD,
            }),
        ).toBe('Chest')

        expect(
            resolveMuscleGroupFromMatch({
                canonical_name: 'Bench Press',
                muscle_group: 'Chest',
                similarity: SIMILARITY_THRESHOLD - 0.001,
            }),
        ).toBeNull()

        expect(
            resolveMuscleGroupFromMatch({
                canonical_name: 'Bench Press',
                muscle_group: 'InvalidGroup',
                similarity: 0.99,
            }),
        ).toBeNull()

        expect(resolveMuscleGroupFromMatch(null)).toBeNull()
        expect(resolveMuscleGroupFromMatch({ muscle_group: 'Quads', similarity: Number.NaN })).toBeNull()
    })

    it('parses single and batched payloads, normalizes whitespace, and deduplicates by exercise_id', () => {
        expect(parseClassifyItems({ exercise_id: 12, name: '  Incline   Bench  Press ' })).toEqual([
            { exercise_id: 12, name: 'Incline Bench Press' },
        ])

        expect(
            parseClassifyItems({
                exercises: [
                    { exercise_id: 1, name: 'Squat' },
                    { exercise_id: 2, name: 'Hip Thrust' },
                    { exercise_id: 1, name: 'Front Squat' },
                ],
            }),
        ).toEqual([
            { exercise_id: 1, name: 'Front Squat' },
            { exercise_id: 2, name: 'Hip Thrust' },
        ])
    })

    it('rejects malformed, empty, oversized, or out-of-range payloads', () => {
        expect(parseClassifyItems(null)).toBeNull()
        expect(parseClassifyItems({ exercises: [] })).toBeNull()
        expect(parseClassifyItems({ exercise_id: 0, name: 'Bench' })).toBeNull()
        expect(parseClassifyItems({ exercise_id: -3, name: 'Bench' })).toBeNull()
        expect(parseClassifyItems({ exercise_id: 1.5, name: 'Bench' })).toBeNull()
        expect(parseClassifyItems({ exercise_id: 1, name: '   ' })).toBeNull()
        expect(
            parseClassifyItems({
                exercise_id: 1,
                name: 'x'.repeat(MAX_EXERCISE_NAME_LENGTH + 1),
            }),
        ).toBeNull()

        const tooMany = Array.from({ length: MAX_CLASSIFY_BATCH_SIZE + 1 }, (_, index) => ({
            exercise_id: index + 1,
            name: `Exercise ${index + 1}`,
        }))
        expect(parseClassifyItems({ exercises: tooMany })).toBeNull()
    })

    it('normalizes exercise names and validates embedding dimensions', () => {
        expect(normalizeExerciseNameForEmbedding('  Cable \t Lateral\nRaise  ')).toBe('Cable Lateral Raise')
        const validVector = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0.5)
        expect(formatEmbeddingVector(validVector)).toMatch(/^\[0\.5,.*,0\.5\]$/)
        expect(() => formatEmbeddingVector([0.1, 0.2])).toThrow('384-dimensional embedding')
    })

    it('verifies admin secrets in constant time and fails closed', async () => {
        await expect(hasValidSecret('secret-123', 'secret-123')).resolves.toBe(true)
        await expect(hasValidSecret('secret-124', 'secret-123')).resolves.toBe(false)
        await expect(hasValidSecret(null, 'secret-123')).resolves.toBe(false)
        await expect(hasValidSecret('secret-123', undefined)).resolves.toBe(false)
        await expect(hasValidSecret('', '')).resolves.toBe(false)
    })
})
