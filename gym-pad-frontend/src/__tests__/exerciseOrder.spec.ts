import { describe, it, expect, beforeEach } from 'vitest'
import { ref } from 'vue'
import {
    EMPTY_EXERCISE_ORDER,
    forgetExerciseFromOrder,
    orderExercises,
    recordExerciseLogged,
    recordExerciseUndone,
} from '@/util/exerciseOrder'
import { useExerciseOrder } from '@/composables/useExerciseOrder'
import type { Exercise } from '@/types/workout'

const WORKOUT_ID = 11
const todaysKey = () => `gympad:order:${WORKOUT_ID}:${new Date().toLocaleDateString('en-CA')}`

const bench: Exercise = { exercise_id: 1, name: 'Bench', sets: 3, reps: 8, weight: 135 }
const row: Exercise = { exercise_id: 2, name: 'Row', sets: 3, reps: 10, weight: 120 }
const curl: Exercise = { exercise_id: 3, name: 'Curl', sets: 3, reps: 12, weight: 30 }
const exercises = [bench, row, curl]
const namesOf = (list: Exercise[]) => list.map((exercise) => exercise.name)

describe('exerciseOrder', () => {
    it('orders incomplete exercises by most recently logged and completed exercises at the bottom', () => {
        let state = recordExerciseLogged(EMPTY_EXERCISE_ORDER, row.exercise_id)
        state = recordExerciseLogged(state, curl.exercise_id)

        const ordered = orderExercises(exercises, state.recentIds, (ex) => ex.exercise_id === bench.exercise_id)
        expect(namesOf(ordered)).toEqual(['Curl', 'Row', 'Bench'])
    })

    it('keeps a double-logged exercise at the top when one set is undone', () => {
        let state = recordExerciseLogged(EMPTY_EXERCISE_ORDER, curl.exercise_id)
        state = recordExerciseLogged(state, curl.exercise_id)
        state = recordExerciseUndone(state, curl.exercise_id, 1)

        const ordered = orderExercises(exercises, state.recentIds, () => false)
        expect(namesOf(ordered)).toEqual(['Curl', 'Bench', 'Row'])
    })

    it('restores the previous order when undoing a newly logged exercise', () => {
        let state = recordExerciseLogged(EMPTY_EXERCISE_ORDER, row.exercise_id)
        state = recordExerciseLogged(state, curl.exercise_id)
        state = recordExerciseUndone(state, curl.exercise_id, 0)

        const ordered = orderExercises(exercises, state.recentIds, () => false)
        expect(namesOf(ordered)).toEqual(['Row', 'Bench', 'Curl'])
    })

    it('returns an exercise to its original spot when remaining sets drop to zero even after double-log', () => {
        let state = recordExerciseLogged(EMPTY_EXERCISE_ORDER, curl.exercise_id)
        state = recordExerciseLogged(state, curl.exercise_id)
        state = recordExerciseUndone(state, curl.exercise_id, 0)

        const ordered = orderExercises(exercises, state.recentIds, () => false)
        expect(namesOf(ordered)).toEqual(['Bench', 'Row', 'Curl'])
    })

    it('forgets a deleted exercise from both recent list and last move memory', () => {
        let state = recordExerciseLogged(EMPTY_EXERCISE_ORDER, row.exercise_id)
        state = recordExerciseLogged(state, curl.exercise_id)
        state = forgetExerciseFromOrder(state, row.exercise_id)

        expect(state.recentIds).toEqual([curl.exercise_id])
        expect(state.lastMove).toEqual({
            exerciseId: curl.exercise_id,
            previousRecentIds: [],
        })
    })
})

describe('useExerciseOrder', () => {
    beforeEach(() => localStorage.clear())

    it('persists recent order and one-step undo memory across reloads', () => {
        const first = useExerciseOrder(ref(WORKOUT_ID))
        first.markLogged(row.exercise_id)
        first.markLogged(curl.exercise_id)

        const reloaded = useExerciseOrder(ref(WORKOUT_ID))
        expect(reloaded.orderState.value.recentIds).toEqual([curl.exercise_id, row.exercise_id])

        reloaded.markUndone(curl.exercise_id, 0)
        expect(reloaded.orderState.value.recentIds).toEqual([row.exercise_id])
    })

    it('prunes order keys from previous days and ignores corrupted data', () => {
        const yesterdayKey = `gympad:order:${WORKOUT_ID}:2020-01-01`
        localStorage.setItem(yesterdayKey, JSON.stringify({ recentIds: [1], lastMove: null }))
        localStorage.setItem(todaysKey(), '{broken-json')

        const order = useExerciseOrder(ref(WORKOUT_ID))
        expect(localStorage.getItem(yesterdayKey)).toBeNull()
        expect(order.orderState.value).toEqual(EMPTY_EXERCISE_ORDER)
    })

    it('removes storage entry on reset', () => {
        const order = useExerciseOrder(ref(WORKOUT_ID))
        order.markLogged(bench.exercise_id)
        expect(localStorage.getItem(todaysKey())).not.toBeNull()

        order.reset()
        expect(localStorage.getItem(todaysKey())).toBeNull()
    })
})
