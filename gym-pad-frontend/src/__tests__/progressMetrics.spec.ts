import { describe, it, expect } from 'vitest'
import type { ExerciseWeightLog } from '@/types/workout'
import { computeProgressSummary } from '@/util/progressMetrics'

const NOW = new Date('2026-12-18T12:00:00Z')

let nextLogId = 1

function makeLog(overrides: Partial<ExerciseWeightLog> & Pick<ExerciseWeightLog, 'weight' | 'completed_at'>): ExerciseWeightLog {
    return {
        log_id: nextLogId++,
        workout_id: 1,
        exercise_id: 10,
        exercise_name: 'Bench Press',
        muscle_group: 'Chest',
        ...overrides,
    }
}

describe('computeProgressSummary', () => {
    it('returns insufficient_data when no exercise has at least two logs', () => {
        expect(computeProgressSummary([], NOW)).toEqual({
            status: 'insufficient_data',
            highestWeightIncrease: null,
            improvingMuscleGroups: [],
        })

        const singleLogs = [
            makeLog({ exercise_id: 1, exercise_name: 'Bench Press', weight: 135, completed_at: '2026-12-15T10:00:00Z' }),
            makeLog({ exercise_id: 2, exercise_name: 'Squat', muscle_group: 'Quads', weight: 225, completed_at: '2026-12-16T10:00:00Z' }),
        ]
        expect(computeProgressSummary(singleLogs, NOW).status).toBe('insufficient_data')
    })

    it('returns no_gains when exercises have two or more logs with unchanged or decreased weights', () => {
        const logs = [
            makeLog({ exercise_id: 1, exercise_name: 'Bench Press', weight: 155, completed_at: '2026-12-01T10:00:00Z' }),
            makeLog({ exercise_id: 1, exercise_name: 'Bench Press', weight: 155, completed_at: '2026-12-10T10:00:00Z' }),
            makeLog({ exercise_id: 2, exercise_name: 'Squat', muscle_group: 'Quads', weight: 225, completed_at: '2026-12-01T10:00:00Z' }),
            makeLog({ exercise_id: 2, exercise_name: 'Squat', muscle_group: 'Quads', weight: 205, completed_at: '2026-12-12T10:00:00Z' }),
        ]

        expect(computeProgressSummary(logs, NOW)).toEqual({
            status: 'no_gains',
            highestWeightIncrease: null,
            improvingMuscleGroups: [],
        })
    })

    it('computes cumulative 30-day weight increases from earliest in-window log to latest log', () => {
        const logs = [
            makeLog({ exercise_id: 1, exercise_name: 'Bench Press', weight: 125, completed_at: '2026-10-01T10:00:00Z' }),
            makeLog({ exercise_id: 1, exercise_name: 'Bench Press', weight: 135, completed_at: '2026-11-25T10:00:00Z' }),
            makeLog({ exercise_id: 1, exercise_name: 'Bench Press', weight: 145, completed_at: '2026-12-05T10:00:00Z' }),
            makeLog({ exercise_id: 1, exercise_name: 'Bench Press', weight: 155, completed_at: '2026-12-15T10:00:00Z' }),
        ]

        const summary = computeProgressSummary(logs, NOW)
        expect(summary.status).toBe('ready')
        expect(summary.highestWeightIncrease).toEqual({
            exerciseName: 'Bench Press',
            muscleGroup: 'Chest',
            deltaLbs: 20,
            latestWeight: 155,
            baselineWeight: 135,
            completedAt: '2026-12-15T10:00:00Z',
        })
    })

    it('falls back to the most recent pre-window log when only one log falls inside the 30-day window', () => {
        const logs = [
            makeLog({ exercise_id: 1, exercise_name: 'Deadlift', muscle_group: 'Lower Back', weight: 275, completed_at: '2026-10-10T10:00:00Z' }),
            makeLog({ exercise_id: 1, exercise_name: 'Deadlift', muscle_group: 'Lower Back', weight: 295, completed_at: '2026-11-01T10:00:00Z' }),
            makeLog({ exercise_id: 1, exercise_name: 'Deadlift', muscle_group: 'Lower Back', weight: 315, completed_at: '2026-12-16T10:00:00Z' }),
        ]

        const summary = computeProgressSummary(logs, NOW)
        expect(summary.highestWeightIncrease?.deltaLbs).toBe(20)
        expect(summary.highestWeightIncrease?.baselineWeight).toBe(295)
    })

    it('ignores exercises whose latest log is older than 30 days', () => {
        const logs = [
            makeLog({ exercise_id: 1, exercise_name: 'Old PR', weight: 100, completed_at: '2026-10-01T10:00:00Z' }),
            makeLog({ exercise_id: 1, exercise_name: 'Old PR', weight: 150, completed_at: '2026-11-10T10:00:00Z' }),
        ]

        expect(computeProgressSummary(logs, NOW).status).toBe('no_gains')
    })

    it('breaks highest weight increase ties by most recent completed_at', () => {
        const logs = [
            makeLog({ exercise_id: 1, exercise_name: 'Bench Press', muscle_group: 'Chest', weight: 135, completed_at: '2026-12-01T10:00:00Z' }),
            makeLog({ exercise_id: 1, exercise_name: 'Bench Press', muscle_group: 'Chest', weight: 150, completed_at: '2026-12-10T10:00:00Z' }),
            makeLog({ exercise_id: 2, exercise_name: 'Back Squat', muscle_group: 'Quads', weight: 200, completed_at: '2026-12-02T10:00:00Z' }),
            makeLog({ exercise_id: 2, exercise_name: 'Back Squat', muscle_group: 'Quads', weight: 215, completed_at: '2026-12-17T10:00:00Z' }),
        ]

        const summary = computeProgressSummary(logs, NOW)
        expect(summary.highestWeightIncrease?.exerciseName).toBe('Back Squat')
        expect(summary.highestWeightIncrease?.deltaLbs).toBe(15)
    })

    it('ranks improving muscle groups by improving exercise count, tie-breaking by total lbs gained, capped at top 3', () => {
        const logs = [
            makeLog({ exercise_id: 1, exercise_name: 'Bench Press', muscle_group: 'Chest', weight: 135, completed_at: '2026-12-01T10:00:00Z' }),
            makeLog({ exercise_id: 1, exercise_name: 'Bench Press', muscle_group: 'Chest', weight: 140, completed_at: '2026-12-14T10:00:00Z' }),
            makeLog({ exercise_id: 2, exercise_name: 'Incline Press', muscle_group: 'Chest', weight: 95, completed_at: '2026-12-01T10:00:00Z' }),
            makeLog({ exercise_id: 2, exercise_name: 'Incline Press', muscle_group: 'Chest', weight: 100, completed_at: '2026-12-14T10:00:00Z' }),

            makeLog({ exercise_id: 3, exercise_name: 'Squat', muscle_group: 'Quads', weight: 200, completed_at: '2026-12-01T10:00:00Z' }),
            makeLog({ exercise_id: 3, exercise_name: 'Squat', muscle_group: 'Quads', weight: 225, completed_at: '2026-12-14T10:00:00Z' }),

            makeLog({ exercise_id: 4, exercise_name: 'Barbell Row', muscle_group: 'Upper Back', weight: 135, completed_at: '2026-12-01T10:00:00Z' }),
            makeLog({ exercise_id: 4, exercise_name: 'Barbell Row', muscle_group: 'Upper Back', weight: 150, completed_at: '2026-12-14T10:00:00Z' }),

            makeLog({ exercise_id: 5, exercise_name: 'Bicep Curl', muscle_group: 'Biceps', weight: 30, completed_at: '2026-12-01T10:00:00Z' }),
            makeLog({ exercise_id: 5, exercise_name: 'Bicep Curl', muscle_group: 'Biceps', weight: 35, completed_at: '2026-12-14T10:00:00Z' }),
        ]

        const summary = computeProgressSummary(logs, NOW)
        expect(summary.improvingMuscleGroups).toEqual([
            { muscleGroup: 'Chest', improvingExerciseCount: 2, totalDeltaLbs: 10 },
            { muscleGroup: 'Quads', improvingExerciseCount: 1, totalDeltaLbs: 25 },
            { muscleGroup: 'Upper Back', improvingExerciseCount: 1, totalDeltaLbs: 15 },
        ])
    })

    it('groups deleted exercises by normalized name and excludes null muscle groups from chips', () => {
        const logs = [
            makeLog({ exercise_id: null, exercise_name: '  Custom Sled Push ', muscle_group: null, weight: 90, completed_at: '2026-12-01T10:00:00Z' }),
            makeLog({ exercise_id: null, exercise_name: 'custom sled push', muscle_group: null, weight: 110, completed_at: '2026-12-15T10:00:00Z' }),
        ]

        const summary = computeProgressSummary(logs, NOW)
        expect(summary.status).toBe('ready')
        expect(summary.highestWeightIncrease?.deltaLbs).toBe(20)
        expect(summary.improvingMuscleGroups).toEqual([])
    })
})
