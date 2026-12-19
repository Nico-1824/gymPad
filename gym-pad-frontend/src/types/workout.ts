export const MUSCLE_GROUPS = [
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
] as const

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number]

export type ExerciseSuggestion = {
    id: number
    canonical_name: string
    muscle_group: MuscleGroup
}

export type Exercise = {
    exercise_id: number
    name: string
    sets: number
    reps: number
    weight: number | null
    muscle_group?: MuscleGroup | null
}

export type ExerciseInput = Omit<Exercise, 'exercise_id' | 'muscle_group'>

export type Workout = {
    workout_id: number
    workout_name: string
    last_completed_at: string | null
    exercises: Exercise[]
}

export type ExerciseWeightLog = {
    log_id: number
    workout_id: number
    exercise_id: number | null
    exercise_name: string
    muscle_group: MuscleGroup | null
    weight: number
    completed_at: string
}

export type HighestWeightIncrease = {
    exerciseName: string
    muscleGroup: MuscleGroup | null
    deltaLbs: number
    latestWeight: number
    baselineWeight: number
    completedAt: string
}

export type ImprovingMuscleGroup = {
    muscleGroup: MuscleGroup
    improvingExerciseCount: number
    totalDeltaLbs: number
}

export type ProgressSummaryStatus = 'ready' | 'insufficient_data' | 'no_gains'

export type ProgressSummary = {
    status: ProgressSummaryStatus
    highestWeightIncrease: HighestWeightIncrease | null
    improvingMuscleGroups: ImprovingMuscleGroup[]
}
