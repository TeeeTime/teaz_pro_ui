<script setup lang="ts">
import { computed } from 'vue'

export interface GridItemProps {
  /** Columns this cell spans. */
  colSpan?: number
  /** Rows this cell spans. */
  rowSpan?: number
  /** Renders as a focusable, clickable surface (button semantics). */
  clickable?: boolean
  /** Disables interaction and dims the cell. */
  disabled?: boolean
  ariaLabel?: string
  /**
   * Columns this cell spans in GridLayout's phone grid (with `phone` on, on
   * containers up to 640px). Unset: the full width.
   */
  phoneColSpan?: number
  /**
   * Rows this cell spans in the phone grid, or 'auto' (the default): one
   * row that grows to fit the content.
   */
  phoneRowSpan?: number | 'auto'
  /** Position in the phone grid (CSS `order`), so phones can list cells in another order. */
  phoneOrder?: number
  /**
   * Columns / rows on containers up to 1024px wide (3 columns at most), above
   * phone mode. Unset: `colSpan` / `rowSpan` — which for a span wider than the
   * grid makes CSS add implicit columns, so set it for anything over 3 wide.
   */
  tabletColSpan?: number
  tabletRowSpan?: number
  /**
   * Edit mode (a grid editor, see useGridEditor): the content becomes inert
   * (no clicks, pagers or focus inside it), the cell itself is focusable and
   * not clickable, and it wiggles gently while it waits to be moved.
   */
  editing?: boolean
  /** The cell is being dragged: it stays in the grid as a placeholder for where it will land. */
  placeholder?: boolean
}

const props = withDefaults(defineProps<GridItemProps>(), {
  colSpan: 1,
  rowSpan: 1,
  clickable: false,
  disabled: false,
  phoneRowSpan: 'auto',
  editing: false,
  placeholder: false,
})

const emit = defineEmits<{
  click: [MouseEvent | KeyboardEvent]
}>()

/*
 * Placement through custom properties rather than grid-column/grid-row
 * inline: inline styles would beat GridLayout's phone grid rule, which
 * switches to the --grid-item-phone-* values on narrow containers.
 */
const phoneAuto = computed(() => props.phoneRowSpan === 'auto')
const style = computed(() => ({
  '--grid-item-col': `span ${props.colSpan}`,
  '--grid-item-row': `span ${props.rowSpan}`,
  '--grid-item-phone-col': props.phoneColSpan ? `span ${props.phoneColSpan}` : '1 / -1',
  '--grid-item-phone-row': phoneAuto.value ? 'auto' : `span ${props.phoneRowSpan}`,
  '--grid-item-phone-order': props.phoneOrder ?? 0,
  '--grid-item-tablet-col': `span ${props.tabletColSpan ?? props.colSpan}`,
  '--grid-item-tablet-row': `span ${props.tabletRowSpan ?? props.rowSpan}`,
  // Smaller for bigger cells, so every cell's edges travel about the same (well under a pixel).
  '--grid-item-wiggle': `${(0.18 / Math.max(props.colSpan, props.rowSpan)).toFixed(3)}deg`,
}))
const interactive = computed(() => props.clickable && !props.editing)
/*
 * No aspect-ratio here. It used to be set to `colSpan / rowSpan` as a
 * fallback for the one frame before GridLayout's old JS measurement ran —
 * that gap no longer exists (GridLayout now sizes everything synchronously
 * via CSS, nothing async to bridge). Worse, it turned out not to be inert
 * once the grid area is definite-sized in both axes as I'd assumed:
 * aspect-ratio still measurably skews a stretched grid item's size
 * whenever colSpan !== rowSpan (verified — a 2x1 item rendered 16px too
 * narrow, a 1x2 item 8px too wide, while every colSpan===rowSpan item,
 * where the ratio is 1:1 and so happens to match what stretch alone would
 * produce anyway, looked fine and masked the bug). Plain `span N` on both
 * axes into GridLayout's fixed-size tracks is sufficient and exact on its
 * own — default stretch alignment just fills the grid area.
 */

function handleClick(event: MouseEvent | KeyboardEvent) {
  if (props.disabled || props.editing) return
  emit('click', event)
}
</script>

<template>
  <div
    class="grid-item"
    :class="{
      'grid-item--clickable': interactive,
      'grid-item--disabled': disabled,
      'grid-item--phone-auto': phoneAuto,
      'grid-item--editing': editing,
      'grid-item--placeholder': placeholder,
    }"
    :style="style"
    :role="interactive ? 'button' : editing ? 'group' : undefined"
    :tabindex="(interactive && !disabled) || editing ? 0 : undefined"
    :aria-disabled="disabled || undefined"
    :aria-label="ariaLabel"
    @click="handleClick"
    @keydown.enter="handleClick"
    @keydown.space.prevent="!editing && handleClick($event)"
  >
    <!-- display: contents, so the wrapper changes nothing about the layout; inert still covers its subtree. -->
    <div class="grid-item__content" :inert="editing || undefined">
      <slot />
    </div>
    <slot v-if="editing" name="edit" />
  </div>
</template>

<style scoped>
.grid-item {
  grid-column: var(--grid-item-col);
  grid-row: var(--grid-item-row);
  display: flex;
  min-width: 0;
  min-height: 0;
  background-color: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  box-shadow: 0 1px 2px var(--color-shadow);
  color: var(--color-text-primary);
  overflow: hidden;
  transition:
    background-color var(--transition-fast),
    border-color var(--transition-fast),
    box-shadow var(--transition-fast),
    opacity var(--transition-fast);
}

.grid-item--clickable {
  cursor: pointer;
}

.grid-item--clickable:hover {
  background-color: var(--color-surface-hover);
  box-shadow: 0 4px 12px var(--color-shadow-strong);
}

.grid-item--clickable:active {
  background-color: var(--color-surface-active);
}

.grid-item--clickable:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.grid-item--disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.grid-item__content {
  display: contents;
}

/*
 * The wiggle uses the individual `rotate` property, not `transform`: moving
 * cells are animated with an inline `transform` (TransitionGroup's FLIP), and
 * an animation on `transform` would override it.
 */
/* Visible overflow, so the remove button can sit on the corner; tile contents fit their cell anyway. */
.grid-item--editing {
  position: relative;
  overflow: visible;
  cursor: grab;
  touch-action: manipulation;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  animation: grid-item-wiggle 0.9s ease-in-out infinite alternate;
}

.grid-item--editing:nth-child(2n) {
  animation-delay: -0.45s;
  animation-duration: 0.8s;
}

.grid-item--editing:nth-child(3n) {
  animation-delay: -0.2s;
  animation-duration: 1s;
}

.grid-item--editing:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.grid-item--placeholder {
  animation: none;
  background-color: transparent;
  border: 2px dashed var(--color-accent);
  box-shadow: none;
}

.grid-item--placeholder > * {
  visibility: hidden;
}

@keyframes grid-item-wiggle {
  from {
    rotate: calc(-1 * var(--grid-item-wiggle, 0.18deg));
  }
  to {
    rotate: var(--grid-item-wiggle, 0.18deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .grid-item--editing {
    animation: none;
  }
}
</style>
