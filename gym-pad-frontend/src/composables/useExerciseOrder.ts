import { ref, watch, type Ref } from 'vue'
import { APP_STORAGE_PREFIX } from '@/util/appStorage'
import {
    EMPTY_EXERCISE_ORDER,
    forgetExerciseFromOrder,
    recordExerciseLogged,
    recordExerciseUndone,
    type ExerciseOrderState,
    type LastOrderMove,
} from '@/util/exerciseOrder'

const PREFIX = `${APP_STORAGE_PREFIX}order:`
const YYYY_MM_DD_LOCALE = 'en-CA'
const todayInLocalTime = () => new Date().toLocaleDateString(YYYY_MM_DD_LOCALE)

const isExerciseId = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value)

function parseExerciseIdList(value: unknown): number[] {
    if (!Array.isArray(value)) return []
    const validIds: number[] = []
    for (const item of value) {
        if (isExerciseId(item) && !validIds.includes(item)) validIds.push(item)
    }
    return validIds
}

function parseLastMove(value: unknown): LastOrderMove | null {
    if (!value || typeof value !== 'object') return null
    const candidate = value as Record<string, unknown>
    if (!isExerciseId(candidate.exerciseId)) return null
    return {
        exerciseId: candidate.exerciseId,
        previousRecentIds: parseExerciseIdList(candidate.previousRecentIds),
    }
}

function parseSavedOrder(saved: unknown): ExerciseOrderState {
    if (!saved || typeof saved !== 'object') return EMPTY_EXERCISE_ORDER
    const candidate = saved as Record<string, unknown>
    return {
        recentIds: parseExerciseIdList(candidate.recentIds),
        lastMove: parseLastMove(candidate.lastMove),
    }
}

export function useExerciseOrder(workoutId: Ref<number | null>) {
    const orderState = ref<ExerciseOrderState>(EMPTY_EXERCISE_ORDER)

    const storageKey = () => `${PREFIX}${workoutId.value}:${todayInLocalTime()}`

    function removeOrderFromPreviousDays() {
        const workoutPrefix = `${PREFIX}${workoutId.value}:`
        for (const key of Object.keys(localStorage)) {
            if (key.startsWith(workoutPrefix) && key !== storageKey()) localStorage.removeItem(key)
        }
    }

    function readTodaysOrder(): ExerciseOrderState {
        try {
            const raw = localStorage.getItem(storageKey())
            if (!raw) return EMPTY_EXERCISE_ORDER
            return parseSavedOrder(JSON.parse(raw))
        } catch {
            return EMPTY_EXERCISE_ORDER
        }
    }

    function load() {
        orderState.value = EMPTY_EXERCISE_ORDER
        if (workoutId.value === null) return
        removeOrderFromPreviousDays()
        orderState.value = readTodaysOrder()
    }

    function save(next: ExerciseOrderState) {
        orderState.value = next
        if (workoutId.value === null) return
        if (next.recentIds.length > 0 || next.lastMove !== null) {
            localStorage.setItem(storageKey(), JSON.stringify(next))
        } else {
            localStorage.removeItem(storageKey())
        }
    }

    const markLogged = (exerciseId: number) =>
        save(recordExerciseLogged(orderState.value, exerciseId))

    const markUndone = (exerciseId: number, remainingSets: number) =>
        save(recordExerciseUndone(orderState.value, exerciseId, remainingSets))

    const forgetDeletedExercise = (exerciseId: number) =>
        save(forgetExerciseFromOrder(orderState.value, exerciseId))

    const reset = () => save(EMPTY_EXERCISE_ORDER)

    watch(workoutId, load, { immediate: true })

    return {
        orderState,
        markLogged,
        markUndone,
        forgetDeletedExercise,
        reset,
    }
}
