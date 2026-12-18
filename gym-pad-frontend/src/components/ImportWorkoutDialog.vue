<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref } from 'vue'
import type { ExerciseInput } from '@/types/workout'
import { MAX_IMPORTED_EXERCISES, MAX_NAME_LENGTH } from '@/util/exerciseLimits'
import { parseWorkoutImport } from '@/util/parseWorkoutImport'
import { validateWorkoutImport, type ImportedExerciseDraft } from '@/util/validateWorkoutImport'

const props = defineProps<{
    busy?: boolean
    error?: string
}>()

const emit = defineEmits<{
    create: [workout: { workoutName: string; exercises: ExerciseInput[] }]
    close: []
}>()

type ReviewRow = ImportedExerciseDraft & { rowKey: number }
type ImportTab = 'mcp' | 'paste'

const MCP_PATH = '/api/mcp'
const COPY_FEEDBACK_MS = 2000
const EXAMPLE_TEXT = 'Chest Day\nChest Press 10 3 100\nPull Down 10 3 85'
const NUMBER_FIELDS = [
    { field: 'reps', label: 'Reps' },
    { field: 'sets', label: 'Sets' },
    { field: 'weight', label: 'Weight' },
] as const

const activeTab = ref<ImportTab>('mcp')
const step = ref<'paste' | 'review'>('paste')
const text = ref('')
const workoutName = ref('')
const rows = ref<ReviewRow[]>([])
const reviewWasEdited = ref(false)
const textarea = ref<HTMLTextAreaElement | null>(null)
const workoutNameInput = ref<HTMLInputElement | null>(null)
const mcpUrlInput = ref<HTMLInputElement | null>(null)
const copied = ref(false)
const copyError = ref('')
let copyResetTimeout: number | undefined
let nextRowKey = 0

const mcpUrl = computed(() => `${window.location.origin}${MCP_PATH}`)

const validation = computed(() =>
    validateWorkoutImport({ workoutName: workoutName.value, exercises: rows.value }),
)

async function selectTab(tab: ImportTab) {
    activeTab.value = tab
    if (tab === 'paste') {
        await nextTick()
        textarea.value?.focus()
    }
}

async function copyMcpLink() {
    copyError.value = ''
    try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
        await navigator.clipboard.writeText(mcpUrl.value)
        copied.value = true
        window.clearTimeout(copyResetTimeout)
        copyResetTimeout = window.setTimeout(() => {
            copied.value = false
        }, COPY_FEEDBACK_MS)
    } catch {
        mcpUrlInput.value?.select()
        copyError.value = 'Could not copy automatically. Select the link above to copy it.'
    }
}

function selectMcpUrl() {
    mcpUrlInput.value?.select()
}

async function showReview() {
    const parsed = parseWorkoutImport(text.value)
    workoutName.value = parsed.workoutName
    rows.value = parsed.exercises.map((exercise) => ({ ...exercise, rowKey: nextRowKey++ }))
    reviewWasEdited.value = false
    step.value = 'review'
    await nextTick()
    workoutNameInput.value?.focus()
}

async function backToText() {
    if (reviewWasEdited.value && !confirm('Going back discards the changes you made in the review.')) return
    step.value = 'paste'
    await nextTick()
    textarea.value?.focus()
}

function removeRow(rowKey: number) {
    rows.value = rows.value.filter((row) => row.rowKey !== rowKey)
    reviewWasEdited.value = true
}

function onCreate() {
    if (validation.value.validWorkout) emit('create', validation.value.validWorkout)
}

function closeUnlessSaving() {
    if (!props.busy) emit('close')
}

onUnmounted(() => {
    window.clearTimeout(copyResetTimeout)
})
</script>

