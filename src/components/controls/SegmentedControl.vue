<script setup lang="ts" generic="T extends string | number">
/**
 * A choice of a few views or ranges, side by side ("Day | Week | Month").
 * Buttons with aria-pressed in a labelled group.
 *
 *   <SegmentedControl v-model="mode" label="View" :options="[{ value: 'day', label: 'Day' }, ...]" />
 */
export interface SegmentedOption<V extends string | number = string> {
  value: V
  label: string
}

export interface SegmentedControlProps<V extends string | number = string> {
  options: SegmentedOption<V>[]
  /** Names the group for screen readers ("View", "Weeks shown"). */
  label: string
}

defineProps<SegmentedControlProps<T>>()
const model = defineModel<T>({ required: true })
</script>

<template>
  <div class="segmented" role="group" :aria-label="label">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      class="segmented__option"
      :class="{ 'segmented__option--active': model === option.value }"
      :aria-pressed="model === option.value"
      @click="model = option.value"
    >
      {{ option.label }}
    </button>
  </div>
</template>

<style scoped>
.segmented {
  display: inline-flex;
  max-width: 100%;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
}

.segmented__option {
  padding: 7px 14px;
  font: inherit;
  font-size: 0.85rem;
  white-space: nowrap;
  color: var(--color-text-secondary);
  background: var(--color-surface);
  border: none;
  cursor: pointer;
}

.segmented__option + .segmented__option {
  border-left: 1px solid var(--color-border);
}

.segmented__option:hover {
  background: var(--color-surface-hover);
}

.segmented__option:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}

.segmented__option--active {
  font-weight: 600;
  color: var(--color-text-primary);
  background: var(--color-surface-active);
}

@media (pointer: coarse) {
  .segmented__option {
    min-height: 40px;
  }
}
</style>
