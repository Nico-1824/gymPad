const MS_PER_DAY = 86_400_000
const DAYS_PER_WEEK = 7
const DAYS_PER_MONTH = 30
const AGING_FROM_DAY = 5
const STALE_AFTER_DAY = 10

export type Freshness = 'fresh' | 'aging' | 'stale'

const localMidnightAsUtc = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())

export function calendarDaysSince(iso: string, now = new Date()): number {
    const days = Math.round((localMidnightAsUtc(now) - localMidnightAsUtc(new Date(iso))) / MS_PER_DAY)
    return Math.max(0, days)
}

const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'} ago`

export function lastDoneText(days: number): string {
    if (days === 0) return 'Last done today'
    if (days === 1) return 'Last done yesterday'
    if (days < DAYS_PER_WEEK) return `Last done ${plural(days, 'day')}`
    if (days < DAYS_PER_MONTH) return `Last done ${plural(Math.floor(days / DAYS_PER_WEEK), 'week')}`
    return `Last done ${plural(Math.floor(days / DAYS_PER_MONTH), 'month')}`
}

export function freshness(days: number): Freshness {
    if (days < AGING_FROM_DAY) return 'fresh'
    if (days <= STALE_AFTER_DAY) return 'aging'
    return 'stale'
}
