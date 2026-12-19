import { ref, watch, type Ref } from 'vue'
import { APP_STORAGE_PREFIX } from '@/util/appStorage'
import { parseSavedSwaps, sanitizeSwapName, type DailySwapMap } from '@/util/exerciseSwaps'

const PREFIX = `${APP_STORAGE_PREFIX}swaps:`
const YYYY_MM_DD_LOCALE = 'en-CA'
const todayInLocalTime = () => new Date().toLocaleDateString(YYYY_MM_DD_LOCALE)

export function useExerciseSwaps(workoutId: Ref<number | null>) {
    const swaps = ref<DailySwapMap>({})

    const storageKey = () => `${PREFIX}${workoutId.value}:${todayInLocalTime()}`

    function removeSwapsFromPreviousDays() {
        const workoutPrefix = `${PREFIX}${workoutId.value}:`
        for (const key of Object.keys(localStorage)) {
            if (key.startsWith(workoutPrefix) && key !== storageKey()) localStorage.removeItem(key)
        }
    }

    function readTodaysSwaps(): DailySwapMap {
        try {
            const raw = localStorage.getItem(storageKey())
            if (!raw) return {}
            return parseSavedSwaps(JSON.parse(raw))
        } catch {
            return {}
        }
    }

    function load() {
        swaps.value = {}
        if (workoutId.value === null) return
        removeSwapsFromPreviousDays()
        swaps.value = readTodaysSwaps()
    }

    function save(next: DailySwapMap) {
        swaps.value = next
        if (workoutId.value === null) return
        if (Object.keys(next).length > 0) localStorage.setItem(storageKey(), JSON.stringify(next))
        else localStorage.removeItem(storageKey())
    }

    function swappedName(exerciseId: number): string | null {
        return swaps.value[exerciseId] ?? null
    }

    function setSwap(exerciseId: number, substituteName: string) {
        const cleanName = sanitizeSwapName(substituteName)
        if (cleanName === null) return
        save({ ...swaps.value, [exerciseId]: cleanName })
    }

    function clearSwap(exerciseId: number) {
        if (!(exerciseId in swaps.value)) return
        const next = { ...swaps.value }
        delete next[exerciseId]
        save(next)
    }

    function forgetDeletedExercise(exerciseId: number) {
        clearSwap(exerciseId)
    }

    function reset() {
        save({})
    }

    watch(workoutId, load, { immediate: true })

    return { swaps, swappedName, setSwap, clearSwap, forgetDeletedExercise, reset }
}
