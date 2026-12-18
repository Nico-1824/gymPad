import { supabase } from '@/util/supabase'
import type { ExerciseWeightLog } from '@/types/workout'

const WEIGHT_LOG_COLUMNS =
    'log_id, workout_id, exercise_id, exercise_name, muscle_group, weight, completed_at'
const MAX_RECENT_WEIGHT_LOGS = 1000

export async function listExerciseWeightLogs(): Promise<ExerciseWeightLog[]> {
    const { data, error } = await supabase
        .from('exercise_weight_logs')
        .select(WEIGHT_LOG_COLUMNS)
        .order('completed_at', { ascending: false })
        .order('log_id', { ascending: false })
        .limit(MAX_RECENT_WEIGHT_LOGS)
    if (error) throw error
    return data as ExerciseWeightLog[]
}
