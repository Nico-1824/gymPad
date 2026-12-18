import { describe, it, expect } from 'vitest'
import {
    MAX_EXERCISES_PER_WORKOUT,
    MAX_TOTAL_EXERCISES_PER_IMPORT,
    MAX_WORKOUTS_PER_IMPORT,
    importWorkoutsToolInputSchema,
    normalizeImportBatch,
    parseImportTimestamp,
    planImportDiff,
    type ExistingWorkoutRecord,
} from '../../api/_lib/importWorkouts'

describe('parseImportTimestamp', () => {
    it('parses YYYY-MM-DD as UTC midnight and preserves valid ISO timestamps', () => {
        expect(parseImportTimestamp('2026-12-16')).toEqual({
            ok: true,
            value: '2026-12-16T00:00:00.000Z',
        })
        expect(parseImportTimestamp('2026-12-16T18:30:00+02:00')).toEqual({
            ok: true,
            value: '2026-12-16T16:30:00.000Z',
        })
        expect(parseImportTimestamp(null)).toEqual({ ok: true, value: null })
        expect(parseImportTimestamp(undefined)).toEqual({ ok: true, value: null })
    })

    it.each(['2026-02-31', '2026-13-01', '2026-12-16T18:30:00', 'yesterday'])(
        'rejects invalid date %s',
        (badDate) => {
            expect(parseImportTimestamp(badDate).ok).toBe(false)
        },
    )
})

describe('importWorkoutsToolInputSchema', () => {
    it('defaults dry_run to true and strips unsupported fields like notes', () => {
        const parsed = importWorkoutsToolInputSchema.parse({
            workouts: [
                {
                    workout_name: '  Push Day  ',
                    notes: 'felt strong today',
                    exercises: [
                        {
                            name: '  Bench Press ',
                            sets: 4,
                            reps: 8,
                            weight: 185,
                            notes: 'pause at bottom',
                        },
                    ],
                },
            ],
        })

        expect(parsed.dry_run).toBe(true)
        expect(parsed.workouts[0]?.workout_name).toBe('Push Day')
        expect('notes' in (parsed.workouts[0] ?? {})).toBe(false)
        expect('notes' in (parsed.workouts[0]?.exercises[0] ?? {})).toBe(false)
    })
})

describe('normalizeImportBatch', () => {
    it('converts kg to rounded lbs, rounds fractional lbs, and keeps null bodyweight', () => {
        const result = normalizeImportBatch([
            {
                workout_name: 'Upper',
                last_completed_at: '2026-12-15',
                exercises: [
                    { name: 'Bench Press', sets: 3, reps: 8, weight: 80, unit: 'kg' },
                    { name: 'Dumbbell Curl', sets: 3, reps: 12, weight: 32.5, unit: 'lbs' },
                    { name: 'Pull Ups', sets: 3, reps: 10, weight: null },
                ],
            },
        ])

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.workouts).toEqual([
            {
                workout_name: 'Upper',
                last_completed_at: '2026-12-15T00:00:00.000Z',
                exercises: [
                    { name: 'Bench Press', sets: 3, reps: 8, weight: 176 },
                    { name: 'Dumbbell Curl', sets: 3, reps: 12, weight: 33 },
                    { name: 'Pull Ups', sets: 3, reps: 10, weight: null },
                ],
            },
        ])
        expect(result.warnings).toHaveLength(2)
    })

    it('rejects weights that exceed MAX_WEIGHT after kg conversion and out-of-range limits', () => {
        const result = normalizeImportBatch([
            {
                workout_name: 'Heavy',
                exercises: [
                    { name: 'Leg Press', sets: 3, reps: 10, weight: 5000, unit: 'kg' },
                    { name: 'Squat', sets: 21, reps: 5, weight: 225 },
                    { name: 'Lunge', sets: 3, reps: 1000, weight: 40 },
                ],
            },
        ])

        expect(result.ok).toBe(false)
        if (result.ok) return
        expect(result.errors).toHaveLength(3)
    })

    it('collapses duplicate workouts and exercises within the same payload deterministically', () => {
        const result = normalizeImportBatch([
            {
                workout_name: 'Push Day',
                last_completed_at: '2026-12-10',
                exercises: [
                    { name: 'Bench Press', sets: 3, reps: 8, weight: 185 },
                    { name: 'Incline DB', sets: 3, reps: 10, weight: 65 },
                ],
            },
            {
                workout_name: 'push day',
                last_completed_at: '2026-12-15',
                exercises: [
                    { name: 'bench press', sets: 4, reps: 6, weight: 195 },
                    { name: 'Cable Fly', sets: 3, reps: 15, weight: 30 },
                ],
            },
        ])

        expect(result.ok).toBe(true)
        if (!result.ok) return
        expect(result.workouts).toHaveLength(1)
        expect(result.workouts[0]).toEqual({
            workout_name: 'Push Day',
            last_completed_at: '2026-12-15T00:00:00.000Z',
            exercises: [
                { name: 'Bench Press', sets: 4, reps: 6, weight: 195 },
                { name: 'Incline DB', sets: 3, reps: 10, weight: 65 },
                { name: 'Cable Fly', sets: 3, reps: 15, weight: 30 },
            ],
        })
        expect(result.warnings.length).toBeGreaterThanOrEqual(2)
    })

    it('enforces batch size caps on workouts, per-workout exercises, and total exercises', () => {
        const tooManyWorkouts = Array.from({ length: MAX_WORKOUTS_PER_IMPORT + 1 }, (_, idx) => ({
            workout_name: `Day ${idx + 1}`,
            exercises: [],
        }))
        expect(normalizeImportBatch(tooManyWorkouts).ok).toBe(false)

        const tooManyInOneWorkout = [
            {
                workout_name: 'Marathon',
                exercises: Array.from({ length: MAX_EXERCISES_PER_WORKOUT + 1 }, (_, idx) => ({
                    name: `Move ${idx + 1}`,
                    sets: 3,
                    reps: 10,
                })),
            },
        ]
        expect(normalizeImportBatch(tooManyInOneWorkout).ok).toBe(false)

        const sixWorkoutsOf45 = Array.from({ length: 6 }, (_, workoutIdx) => ({
            workout_name: `Split ${workoutIdx + 1}`,
            exercises: Array.from({ length: 45 }, (_, exIdx) => ({
                name: `Ex ${exIdx + 1}`,
                sets: 3,
                reps: 10,
            })),
        }))
        expect(6 * 45).toBeGreaterThan(MAX_TOTAL_EXERCISES_PER_IMPORT)
        expect(normalizeImportBatch(sixWorkoutsOf45).ok).toBe(false)
    })
})

