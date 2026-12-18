<script setup lang="ts">
import markUrl from '@/assets/gym-pad-mark.png'

defineProps<{
  size?: 'sm' | 'md'
}>()
</script>

<template>
  <span class="brand-mark" :class="size ?? 'md'">
    <img :src="markUrl" alt="" width="32" height="32" class="brand-glyph" aria-hidden="true" />
    <span class="brand-word">GymPad</span>
  </span>
</template>

<style scoped>
.brand-mark {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--text);
  font-family: "Figtree", system-ui, sans-serif;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1;
}

.brand-mark.sm {
  font-size: 1.15rem;
}

.brand-mark.md {
  font-size: 1.35rem;
}

.brand-glyph {
  display: block;
  width: 1.85rem;
  height: 1.85rem;
  object-fit: contain;
  flex-shrink: 0;
}

.brand-mark.sm .brand-glyph {
  width: 1.55rem;
  height: 1.55rem;
}
</style>
