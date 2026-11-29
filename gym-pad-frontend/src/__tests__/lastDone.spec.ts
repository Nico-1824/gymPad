import { describe, it, expect } from 'vitest'
import { calendarDaysSince, lastDoneText, freshness } from '@/util/lastDone'

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h)

describe('calendarDaysSince', () => {
    it('counts calendar days, not 24-hour blocks', () => {
        const now = at(2026, 11, 29, 8)
        expect(calendarDaysSince(at(2026, 11, 29, 1).toISOString(), now)).toBe(0)
        expect(calendarDaysSince(at(2026, 11, 28, 23).toISOString(), now)).toBe(1)
        expect(calendarDaysSince(at(2026, 11, 24, 7).toISOString(), now)).toBe(5)
    })

    it('treats a timestamp in the future as today', () => {
        expect(calendarDaysSince(at(2026, 12, 1).toISOString(), at(2026, 11, 29))).toBe(0)
    })
})

describe('lastDoneText', () => {
    it.each([
        [0, 'Last done today'],
        [1, 'Last done yesterday'],
        [3, 'Last done 3 days ago'],
        [7, 'Last done 1 week ago'],
        [20, 'Last done 2 weeks ago'],
        [30, 'Last done 1 month ago'],
        [95, 'Last done 3 months ago'],
    ])('%i days → %s', (days, text) => {
        expect(lastDoneText(days)).toBe(text)
    })
})

describe('freshness', () => {
    it.each([
        [0, 'fresh'],
        [4, 'fresh'],
        [5, 'aging'],
        [10, 'aging'],
        [11, 'stale'],
    ])('%i days → %s', (days, level) => {
        expect(freshness(days)).toBe(level)
    })
})
