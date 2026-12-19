import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import WorkoutPage from '@/views/WorkoutPage.vue'
import type { Workout } from '@/types/workout'

vi.mock('@/components/AppHeader.vue', () => ({
    default: { template: '<header>GymPad</header>' },
}))

const mockGetWorkout = vi.fn<(id: number) => Promise<Workout | null>>()
const mockUpdateExercise = vi.fn<(...args: unknown[]) => Promise<unknown>>()
const mockCreateExercise = vi.fn<(...args: unknown[]) => Promise<unknown>>()
const mockDeleteExercise = vi.fn<(...args: unknown[]) => Promise<void>>()

vi.mock('@/api/workouts', () => ({
    getWorkout: (id: number) => mockGetWorkout(id),
    createExercise: (...args: unknown[]) => mockCreateExercise(...args),
    updateExercise: (...args: unknown[]) => mockUpdateExercise(...args),
    deleteExercise: (...args: unknown[]) => mockDeleteExercise(...args),
    errorMessage: (err: unknown) => (err instanceof Error ? err.message : String(err)),
}))

const mockStartFromTap = vi.fn<(seconds: number, label?: string) => void>()
const mockCancelTimer = vi.fn<() => void>()

vi.mock('@/composables/useRestTimer', () => ({
    DEFAULT_REST_SECONDS: 90,
    useRestTimer: () => ({
        startFromTap: mockStartFromTap,
        cancel: mockCancelTimer,
    }),
}))

vi.mock('@/composables/usePreferences', () => ({
    usePreferences: () => ({
        preferences: ref({ show_rest_timer: false }),
    }),
}))

vi.mock('@/util/workoutCompletion', () => ({
    recordCompletion: vi.fn<(workoutId: number) => Promise<void>>(),
    cancelPendingCompletion: vi.fn<(workoutId: number) => Promise<void>>(),
}))

function createSampleWorkout(): Workout {
    return {
        workout_id: 42,
        workout_name: 'Push Day',
        last_completed_at: null,
        exercises: [
            { exercise_id: 1, name: 'Bench Press', sets: 3, reps: 8, weight: 185 },
            { exercise_id: 2, name: 'Incline Press', sets: 3, reps: 10, weight: 65 },
            { exercise_id: 3, name: 'Lateral Raise', sets: 3, reps: 15, weight: 20 },
        ],
    }
}

async function mountWorkoutPage() {
    mockGetWorkout.mockResolvedValueOnce(createSampleWorkout())
    const wrapper = mount(WorkoutPage, {
        props: { id: '42' },
        global: {
            stubs: {
                RouterLink: { template: '<a><slot /></a>' },
            },
        },
    })
    await flushPromises()
    return wrapper
}

function cardOrder(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('.exercise-card h3').map((heading) => heading.text())
}

function cardByName(wrapper: ReturnType<typeof mount>, name: string) {
    const match = wrapper
        .findAll('.exercise-card')
        .find((card) => card.find('h3').text() === name)
    if (!match) throw new Error(`Card "${name}" not found`)
    return match
}

describe('WorkoutPage exercise ordering', () => {
    beforeEach(() => {
        localStorage.clear()
        vi.clearAllMocks()
    })

    it('moves an exercise to the top when logging a set and to the bottom when completed', async () => {
        const wrapper = await mountWorkoutPage()
        expect(cardOrder(wrapper)).toEqual(['Bench Press', 'Incline Press', 'Lateral Raise'])

        await cardByName(wrapper, 'Lateral Raise').trigger('click')
        expect(cardOrder(wrapper)).toEqual(['Lateral Raise', 'Bench Press', 'Incline Press'])

        await cardByName(wrapper, 'Lateral Raise').trigger('click')
        expect(cardOrder(wrapper)).toEqual(['Lateral Raise', 'Bench Press', 'Incline Press'])

        await cardByName(wrapper, 'Lateral Raise').trigger('click')
        expect(cardOrder(wrapper)).toEqual(['Bench Press', 'Incline Press', 'Lateral Raise'])
    })

    it('keeps a double-logged exercise at the top when undoing one set', async () => {
        const wrapper = await mountWorkoutPage()

        await cardByName(wrapper, 'Lateral Raise').trigger('click')
        await cardByName(wrapper, 'Lateral Raise').trigger('click')
        expect(cardOrder(wrapper)).toEqual(['Lateral Raise', 'Bench Press', 'Incline Press'])

        const secondDot = cardByName(wrapper, 'Lateral Raise').findAll('button.dot')[1]
        await secondDot?.trigger('click')

        expect(cardOrder(wrapper)).toEqual(['Lateral Raise', 'Bench Press', 'Incline Press'])
        expect(cardByName(wrapper, 'Lateral Raise').text()).toContain('1 / 3 sets')
    })

    it('returns the second exercise to its original spot when logging one exercise, then another, then undoing the second', async () => {
        const wrapper = await mountWorkoutPage()

        await cardByName(wrapper, 'Incline Press').trigger('click')
        expect(cardOrder(wrapper)).toEqual(['Incline Press', 'Bench Press', 'Lateral Raise'])

        await cardByName(wrapper, 'Lateral Raise').trigger('click')
        expect(cardOrder(wrapper)).toEqual(['Lateral Raise', 'Incline Press', 'Bench Press'])

        const firstDot = cardByName(wrapper, 'Lateral Raise').findAll('button.dot')[0]
        await firstDot?.trigger('click')

        expect(cardOrder(wrapper)).toEqual(['Incline Press', 'Bench Press', 'Lateral Raise'])
        expect(cardByName(wrapper, 'Lateral Raise').text()).toContain('0 / 3 sets')
    })

    it('preserves the most-recently-logged order across page reload', async () => {
        const firstMount = await mountWorkoutPage()
        await cardByName(firstMount, 'Incline Press').trigger('click')
        await cardByName(firstMount, 'Lateral Raise').trigger('click')
        firstMount.unmount()

        const reloaded = await mountWorkoutPage()
        expect(cardOrder(reloaded)).toEqual(['Lateral Raise', 'Incline Press', 'Bench Press'])
    })

    it('scrolls up with the tapped exercise when the list top is scrolled above the viewport', async () => {
        const wrapper = await mountWorkoutPage()
        const listSection = wrapper.get('.exercise-list-section').element as HTMLElement
        const scrollIntoView = vi.fn<(options?: ScrollIntoViewOptions) => void>()
        listSection.scrollIntoView = scrollIntoView
        vi.spyOn(listSection, 'getBoundingClientRect').mockReturnValue({
            top: -240,
            bottom: 400,
            left: 0,
            right: 400,
            width: 400,
            height: 640,
            x: 0,
            y: -240,
            toJSON: () => ({}),
        })

        await cardByName(wrapper, 'Lateral Raise').trigger('click')
        await flushPromises()

        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
    })

    it('restores original order when Reset is clicked', async () => {
        const wrapper = await mountWorkoutPage()

        await cardByName(wrapper, 'Lateral Raise').trigger('click')
        await cardByName(wrapper, 'Incline Press').get('.swipe-strip').trigger('click')
        expect(cardOrder(wrapper)).toEqual(['Lateral Raise', 'Bench Press', 'Incline Press'])

        const resetButton = wrapper.findAll('button').find((btn) => btn.text() === 'Reset')
        await resetButton?.trigger('click')

        expect(cardOrder(wrapper)).toEqual(['Bench Press', 'Incline Press', 'Lateral Raise'])
    })
})
