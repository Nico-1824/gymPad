<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Exercise, ExerciseInput, ExerciseSuggestion, MuscleGroup } from '@/types/workout'
import ExerciseForm from '@/components/ExerciseForm.vue'
import ExerciseSwapPanel from '@/components/ExerciseSwapPanel.vue'
import { MOST_SETS_SHOWN_AS_DOTS } from '@/util/exerciseLimits'

const props = withDefaults(
  defineProps<{
    exercise: Exercise
    editing: boolean
    setsDone: number
    busy?: boolean
    readOnlyActions?: boolean
    allowSwap?: boolean
    allowSwapAddToPlan?: boolean
    allowSwapMuscleChange?: boolean
    swappedName?: string | null
    swapping?: boolean
    swapMuscleGroup?: MuscleGroup | null
    swapSuggestions?: ExerciseSuggestion[]
    swapLoading?: boolean
    swapError?: string
  }>(),
  {
    allowSwapAddToPlan: true,
    allowSwapMuscleChange: true,
  },
)

const emit = defineEmits<{
  logSet: []
  setSetsDone: [count: number]
  toggleFinished: []
  edit: []
  cancel: []
  save: [input: ExerciseInput]
  delete: []
  toggleSwap: []
  useSwapToday: [canonicalName: string]
  revertSwap: []
  addSwapToPlan: [canonicalName: string]
  selectSwapMuscle: [muscleGroup: MuscleGroup]
}>()

const TAP_SLOP_PX = 10
const SWIPE_FRACTION_TO_TOGGLE = 0.4

const card = ref<HTMLElement | null>(null)
const swipeOffsetPx = ref(0)
const dragging = ref(false)

const done = computed(() => props.setsDone >= props.exercise.sets)
const showDots = computed(() => props.exercise.sets <= MOST_SETS_SHOWN_AS_DOTS)
const showDashIfEmpty = (value: number | null) => value ?? '—'
const isSwapped = computed(() => Boolean(props.swappedName))
const displayName = computed(() => props.swappedName ?? props.exercise.name)
const displayedWeight = computed(() => (isSwapped.value ? null : props.exercise.weight))
const interactionsPaused = computed(() => props.editing || Boolean(props.swapping))
const showSwapButton = computed(() => !props.readOnlyActions || Boolean(props.allowSwap))
const showAnyAction = computed(() => !props.readOnlyActions || showSwapButton.value)

type Gesture = { pointerId: number; startX: number; startY: number; axis: 'undecided' | 'horizontal' | 'vertical' }
let gesture: Gesture | null = null
let swallowNextClick = false

function onPointerDown(event: PointerEvent) {
  swallowNextClick = false
  if (interactionsPaused.value || event.button !== 0) return
  gesture = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, axis: 'undecided' }
}

function onPointerMove(event: PointerEvent) {
  if (!gesture || event.pointerId !== gesture.pointerId) return
  const dx = event.clientX - gesture.startX
  const dy = event.clientY - gesture.startY

  if (gesture.axis === 'undecided') {
    if (Math.max(Math.abs(dx), Math.abs(dy)) < TAP_SLOP_PX) return
    gesture.axis = Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical'
    if (gesture.axis === 'horizontal') {
      card.value?.setPointerCapture(event.pointerId)
      dragging.value = true
    }
  }

  if (gesture.axis === 'horizontal') {
    const cardWidth = card.value?.clientWidth ?? 0
    swipeOffsetPx.value = Math.max(0, Math.min(dx, cardWidth))
  }
}

function onPointerUp(event: PointerEvent) {
  if (!gesture || event.pointerId !== gesture.pointerId) return
  if (gesture.axis !== 'undecided') swallowNextClick = true
  const cardWidth = card.value?.clientWidth ?? 0
  const swipedFarEnough = gesture.axis === 'horizontal' && swipeOffsetPx.value >= cardWidth * SWIPE_FRACTION_TO_TOGGLE
  endGesture()
  if (swipedFarEnough) emit('toggleFinished')
}

function endGesture() {
  gesture = null
  dragging.value = false
  swipeOffsetPx.value = 0
}

function swallowClickAfterDrag(event: MouseEvent) {
  if (!swallowNextClick) return
  swallowNextClick = false
  event.stopPropagation()
  event.preventDefault()
}

function onCardTap() {
  if (!interactionsPaused.value && !done.value) emit('logSet')
}

function onDotTap(setNumber: number) {
  emit('setSetsDone', setNumber === props.setsDone ? setNumber - 1 : setNumber)
}
</script>

