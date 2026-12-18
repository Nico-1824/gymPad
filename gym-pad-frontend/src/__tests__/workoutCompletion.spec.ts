import { describe, it, expect, beforeEach, vi } from 'vitest'
import { cancelPendingWorkoutSnapshot, recordWorkoutDone } from '@/api/workouts'
import {
    cancelPendingCompletion,
    flushPendingCompletions,
    recordCompletion,
} from '@/util/workoutCompletion'

vi.mock('@/api/workouts', () => ({
    recordWorkoutDone: vi.fn<(workoutId: number, at: Date) => Promise<void>>(),
    cancelPendingWorkoutSnapshot: vi.fn<(workoutId: number) => Promise<void>>(),
}))

const record = vi.mocked(recordWorkoutDone)
const cancelSnapshot = vi.mocked(cancelPendingWorkoutSnapshot)
const finishedAt = new Date('2026-11-29T10:00:00Z')

describe('workoutCompletion', () => {
    beforeEach(() => {
        localStorage.clear()
        record.mockReset()
        cancelSnapshot.mockReset()
    })

    it('saves the completion as pending when the write fails', async () => {
        record.mockRejectedValueOnce(new Error('offline'))
        await recordCompletion(7, finishedAt)
        expect(localStorage.getItem('gympad:pending-done:7')).toBe(finishedAt.toISOString())
    })

    it('retries pending completions with their original time and clears them', async () => {
        localStorage.setItem('gympad:pending-done:7', finishedAt.toISOString())
        record.mockResolvedValueOnce()
        await flushPendingCompletions()
        expect(record).toHaveBeenCalledWith(7, finishedAt)
        expect(localStorage.getItem('gympad:pending-done:7')).toBeNull()
    })

    it('keeps a pending completion when the retry fails too', async () => {
        localStorage.setItem('gympad:pending-done:7', finishedAt.toISOString())
        record.mockRejectedValueOnce(new Error('still offline'))
        await flushPendingCompletions()
        expect(localStorage.getItem('gympad:pending-done:7')).toBe(finishedAt.toISOString())
    })

    it('drops corrupted pending entries', async () => {
        localStorage.setItem('gympad:pending-done:abc', finishedAt.toISOString())
        localStorage.setItem('gympad:pending-done:8', 'not a date')
        await flushPendingCompletions()
        expect(record).not.toHaveBeenCalled()
        expect(Object.keys(localStorage)).toEqual([])
    })

    it('clears an older pending completion once a newer one is saved', async () => {
        localStorage.setItem('gympad:pending-done:7', '2026-11-28T10:00:00.000Z')
        record.mockResolvedValueOnce()
        await recordCompletion(7, finishedAt)
        expect(localStorage.getItem('gympad:pending-done:7')).toBeNull()
    })

    it('clears local pending key and cancels server snapshot on reset', async () => {
        localStorage.setItem('gympad:pending-done:7', finishedAt.toISOString())
        cancelSnapshot.mockResolvedValueOnce()
        await cancelPendingCompletion(7)
        expect(localStorage.getItem('gympad:pending-done:7')).toBeNull()
        expect(cancelSnapshot).toHaveBeenCalledWith(7)
    })

    it('still clears local pending key when cancelling server snapshot fails offline', async () => {
        localStorage.setItem('gympad:pending-done:7', finishedAt.toISOString())
        cancelSnapshot.mockRejectedValueOnce(new Error('offline'))
        await cancelPendingCompletion(7)
        expect(localStorage.getItem('gympad:pending-done:7')).toBeNull()
    })
})