<template>
    <div class="backdrop">
        <div
            class="surface dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-dialog-title"
            @keydown.esc="closeUnlessSaving"
        >
            <h2 id="import-dialog-title">Bulk import</h2>

            <div v-if="step === 'paste'" class="tabs" role="tablist" aria-label="Import method">
                <button
                    type="button"
                    role="tab"
                    class="tab"
                    :class="{ active: activeTab === 'mcp' }"
                    :aria-selected="activeTab === 'mcp'"
                    @click="selectTab('mcp')"
                >
                    Connect AI
                </button>
                <button
                    type="button"
                    role="tab"
                    class="tab"
                    :class="{ active: activeTab === 'paste' }"
                    :aria-selected="activeTab === 'paste'"
                    @click="selectTab('paste')"
                >
                    Paste notes
                </button>
            </div>

            <template v-if="step === 'paste' && activeTab === 'mcp'">
                <p class="mcp-lead">
                    Connect Claude, ChatGPT, or another AI assistant to parse workout notes and import them into
                    GymPad.
                </p>

                <div class="mcp-link-row">
                    <input
                        ref="mcpUrlInput"
                        type="text"
                        class="text-input mcp-url"
                        aria-label="MCP server URL"
                        :value="mcpUrl"
                        readonly
                        @focus="selectMcpUrl"
                    />
                    <button type="button" class="btn btn-primary copy-btn" @click="copyMcpLink">
                        {{ copied ? 'Copied!' : 'Copy link' }}
                    </button>
                </div>

                <p v-if="copyError" class="error-banner" role="alert">{{ copyError }}</p>

                <ol class="mcp-steps">
                    <li>Copy the MCP link above.</li>
                    <li>
                        In your AI app (such as Claude or ChatGPT Connectors), add it as a custom MCP server and
                        approve access in GymPad.
                    </li>
                    <li>
                        Paste your workout notes in chat—GymPad previews all changes before saving. You can revoke
                        access anytime in Settings.
                    </li>
                </ol>

                <div class="actions">
                    <button type="button" class="btn btn-secondary" @click="emit('close')">Close</button>
                </div>
            </template>

            <template v-else-if="step === 'paste'">
                <div class="format-note">
                    <p>
                        Put the workout name on the first line, then one exercise per line as
                        <strong>Name reps sets weight</strong>.
                    </p>
                    <pre>{{ EXAMPLE_TEXT }}</pre>
                    <p class="warning">
                        Text in another format may be imported wrong. Check every exercise in the next step.
                    </p>
                </div>

                <textarea
                    ref="textarea"
                    v-model="text"
                    class="text-input paste-area"
                    aria-label="Workout text"
                    :placeholder="EXAMPLE_TEXT"
                    rows="8"
                ></textarea>

                <div class="actions">
                    <button type="button" class="btn btn-secondary" @click="emit('close')">Cancel</button>
                    <button type="button" class="btn btn-primary" :disabled="!text.trim()" @click="showReview">
                        Preview
                    </button>
                </div>
            </template>

            <form v-else class="review" novalidate @submit.prevent="onCreate" @input="reviewWasEdited = true">
                <label class="field">
                    <span>Workout name</span>
                    <input
                        ref="workoutNameInput"
                        v-model="workoutName"
                        class="text-input"
                        :maxlength="MAX_NAME_LENGTH"
                        :aria-invalid="!!validation.workoutNameError"
                    />
                    <small v-if="validation.workoutNameError" class="field-error">
                        {{ validation.workoutNameError }}
                    </small>
                </label>

                <p v-if="validation.countError" class="error-banner" role="alert">{{ validation.countError }}</p>

                <ol class="rows">
                    <li
                        v-for="(row, index) in rows"
                        :key="row.rowKey"
                        class="row"
                        :class="{ invalid: Object.keys(validation.exerciseErrors[index] ?? {}).length > 0 }"
                    >
                        <div class="row-header">
                            <label class="field name-field">
                                <span>Exercise {{ index + 1 }}</span>
                                <input
                                    v-model="row.name"
                                    class="text-input"
                                    :maxlength="MAX_NAME_LENGTH"
                                    :aria-invalid="!!validation.exerciseErrors[index]?.name"
                                />
                                <small v-if="validation.exerciseErrors[index]?.name" class="field-error">
                                    {{ validation.exerciseErrors[index]?.name }}
                                </small>
                            </label>
                            <button
                                type="button"
                                class="btn btn-ghost danger"
                                :aria-label="`Remove exercise ${index + 1}`"
                                @click="removeRow(row.rowKey)"
                            >
                                ✕
                            </button>
                        </div>
                        <div class="numbers">
                            <label v-for="{ field, label } in NUMBER_FIELDS" :key="field" class="field">
                                <span>{{ label }}</span>
                                <input
                                    v-model="row[field]"
                                    class="text-input"
                                    inputmode="numeric"
                                    :aria-label="`${label} for exercise ${index + 1}`"
                                    :aria-invalid="!!validation.exerciseErrors[index]?.[field]"
                                />
                                <small v-if="validation.exerciseErrors[index]?.[field]" class="field-error">
                                    {{ validation.exerciseErrors[index]?.[field] }}
                                </small>
                            </label>
                        </div>
                    </li>
                </ol>

                <p v-if="error" class="error-banner" role="alert">{{ error }}</p>

                <div class="actions">
                    <button type="button" class="btn btn-secondary" :disabled="busy" @click="backToText">Back</button>
                    <button type="submit" class="btn btn-primary" :disabled="busy || !validation.validWorkout">
                        Create workout
                    </button>
                </div>
                <p class="limit-note">Up to {{ MAX_IMPORTED_EXERCISES }} exercises per import.</p>
            </form>
        </div>
    </div>
