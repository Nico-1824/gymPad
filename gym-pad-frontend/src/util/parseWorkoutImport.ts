import type { ImportedExerciseDraft, WorkoutImportDraft } from '@/util/validateWorkoutImport'

const NUMBERS_PER_EXERCISE_LINE = 3
const NUMBER_LIKE_TOKEN = /^\d+([.,]\d+)?(kg|lbs?)?$/i
const WEIGHT_UNIT_WRITTEN_APART = /(\d)\s+(kg|lbs?)$/i

function parseExerciseLine(line: string): ImportedExerciseDraft {
    const tokens = line.replace(WEIGHT_UNIT_WRITTEN_APART, '$1$2').split(/\s+/)
    const trailingNumbers = tokens.slice(-NUMBERS_PER_EXERCISE_LINE)
    const lineEndsInThreeNumbers =
        trailingNumbers.length === NUMBERS_PER_EXERCISE_LINE &&
        trailingNumbers.every((token) => NUMBER_LIKE_TOKEN.test(token))

    if (!lineEndsInThreeNumbers) return { name: line, reps: '', sets: '', weight: '' }

    const [reps, sets, weight] = trailingNumbers as [string, string, string]
    const name = tokens.slice(0, -NUMBERS_PER_EXERCISE_LINE).join(' ')
    return { name, reps, sets, weight }
}

export function parseWorkoutImport(text: string): WorkoutImportDraft {
    const lines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0)

    const [workoutName = '', ...exerciseLines] = lines
    return { workoutName, exercises: exerciseLines.map(parseExerciseLine) }
}
