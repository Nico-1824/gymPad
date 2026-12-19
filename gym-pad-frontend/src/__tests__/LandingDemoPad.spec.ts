import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import LandingDemoPad from '@/components/LandingDemoPad.vue'

function cardByName(wrapper: ReturnType<typeof mount>, name: string) {
    const match = wrapper
        .findAll('.exercise-card')
        .find((card) => card.find('h3').text() === name)
    if (!match) throw new Error(`Card "${name}" not found`)
    return match
}

describe('LandingDemoPad inline swap', () => {
    it('shows Swap without Edit or Delete, swaps an exercise in memory, reverts, and resets cleanly', async () => {
        const wrapper = mount(LandingDemoPad)
        const benchCard = cardByName(wrapper, 'Barbell Bench Press')

        const actionLabels = benchCard.findAll('.card-actions button').map((btn) => btn.text())
        expect(actionLabels).toEqual(['Swap'])

        await benchCard.get('.card-actions button').trigger('click')
        expect(benchCard.find('.swap-panel').exists()).toBe(true)
        expect(benchCard.find('.suggestion-plan').exists()).toBe(false)
        expect(benchCard.findAll('.suggestion-name').map((node) => node.text())).toContain(
            'Dumbbell Bench Press',
        )

        await benchCard.findAll('.suggestion-primary')[0]?.trigger('click')

        const swappedCard = cardByName(wrapper, 'Dumbbell Bench Press')
        expect(swappedCard.text()).toContain('Swapped from Barbell Bench Press')
        expect(swappedCard.findAll('.stats dd')[0]?.text()).toBe('—')

        await swappedCard.get('.swap-revert').trigger('click')
        expect(cardByName(wrapper, 'Barbell Bench Press').findAll('.stats dd')[0]?.text()).toContain('185')

        await cardByName(wrapper, 'Barbell Bench Press').get('.card-actions button').trigger('click')
        await cardByName(wrapper, 'Barbell Bench Press').findAll('.suggestion-primary')[0]?.trigger('click')
        expect(cardByName(wrapper, 'Dumbbell Bench Press').exists()).toBe(true)

        await wrapper.get('.reset-btn').trigger('click')
        expect(cardByName(wrapper, 'Barbell Bench Press').exists()).toBe(true)
    })
})
