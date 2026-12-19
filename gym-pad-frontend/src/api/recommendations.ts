import { supabase } from '@/util/supabase'
import type { ExerciseSuggestion, MuscleGroup } from '@/types/workout'
import { isMuscleGroup } from '@/util/exerciseSwaps'

const SUGGESTION_COLUMNS = 'id, canonical_name, muscle_group'

type ClassifyResponsePayload = {
    results?: Array<{
        exercise_id?: unknown
        muscle_group?: unknown
    }>
}

export async function listSuggestionsByMuscleGroup(
    muscleGroup: MuscleGroup,
): Promise<ExerciseSuggestion[]> {
    const { data, error } = await supabase
        .from('exercise_muscle_catalog')
        .select(SUGGESTION_COLUMNS)
        .eq('muscle_group', muscleGroup)
        .eq('is_suggestion', true)
        .order('canonical_name', { ascending: true })
    if (error) throw error
    return (data ?? []) as ExerciseSuggestion[]
}

export async function classifyExerciseNow(
    exerciseId: number,
    name: string,
): Promise<MuscleGroup | null> {
    const trimmed = name.trim()
    if (!trimmed) return null

    const { data, error } = await supabase.functions.invoke('classify-exercise', {
        body: { exercise_id: exerciseId, name: trimmed },
    })
    if (error) throw error

    const payload = data as ClassifyResponsePayload | null
    const matchedGroup = payload?.results?.[0]?.muscle_group
    return isMuscleGroup(matchedGroup) ? matchedGroup : null
}
