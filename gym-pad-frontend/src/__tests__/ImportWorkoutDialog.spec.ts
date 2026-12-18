import { describe, it, expect, vi, afterEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ImportWorkoutDialog from '@/components/ImportWorkoutDialog.vue'

async function mountWithPastedText(text: string) {
    const wrapper = mount(ImportWorkoutDialog, { attachTo: document.body })
    const pasteTab = wrapper.findAll('[role="tab"]').find((tab) => tab.text() === 'Paste notes')
    await pasteTab?.trigger('click')
    await wrapper.get('textarea').setValue(text)
    await wrapper.get('button.btn-primary').trigger('click')
    return wrapper
}

function createButton(wrapper: Awaited<ReturnType<typeof mountWithPastedText>>) {
    return wrapper.get('button[type="submit"]')
}

describe('ImportWorkoutDialog', () => {
    afterEach(() => {
        vi.restoreAllMocks()
        document.body.innerHTML = ''
    })

    it('opens on Connect AI by default and copies the MCP link', async () => {
        const writeText = vi.fn<(text: string) => Promise<void>>(async () => {})
        Object.defineProperty(navigator, 'clipboard', {
            value: { writeText },
            configurable: true,
        })

        const wrapper = mount(ImportWorkoutDialog, { attachTo: document.body })
        const expectedUrl = `${window.location.origin}/api/mcp`

        expect(wrapper.get('#import-dialog-title').text()).toBe('Bulk import')
        expect((wrapper.get('input[aria-label="MCP server URL"]').element as HTMLInputElement).value).toBe(
            expectedUrl,
        )

        const copyButton = wrapper.get('button.copy-btn')
        expect(copyButton.text()).toBe('Copy link')

        await copyButton.trigger('click')
        await flushPromises()

        expect(writeText).toHaveBeenCalledWith(expectedUrl)
        expect(copyButton.text()).toBe('Copied!')
    })

    it('shows a fallback message if clipboard copy fails', async () => {
        const writeText = vi.fn<(text: string) => Promise<void>>(async () => {
            throw new Error('denied')
        })
        Object.defineProperty(navigator, 'clipboard', {
            value: { writeText },
            configurable: true,
        })

        const wrapper = mount(ImportWorkoutDialog, { attachTo: document.body })
        await wrapper.get('button.copy-btn').trigger('click')
        await flushPromises()

        expect(wrapper.text()).toContain('Could not copy automatically')
    })

    it('shows each parsed exercise in the review and creates the workout', async () => {
        const wrapper = await mountWithPastedText('Chest Day\nChest Press 10 3 100\nPull Down 10 3 85')

        expect(wrapper.findAll('li.row')).toHaveLength(2)
        expect(createButton(wrapper).attributes('disabled')).toBeUndefined()

        await wrapper.get('form').trigger('submit')

        expect(wrapper.emitted('create')).toEqual([
            [
                {
                    workoutName: 'Chest Day',
                    exercises: [
                        { name: 'Chest Press', reps: 10, sets: 3, weight: 100 },
                        { name: 'Pull Down', reps: 10, sets: 3, weight: 85 },
                    ],
                },
            ],
        ])
    })

    it('highlights an invalid line and blocks creating until it is fixed', async () => {
        const wrapper = await mountWithPastedText('Chest Day\nChest Press 10 3')

        expect(wrapper.get('li.row').classes()).toContain('invalid')
        expect(wrapper.text()).toContain('Missing weight')
        expect(createButton(wrapper).attributes('disabled')).toBeDefined()

        await wrapper.get('li.row input').setValue('Chest Press')
        await wrapper.get('input[aria-label="Reps for exercise 1"]').setValue('10')
        await wrapper.get('input[aria-label="Sets for exercise 1"]').setValue('3')
        await wrapper.get('input[aria-label="Weight for exercise 1"]').setValue('100')

        expect(wrapper.get('li.row').classes()).not.toContain('invalid')
        expect(createButton(wrapper).attributes('disabled')).toBeUndefined()
    })

    it('removing an invalid row lets the rest be created', async () => {
        const wrapper = await mountWithPastedText('Legs\nSquat 5 5 100\nnot an exercise')

        expect(createButton(wrapper).attributes('disabled')).toBeDefined()

        await wrapper.get('button[aria-label="Remove exercise 2"]').trigger('click')

        expect(wrapper.findAll('li.row')).toHaveLength(1)
        expect(createButton(wrapper).attributes('disabled')).toBeUndefined()
    })

    it('asks before going back when the review was edited', async () => {
        const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)
        const wrapper = await mountWithPastedText('Legs\nSquat 5 5 100')

        await wrapper.get('li.row input').setValue('Front Squat')
        await wrapper.get('button.btn-secondary').trigger('click')

        expect(confirmSpy).toHaveBeenCalledOnce()
        expect(wrapper.find('form').exists()).toBe(true)
    })
})
