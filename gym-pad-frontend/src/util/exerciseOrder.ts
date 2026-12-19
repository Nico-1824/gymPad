import type { Exercise } from '@/types/workout'

export type LastOrderMove = {
    exerciseId: number
    previousRecentIds: number[]
}

export type ExerciseOrderState = {
    recentIds: number[]
    lastMove: LastOrderMove | null
}

export const EMPTY_EXERCISE_ORDER: ExerciseOrderState = {
    recentIds: [],
    lastMove: null,
}

const uniqueExerciseIds = (ids: number[]) => [...new Set(ids)]

const withoutExerciseId = (ids: number[], exerciseId: number) =>
    ids.filter((id) => id !== exerciseId)

export function recordExerciseLogged(
    state: ExerciseOrderState,
    exerciseId: number,
): ExerciseOrderState {
    const previousRecentIds = [...state.recentIds]
    const recentIds = [exerciseId, ...withoutExerciseId(state.recentIds, exerciseId)]
    return {
        recentIds,
        lastMove: { exerciseId, previousRecentIds },
    }
}

export function recordExerciseUndone(
    state: ExerciseOrderState,
    exerciseId: number,
    remainingSets: number,
): ExerciseOrderState {
    const restoringLastMove = state.lastMove?.exerciseId === exerciseId
    const baseRecentIds = restoringLastMove
        ? [...(state.lastMove?.previousRecentIds ?? [])]
        : [...state.recentIds]
    const recentIds =
        remainingSets <= 0 ? withoutExerciseId(baseRecentIds, exerciseId) : uniqueExerciseIds(baseRecentIds)

    return {
        recentIds,
        lastMove: restoringLastMove ? null : state.lastMove,
    }
}

export function forgetExerciseFromOrder(
    state: ExerciseOrderState,
    exerciseId: number,
): ExerciseOrderState {
    const recentIds = withoutExerciseId(state.recentIds, exerciseId)
    const lastMove =
        state.lastMove && state.lastMove.exerciseId !== exerciseId
            ? {
                  exerciseId: state.lastMove.exerciseId,
                  previousRecentIds: withoutExerciseId(state.lastMove.previousRecentIds, exerciseId),
              }
            : null
    return { recentIds, lastMove }
}

export function orderExercises(
    exercises: Exercise[],
    recentIds: number[],
    isDone: (exercise: Exercise) => boolean,
): Exercise[] {
    const recentRank = new Map<number, number>()
    recentIds.forEach((id, index) => {
        if (!recentRank.has(id)) recentRank.set(id, index)
    })

    const recentlyLogged: Exercise[] = []
    const untouched: Exercise[] = []
    const completed: Exercise[] = []

    for (const exercise of exercises) {
        if (isDone(exercise)) completed.push(exercise)
        else if (recentRank.has(exercise.exercise_id)) recentlyLogged.push(exercise)
        else untouched.push(exercise)
    }

    recentlyLogged.sort(
        (a, b) => (recentRank.get(a.exercise_id) ?? 0) - (recentRank.get(b.exercise_id) ?? 0),
    )

    return [...recentlyLogged, ...untouched, ...completed]
}