<template>
  <article
    ref="card"
    class="exercise-card surface"
    :class="{ done: done && !editing, swipeable: !editing, dragging }"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="endGesture"
    @click.capture="swallowClickAfterDrag"
    @click="onCardTap"
  >
    <ExerciseForm
      v-if="editing"
      :initial="exercise"
      submit-label="Save"
      :busy="busy"
      @submit="emit('save', $event)"
      @cancel="emit('cancel')"
    />

    <template v-else>
      <button
        type="button"
        class="swipe-strip"
        :style="{ width: `calc(var(--strip-width) + ${swipeOffsetPx}px)` }"
        :aria-label="done ? `Undo ${displayName}` : `Mark ${displayName} done`"
        @click.stop="emit('toggleFinished')"
      >
        <span class="strip-word" aria-hidden="true">{{ done ? 'UNDO' : 'DONE' }}</span>
        <span class="strip-arrow" aria-hidden="true">→</span>
      </button>

      <div class="card-body" :style="{ transform: `translateX(${swipeOffsetPx}px)` }">
        <div class="top">
          <h3>{{ displayName }}</h3>
          <div v-if="showAnyAction" class="card-actions">
            <button
              v-if="showSwapButton"
              type="button"
              class="btn btn-ghost"
              :class="{ active: swapping }"
              :aria-expanded="Boolean(swapping)"
              :disabled="busy"
              @click.stop="emit('toggleSwap')"
            >
              {{ swapping ? 'Close' : 'Swap' }}
            </button>
            <button
              v-if="!readOnlyActions"
              type="button"
              class="btn btn-ghost"
              :disabled="busy"
              @click.stop="emit('edit')"
            >
              Edit
            </button>
            <button
              v-if="!readOnlyActions"
              type="button"
              class="btn btn-ghost danger"
              :disabled="busy"
              @click.stop="emit('delete')"
            >
              Delete
            </button>
          </div>
        </div>
        <div v-if="isSwapped" class="swap-banner" @click.stop @pointerdown.stop>
          <span class="swap-origin">Swapped from {{ exercise.name }}</span>
          <button
            type="button"
            class="swap-revert"
            :disabled="busy"
            @click.stop="emit('revertSwap')"
          >
            Revert
          </button>
        </div>
        <dl class="stats">
          <div>
            <dt>Weight</dt>
            <dd>{{ showDashIfEmpty(displayedWeight) }}<small v-if="displayedWeight !== null"> lbs</small></dd>
          </div>
          <div>
            <dt>Reps</dt>
            <dd>{{ exercise.reps }}</dd>
          </div>
          <div>
            <dt>Sets</dt>
            <dd>{{ exercise.sets }}</dd>
          </div>
        </dl>
        <div class="set-progress">
          <div v-if="showDots" class="dots">
            <button
              v-for="setNumber in exercise.sets"
              :key="setNumber"
              type="button"
              class="dot"
              :class="{ filled: setNumber <= setsDone }"
              :aria-label="`Set ${setNumber} of ${exercise.sets}`"
              :aria-pressed="setNumber <= setsDone"
              @click.stop="onDotTap(setNumber)"
            ></button>
          </div>
          <span class="set-count" aria-live="polite">{{ setsDone }} / {{ exercise.sets }} sets</span>
          <button
            v-if="!showDots && setsDone > 0"
            type="button"
            class="btn btn-ghost undo-set"
            :aria-label="`Undo one set of ${displayName}`"
            @click.stop="emit('setSetsDone', setsDone - 1)"
          >
            −1
          </button>
          <button
            v-if="!done"
            type="button"
            class="sr-only log-set-for-keyboard"
            @click.stop="emit('logSet')"
          >
            Log a set of {{ displayName }}
          </button>
        </div>
        <ExerciseSwapPanel
          v-if="swapping"
          :muscle-group="swapMuscleGroup ?? null"
          :suggestions="swapSuggestions ?? []"
          :loading="Boolean(swapLoading)"
          :error="swapError ?? ''"
          :busy="busy"
          :allow-add-to-plan="allowSwapAddToPlan"
          :allow-muscle-change="allowSwapMuscleChange"
          @use-today="emit('useSwapToday', $event)"
          @add-to-plan="emit('addSwapToPlan', $event)"
          @select-muscle="emit('selectSwapMuscle', $event)"
        />
      </div>
    </template>
  </article>
</template>

<style scoped>
.exercise-card {
  --strip-width: 2.75rem;
  position: relative;
  overflow: hidden;
  transition: background 0.2s, border-color 0.2s, box-shadow 0.2s;
}

.exercise-card.swipeable {
  padding: 0;
  cursor: pointer;
  user-select: none;
  touch-action: pan-y;
  -webkit-tap-highlight-color: transparent;
}

