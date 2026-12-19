import {
    MUSCLE_GROUPS,
    type Exercise,
    type ExerciseInput,
    type ExerciseSuggestion,
    type MuscleGroup,
} from '@/types/workout'
import { MAX_NAME_LENGTH } from '@/util/exerciseLimits'

export type DailySwapMap = Record<number, string>

const MULTI_SPACE = /\s+/g
const MUSCLE_GROUP_SET = new Set<string>(MUSCLE_GROUPS)

export function isMuscleGroup(value: unknown): value is MuscleGroup {
    return typeof value === 'string' && MUSCLE_GROUP_SET.has(value)
}

export function normalizeExerciseName(name: string): string {
    return name.trim().replace(MULTI_SPACE, ' ').toLowerCase()
}

export function sanitizeSwapName(value: unknown): string | null {
    if (typeof value !== 'string') return null
    const trimmed = value.trim().replace(MULTI_SPACE, ' ')
    if (trimmed.length === 0 || trimmed.length > MAX_NAME_LENGTH) return null
    return trimmed
}

export function parseSavedSwaps(saved: unknown): DailySwapMap {
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {}
    const parsed: DailySwapMap = {}
    for (const [rawId, rawName] of Object.entries(saved)) {
        const numericId = Number(rawId)
        const cleanName = sanitizeSwapName(rawName)
        if (Number.isInteger(numericId) && numericId > 0 && cleanName !== null) {
            parsed[numericId] = cleanName
        }
    }
    return parsed
}

export function filterExerciseSuggestions(
    suggestions: ExerciseSuggestion[],
    excludedNames: string[],
): ExerciseSuggestion[] {
    const excluded = new Set(excludedNames.map(normalizeExerciseName).filter((name) => name.length > 0))
    const seen = new Set<string>()
    const filtered: ExerciseSuggestion[] = []

    for (const suggestion of suggestions) {
        const normalized = normalizeExerciseName(suggestion.canonical_name)
        if (!normalized || excluded.has(normalized) || seen.has(normalized)) continue
        seen.add(normalized)
        filtered.push(suggestion)
    }

    return filtered
}

export function buildPlanAdditionDraft(
    suggestionName: string,
    sourceExercise: Pick<Exercise, 'sets' | 'reps'>,
): ExerciseInput {
    return {
        name: suggestionName.trim(),
        sets: sourceExercise.sets,
        reps: sourceExercise.reps,
        weight: null,
    }
}
