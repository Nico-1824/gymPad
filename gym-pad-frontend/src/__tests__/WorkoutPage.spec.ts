import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import WorkoutPage from '@/views/WorkoutPage.vue'
import type { ExerciseSuggestion, MuscleGroup, Workout } from '@/types/workout'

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

const mockListSuggestions = vi.fn<(group: MuscleGroup) => Promise<ExerciseSuggestion[]>>()
const mockClassifyExerciseNow = vi.fn<(exerciseId: number, name: string) => Promise<MuscleGroup | null>>()

vi.mock('@/api/recommendations', () => ({
    listSuggestionsByMuscleGroup: (group: MuscleGroup) => mockListSuggestions(group),
    classifyExerciseNow: (exerciseId: number, name: string) => mockClassifyExerciseNow(exerciseId, name),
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
            { exercise_id: 1, name: 'Bench Press', sets: 3, reps: 8, weight: 185, muscle_group: 'Chest' },
            { exercise_id: 2, name: 'Incline Press', sets: 3, reps: 10, weight: 65, muscle_group: 'Chest' },
            { exercise_id: 3, name: 'Lateral Raise', sets: 3, reps: 15, weight: 20, muscle_group: null },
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

describe('WorkoutPage inline exercise swaps', () => {
    beforeEach(() => {
        localStorage.clear()
        vi.clearAllMocks()
    })

    it('loads alternatives inline for a classified exercise, pauses card taps, applies a daily swap, and reverts it', async () => {
        mockListSuggestions.mockResolvedValueOnce([
            { id: 10, canonical_name: 'Bench Press', muscle_group: 'Chest' },
            { id: 11, canonical_name: 'Incline Press', muscle_group: 'Chest' },
            { id: 12, canonical_name: 'Dumbbell Bench Press', muscle_group: 'Chest' },
            { id: 13, canonical_name: 'Cable Fly', muscle_group: 'Chest' },
        ])

        const wrapper = await mountWorkoutPage()
        const benchCard = cardByName(wrapper, 'Bench Press')

        const swapButton = benchCard.findAll('button').find((btn) => btn.text() === 'Swap')
        await swapButton?.trigger('click')
        await flushPromises()

        expect(mockClassifyExerciseNow).not.toHaveBeenCalled()
        expect(mockListSuggestions).toHaveBeenCalledWith('Chest')
        expect(benchCard.findAll('.suggestion-name').map((node) => node.text())).toEqual([
            'Dumbbell Bench Press',
            'Cable Fly',
        ])

        await benchCard.trigger('click')
        expect(benchCard.text()).toContain('0 / 3 sets')

        await benchCard.findAll('.suggestion-primary')[0]?.trigger('click')
        await flushPromises()

        const swappedCard = cardByName(wrapper, 'Dumbbell Bench Press')
        expect(swappedCard.text()).toContain('Swapped from Bench Press')
        expect(swappedCard.findAll('.stats dd')[0]?.text()).toBe('—')
        expect(swappedCard.find('.swap-panel').exists()).toBe(false)

        await swappedCard.find('.swap-revert').trigger('click')
        const revertedCard = cardByName(wrapper, 'Bench Press')
        expect(revertedCard.text()).not.toContain('Swapped from')
        expect(revertedCard.findAll('.stats dd')[0]?.text()).toContain('185')
    })

    it('opens a pre-filled ExerciseForm when choosing + To plan from alternatives', async () => {
        mockListSuggestions.mockResolvedValueOnce([
            { id: 12, canonical_name: 'Cable Fly', muscle_group: 'Chest' },
        ])
        mockCreateExercise.mockResolvedValueOnce({
            exercise_id: 99,
            name: 'Cable Fly',
            sets: 3,
            reps: 8,
            weight: null,
            muscle_group: 'Chest',
        })

        const wrapper = await mountWorkoutPage()
        const benchCard = cardByName(wrapper, 'Bench Press')
        await benchCard.findAll('button').find((btn) => btn.text() === 'Swap')?.trigger('click')
        await flushPromises()

        await benchCard.get('.suggestion-plan').trigger('click')
        await flushPromises()

        const nameInput = wrapper.get('input[placeholder="Exercise name"]').element as HTMLInputElement
        const numberInputs = wrapper.findAll('input[type="number"]').map((node) => (node.element as HTMLInputElement).value)
        expect(nameInput.value).toBe('Cable Fly')
        expect(numberInputs).toEqual(['3', '8', ''])

        await wrapper.get('form.exercise-form').trigger('submit')
        await flushPromises()

        expect(mockCreateExercise).toHaveBeenCalledWith(42, {
            name: 'Cable Fly',
            sets: 3,
            reps: 8,
            weight: null,
        })
        expect(cardOrder(wrapper)).toContain('Cable Fly')
    })

    it('classifies an unclassified exercise on demand and falls back to the muscle picker when unmatched', async () => {
        mockClassifyExerciseNow.mockResolvedValueOnce(null)
        mockListSuggestions.mockResolvedValueOnce([
            { id: 30, canonical_name: 'Cable Lateral Raise', muscle_group: 'Delts' },
        ])

        const wrapper = await mountWorkoutPage()
        const raiseCard = cardByName(wrapper, 'Lateral Raise')

        await raiseCard.findAll('button').find((btn) => btn.text() === 'Swap')?.trigger('click')
        await flushPromises()

        expect(mockClassifyExerciseNow).toHaveBeenCalledWith(3, 'Lateral Raise')
        expect(raiseCard.find('.muscle-picker').exists()).toBe(true)

        const deltsChip = raiseCard.findAll('.muscle-chip').find((btn) => btn.text() === 'Delts')
        await deltsChip?.trigger('click')
        await flushPromises()

        expect(mockListSuggestions).toHaveBeenCalledWith('Delts')
        expect(raiseCard.findAll('.suggestion-name').map((node) => node.text())).toEqual([
            'Cable Lateral Raise',
        ])
    })
})
