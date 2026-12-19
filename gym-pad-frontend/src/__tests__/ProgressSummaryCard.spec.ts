import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ProgressSummaryCard from '@/components/ProgressSummaryCard.vue'
import type { ProgressSummary } from '@/types/workout'

describe('ProgressSummaryCard', () => {
    it('renders highest weight increase and improving muscle group pills when ready', () => {
        const summary: ProgressSummary = {
            status: 'ready',
            highestWeightIncrease: {
                exerciseName: 'Bench Press',
                muscleGroup: 'Chest',
                deltaLbs: 15,
                latestWeight: 185,
                baselineWeight: 170,
                completedAt: '2026-12-17T10:00:00Z',
            },
            improvingMuscleGroups: [
                { muscleGroup: 'Chest', improvingExerciseCount: 2, totalDeltaLbs: 25 },
                { muscleGroup: 'Quads', improvingExerciseCount: 1, totalDeltaLbs: 20 },
            ],
        }

        const wrapper = mount(ProgressSummaryCard, { props: { summary } })

        expect(wrapper.text()).toContain('Bench Press')
        expect(wrapper.text()).toContain('+15 lbs')
        expect(wrapper.findAll('.group-pill').map((pill) => pill.text())).toEqual(['Chest', 'Quads'])
    })

    it('renders a single-column card when an improving exercise has no muscle group', () => {
        const summary: ProgressSummary = {
            status: 'ready',
            highestWeightIncrease: {
                exerciseName: 'Custom Carry',
                muscleGroup: null,
                deltaLbs: 10,
                latestWeight: 60,
                baselineWeight: 50,
                completedAt: '2026-12-17T10:00:00Z',
            },
            improvingMuscleGroups: [],
        }

        const wrapper = mount(ProgressSummaryCard, { props: { summary } })

        expect(wrapper.get('.progress-card').classes()).toContain('single-column')
        expect(wrapper.text()).toContain('Custom Carry')
        expect(wrapper.text()).toContain('+10 lbs')
        expect(wrapper.findAll('.group-pill')).toHaveLength(0)
    })

    it('renders the motivational prompt when there is insufficient data', () => {
        const summary: ProgressSummary = {
            status: 'insufficient_data',
            highestWeightIncrease: null,
            improvingMuscleGroups: [],
        }

        const wrapper = mount(ProgressSummaryCard, { props: { summary } })

        expect(wrapper.find('.empty-prompt').exists()).toBe(true)
        expect(wrapper.text()).toContain('complete a workout twice')
    })

    it('renders nothing when logs exist but no exercises increased in weight', () => {
        const summary: ProgressSummary = {
            status: 'no_gains',
            highestWeightIncrease: null,
            improvingMuscleGroups: [],
        }

        const wrapper = mount(ProgressSummaryCard, { props: { summary } })

        expect(wrapper.find('.progress-card').exists()).toBe(false)
    })
})
