import type {
    ExerciseWeightLog,
    HighestWeightIncrease,
    ImprovingMuscleGroup,
    MuscleGroup,
    ProgressSummary,
} from '@/types/workout'

export const PROGRESS_LOOKBACK_DAYS = 30
export const TOP_IMPROVING_MUSCLE_GROUPS_LIMIT = 3
export const MIN_LOGS_FOR_PROGRESS = 2

const MS_PER_DAY = 86_400_000

type ParsedLog = ExerciseWeightLog & { timestampMs: number }

type ExerciseImprovement = {
    exerciseName: string
    muscleGroup: MuscleGroup | null
    deltaLbs: number
    latestWeight: number
    baselineWeight: number
    completedAt: string
    completedAtMs: number
}

function exerciseGroupKey(log: ExerciseWeightLog): string {
    if (log.exercise_id !== null) return `id:${log.exercise_id}`
    return `name:${log.exercise_name.trim().toLowerCase()}`
}

function compareLogsChronologically(a: ParsedLog, b: ParsedLog): number {
    if (a.timestampMs !== b.timestampMs) return a.timestampMs - b.timestampMs
    return a.log_id - b.log_id
}

function compareHighestIncreases(a: ExerciseImprovement, b: ExerciseImprovement): number {
    if (a.deltaLbs !== b.deltaLbs) return b.deltaLbs - a.deltaLbs
    if (a.completedAtMs !== b.completedAtMs) return b.completedAtMs - a.completedAtMs
    return a.exerciseName.localeCompare(b.exerciseName)
}

function compareMuscleGroups(a: ImprovingMuscleGroup, b: ImprovingMuscleGroup): number {
    if (a.improvingExerciseCount !== b.improvingExerciseCount) {
        return b.improvingExerciseCount - a.improvingExerciseCount
    }
    if (a.totalDeltaLbs !== b.totalDeltaLbs) {
        return b.totalDeltaLbs - a.totalDeltaLbs
    }
    return a.muscleGroup.localeCompare(b.muscleGroup)
}

function computeExerciseImprovement(
    sortedLogs: ParsedLog[],
    windowStartMs: number,
): ExerciseImprovement | null {
    if (sortedLogs.length < MIN_LOGS_FOR_PROGRESS) return null

    const latest = sortedLogs[sortedLogs.length - 1]
    if (!latest || latest.timestampMs < windowStartMs) return null

    const firstInWindowIndex = sortedLogs.findIndex((entry) => entry.timestampMs >= windowStartMs)
    const baseline =
        firstInWindowIndex >= 0 && firstInWindowIndex < sortedLogs.length - 1
            ? sortedLogs[firstInWindowIndex]
            : sortedLogs[sortedLogs.length - 2]
    if (!baseline) return null

    const deltaLbs = latest.weight - baseline.weight
    if (deltaLbs <= 0) return null

    return {
        exerciseName: latest.exercise_name,
        muscleGroup: latest.muscle_group,
        deltaLbs,
        latestWeight: latest.weight,
        baselineWeight: baseline.weight,
        completedAt: latest.completed_at,
        completedAtMs: latest.timestampMs,
    }
}

export function computeProgressSummary(
    logs: ExerciseWeightLog[],
    now = new Date(),
): ProgressSummary {
    const windowStartMs = now.getTime() - PROGRESS_LOOKBACK_DAYS * MS_PER_DAY
    const grouped = new Map<string, ParsedLog[]>()

    for (const log of logs) {
        if (typeof log.weight !== 'number' || !Number.isFinite(log.weight)) continue
        const timestampMs = Date.parse(log.completed_at)
        if (Number.isNaN(timestampMs)) continue

        const key = exerciseGroupKey(log)
        const bucket = grouped.get(key)
        const parsed: ParsedLog = { ...log, timestampMs }
        if (bucket) bucket.push(parsed)
        else grouped.set(key, [parsed])
    }

    let hasAnyExerciseWithEnoughLogs = false
    const improvements: ExerciseImprovement[] = []

    for (const bucket of grouped.values()) {
        if (bucket.length >= MIN_LOGS_FOR_PROGRESS) {
            hasAnyExerciseWithEnoughLogs = true
        }
        bucket.sort(compareLogsChronologically)
        const improvement = computeExerciseImprovement(bucket, windowStartMs)
        if (improvement) improvements.push(improvement)
    }

    if (improvements.length === 0) {
        return {
            status: hasAnyExerciseWithEnoughLogs ? 'no_gains' : 'insufficient_data',
            highestWeightIncrease: null,
            improvingMuscleGroups: [],
        }
    }

    improvements.sort(compareHighestIncreases)
    const topImprovement = improvements[0]!
    const highestWeightIncrease: HighestWeightIncrease = {
        exerciseName: topImprovement.exerciseName,
        muscleGroup: topImprovement.muscleGroup,
        deltaLbs: topImprovement.deltaLbs,
        latestWeight: topImprovement.latestWeight,
        baselineWeight: topImprovement.baselineWeight,
        completedAt: topImprovement.completedAt,
    }

    const byGroup = new Map<MuscleGroup, ImprovingMuscleGroup>()
    for (const item of improvements) {
        if (!item.muscleGroup) continue
        const existing = byGroup.get(item.muscleGroup)
        if (existing) {
            existing.improvingExerciseCount += 1
            existing.totalDeltaLbs += item.deltaLbs
        } else {
            byGroup.set(item.muscleGroup, {
                muscleGroup: item.muscleGroup,
                improvingExerciseCount: 1,
                totalDeltaLbs: item.deltaLbs,
            })
        }
    }

    const improvingMuscleGroups = [...byGroup.values()]
        .sort(compareMuscleGroups)
        .slice(0, TOP_IMPROVING_MUSCLE_GROUPS_LIMIT)

    return {
        status: 'ready',
        highestWeightIncrease,
        improvingMuscleGroups,
    }
}
