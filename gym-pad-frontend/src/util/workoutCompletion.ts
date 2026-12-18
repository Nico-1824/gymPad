import { cancelPendingWorkoutSnapshot, recordWorkoutDone } from '@/api/workouts'
import { APP_STORAGE_PREFIX } from '@/util/appStorage'

const PENDING_PREFIX = `${APP_STORAGE_PREFIX}pending-done:`

const pendingKey = (workoutId: number) => `${PENDING_PREFIX}${workoutId}`

export async function recordCompletion(workoutId: number, at = new Date()): Promise<void> {
    try {
        await recordWorkoutDone(workoutId, at)
        localStorage.removeItem(pendingKey(workoutId))
    } catch {
        localStorage.setItem(pendingKey(workoutId), at.toISOString())
    }
}

export async function cancelPendingCompletion(workoutId: number): Promise<void> {
    localStorage.removeItem(pendingKey(workoutId))
    try {
        await cancelPendingWorkoutSnapshot(workoutId)
    } catch {}
}

export async function flushPendingCompletions(): Promise<void> {
    const pendingKeys = Object.keys(localStorage).filter((key) => key.startsWith(PENDING_PREFIX))
    for (const key of pendingKeys) {
        const workoutId = Number(key.slice(PENDING_PREFIX.length))
        const at = new Date(localStorage.getItem(key) ?? '')
        if (!Number.isInteger(workoutId) || Number.isNaN(at.getTime())) {
            localStorage.removeItem(key)
            continue
        }
        try {
            await recordWorkoutDone(workoutId, at)
            localStorage.removeItem(key)
        } catch {}
    }
}