describe('planImportDiff', () => {
    const existing: ExistingWorkoutRecord[] = [
        {
            workout_id: 10,
            workout_name: 'Push Day',
            last_completed_at: '2026-12-12T00:00:00.000Z',
            exercises: [
                { exercise_id: 1, name: 'Bench Press', sets: 3, reps: 8, weight: 185 },
                { exercise_id: 2, name: 'Tricep Pushdown', sets: 3, reps: 12, weight: 60 },
                { exercise_id: 3, name: 'Lateral Raise', sets: 3, reps: 15, weight: 20 },
            ],
        },
    ]

    it('merges matching workouts, updates matching exercises within them, and creates distinct workouts independently', () => {
        const plan = planImportDiff(
            [
                {
                    workout_name: 'push day',
                    last_completed_at: '2026-12-10T00:00:00.000Z',
                    exercises: [
                        { name: 'bench press', sets: 4, reps: 6, weight: 195 },
                        { name: 'Tricep Pushdown', sets: 3, reps: 12, weight: 60 },
                        { name: 'Overhead Press', sets: 3, reps: 8, weight: 115 },
                    ],
                },
                {
                    workout_name: 'Full Body',
                    last_completed_at: '2026-12-15T00:00:00.000Z',
                    exercises: [{ name: 'Bench Press', sets: 3, reps: 5, weight: 205 }],
                },
            ],
            existing,
        )

        expect(plan.summary).toEqual({
            workouts_to_create: 1,
            workouts_to_merge: 1,
            exercises_to_create: 2,
            exercises_to_update: 1,
            exercises_unchanged: 1,
        })

        const mergedWorkout = plan.workouts[0]
        expect(mergedWorkout?.action).toBe('merge')
        expect(mergedWorkout?.existing_workout_id).toBe(10)
        expect(mergedWorkout?.untouched_existing_exercises).toBe(1)
        expect(mergedWorkout?.last_completed_at_change).toEqual({
            before: '2026-12-12T00:00:00.000Z',
            after: '2026-12-12T00:00:00.000Z',
            will_update: false,
        })
        expect(mergedWorkout?.exercises).toEqual([
            {
                action: 'update',
                name: 'bench press',
                existing_name: 'Bench Press',
                before: { sets: 3, reps: 8, weight: 185 },
                after: { sets: 4, reps: 6, weight: 195 },
            },
            {
                action: 'unchanged',
                name: 'Tricep Pushdown',
                existing_name: 'Tricep Pushdown',
                current: { sets: 3, reps: 12, weight: 60 },
            },
            {
                action: 'create',
                name: 'Overhead Press',
                after: { sets: 3, reps: 8, weight: 115 },
            },
        ])

        const createdWorkout = plan.workouts[1]
        expect(createdWorkout?.action).toBe('create')
        expect(createdWorkout?.existing_workout_id).toBeNull()
        expect(createdWorkout?.exercises).toEqual([
            {
                action: 'create',
                name: 'Bench Press',
                after: { sets: 3, reps: 5, weight: 205 },
            },
        ])
    })

    it('advances last_completed_at when the imported date is newer', () => {
        const plan = planImportDiff(
            [
                {
                    workout_name: 'Push Day',
                    last_completed_at: '2026-12-16T00:00:00.000Z',
                    exercises: [],
                },
            ],
            existing,
        )

        expect(plan.workouts[0]?.last_completed_at_change).toEqual({
            before: '2026-12-12T00:00:00.000Z',
            after: '2026-12-16T00:00:00.000Z',
            will_update: true,
        })
    })
})