</template>

<style scoped>
.backdrop {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding: 1rem;
    overflow-y: auto;
    background: rgb(0 0 0 / 0.4);
}

.dialog {
    width: 100%;
    max-width: 500px;
    margin-block: auto;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
}

.dialog h2 {
    margin: 0;
    font-size: 1.25rem;
}

.tabs {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.25rem;
    padding: 0.25rem;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--bg-subtle);
}

.tab {
    min-height: 2.5rem;
    padding: 0.45rem 0.75rem;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--muted);
    font: inherit;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s, color 0.15s, box-shadow 0.15s;
}

.tab.active {
    background: var(--card-bg);
    color: var(--text);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
}

.mcp-lead {
    margin: 0;
    font-size: 0.9rem;
    color: var(--muted);
    line-height: 1.45;
}

.mcp-link-row {
    display: flex;
    gap: 0.5rem;
    align-items: stretch;
}

.mcp-url {
    flex: 1;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.85rem;
    background: var(--bg);
}

.copy-btn {
    flex-shrink: 0;
    white-space: nowrap;
}

.mcp-steps {
    margin: 0;
    padding: 0.85rem 1rem 0.85rem 2rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--chip-bg);
    font-size: 0.9rem;
    line-height: 1.5;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
}

.format-note {
    font-size: 0.9rem;
}

.format-note p {
    margin: 0 0 0.5rem;
}

.format-note pre {
    margin: 0 0 0.5rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--bg);
    font-size: 0.85rem;
    white-space: pre-wrap;
}

.warning {
    color: var(--danger);
}

.paste-area {
    resize: vertical;
    font-family: inherit;
}

.review {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
}

.rows {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
}

.row {
    padding: 0.75rem;
    border: 1px solid var(--border);
    border-radius: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
}

.row.invalid {
    border-color: var(--danger);
    background: var(--danger-bg);
}

.row-header {
    display: flex;
    align-items: flex-end;
    gap: 0.25rem;
}

.name-field {
    flex: 1;
}

.numbers {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.5rem;
}

.field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.8rem;
    color: var(--muted);
}

.text-input[aria-invalid='true'] {
    border-color: var(--danger);
}

.field-error {
    color: var(--danger);
}

.actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
}

.limit-note {
    margin: 0;
    font-size: 0.8rem;
    color: var(--muted);
    text-align: right;
}

@media (max-width: 480px) {
    .mcp-link-row {
        flex-direction: column;
    }

    .actions .btn {
        flex: 1;
    }
}
</style>