.swipe-strip {
  position: absolute;
  inset: 0 auto 0 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  padding: 0;
  border: none;
  border-right: 1px solid var(--border);
  background: var(--bg-subtle);
  color: var(--muted);
  font: inherit;
  cursor: pointer;
  transition: width 0.2s ease, background 0.2s, color 0.2s;
}

.dragging .swipe-strip,
.swipe-strip:focus-visible {
  background: var(--success);
  border-right-color: var(--success);
  color: var(--card-bg);
}

@media (hover: hover) {
  .exercise-card:hover .swipe-strip {
    background: var(--success);
    border-right-color: var(--success);
    color: var(--card-bg);
  }

  .exercise-card.done:hover .swipe-strip {
    background: var(--muted);
    border-right-color: var(--muted);
  }
}

.done.dragging .swipe-strip,
.done .swipe-strip:focus-visible {
  background: var(--muted);
  border-right-color: var(--muted);
}

.swipe-strip:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: -3px;
}

.strip-word {
  writing-mode: vertical-rl;
  transform: rotate(180deg);
  font-size: 0.7rem;
  font-weight: 800;
  letter-spacing: 0.14em;
}

.strip-arrow {
  font-size: 0.9rem;
  font-weight: 700;
}

.card-body {
  position: relative;
  margin-left: var(--strip-width);
  padding: 1rem 1.2rem;
  background: inherit;
  transition: transform 0.2s ease;
}

.dragging .card-body,
.dragging .swipe-strip {
  transition: none;
}

.exercise-card.done {
  background: var(--success-bg);
  border-color: var(--success);
}

.exercise-card.done h3 {
  color: var(--success-dark);
}

.exercise-card.done .stats div {
  background: rgba(255, 253, 249, 0.78);
  border-color: #b8dfc8;
}

.top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.75rem;
}

h3 {
  flex: 1 1 8.5rem;
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
  font-size: 1.12rem;
  font-weight: 680;
  transition: color 0.2s;
}

.card-actions {
  display: flex;
  flex-shrink: 0;
  gap: 0.2rem;
}

.card-actions .btn-ghost.active {
  background: var(--accent-soft);
  color: var(--accent-ink);
}

.swap-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.6rem;
  margin-top: 0.3rem;
  font-size: 0.82rem;
  color: var(--muted);
}

.swap-origin {
  overflow-wrap: anywhere;
}

.swap-revert {
  padding: 0.1rem 0.45rem;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  background: var(--chip-bg);
  color: var(--accent-ink);
  font: inherit;
  font-size: 0.78rem;
  font-weight: 640;
  cursor: pointer;
}

.swap-revert:hover:not(:disabled) {
  background: var(--accent-soft);
  border-color: var(--accent);
}

.swap-revert:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 2px;
}

.stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
  margin: 0.75rem 0 0;
}

.stats div {
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--chip-bg);
  transition: background 0.2s, border-color 0.2s;
}

dt {
  font-size: 0.76rem;
  color: var(--muted);
}

dd {
  margin: 0.05rem 0 0;
  font-size: 1.25rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

dd small {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--muted);
}

.set-progress {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 2.75rem;
  margin-top: 0.45rem;
}

.dots {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem;
}

.dot {
  position: relative;
  width: 2.75rem;
  height: 2.75rem;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
}

.dot::after {
  content: '';
  position: absolute;
  inset: 50% auto auto 50%;
  width: 1.1rem;
  height: 1.1rem;
  border: 2px solid var(--border-strong);
  border-radius: 50%;
  background: var(--card-bg);
  transform: translate(-50%, -50%);
  transition: background 0.15s, border-color 0.15s;
}

.dot.filled::after {
  border-color: var(--success);
  background: var(--success);
}

.dot:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: -4px;
  border-radius: 50%;
}

.set-count {
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.done .set-count {
  color: var(--success-dark);
}

.undo-set {
  padding: 0.4rem 0.8rem;
}

.log-set-for-keyboard:focus-visible {
  position: static;
  width: auto;
  height: auto;
  clip: auto;
  padding: 0.4rem 0.8rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--card-bg);
  font: inherit;
}

@media (max-width: 480px) {
  .top {
    gap: 0.5rem;
  }

  .card-body {
    padding: 0.85rem 0.95rem;
  }

  .stats div {
    padding: 0.45rem 0.55rem;
  }

  dd {
    font-size: 1.1rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .exercise-card,
  .swipe-strip,
  .card-body,
  .dot::after {
    transition: none;
  }
}
</style>
