<script setup lang="ts">
import Icon from '../icons/Icon.vue'

/**
 * The controls a GridItem shows in edit mode, in its `#edit` slot: remove
 * (on the top-left corner, half outside the cell, so it covers no content),
 * a size button that steps through the allowed sizes (the tap-friendly way
 * on phones) and a resize handle to drag, both bottom-right. Wire
 * `resize-start` to useGridEditor's onResizePointerDown.
 *
 * Pointer-downs on the controls stop there, so they never start a move.
 */
export interface TileEditChromeProps {
  /** Tile name, for the buttons' labels. */
  label: string
  /** More than one allowed size: shows the size button and resize handle. */
  resizable?: boolean
  /** Current size as shown, e.g. "2×1". */
  sizeLabel?: string
}

defineProps<TileEditChromeProps>()

const emit = defineEmits<{
  remove: []
  'cycle-size': []
  'resize-start': [PointerEvent]
}>()
</script>

<template>
  <div class="tile-edit">
    <button
      type="button"
      class="tile-edit__button tile-edit__remove"
      :aria-label="`Remove ${label}`"
      :title="`Remove ${label}`"
      @pointerdown.stop
      @click.stop="emit('remove')"
    >
      <Icon name="minus" />
    </button>

    <template v-if="resizable">
      <button
        type="button"
        class="tile-edit__button tile-edit__size"
        :aria-label="`Change size of ${label}${sizeLabel ? `, now ${sizeLabel}` : ''}`"
        title="Next size"
        @pointerdown.stop
        @click.stop="emit('cycle-size')"
      >
        {{ sizeLabel }}
      </button>

      <span
        class="tile-edit__handle"
        aria-hidden="true"
        title="Drag to resize"
        @pointerdown="emit('resize-start', $event)"
      />
    </template>
  </div>
</template>

<style scoped>
/* Covers the cell without catching pointers; only the controls do. */
.tile-edit {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 1;
}

.tile-edit__button {
  position: absolute;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
  border: 1px solid var(--color-border);
  background-color: var(--color-surface);
  color: var(--color-text-primary);
  box-shadow: 0 1px 3px var(--color-shadow-strong);
  cursor: pointer;
  font: inherit;
  transition: background-color var(--transition-fast);
}

.tile-edit__button:hover {
  background-color: var(--color-surface-hover);
}

.tile-edit__button:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 1px;
}

.tile-edit__remove {
  top: -10px;
  left: -10px;
  width: 28px;
  height: 28px;
  padding: 0;
  background-color: var(--color-status-critical);
  border-color: var(--color-status-critical);
  color: #ffffff;
}

.tile-edit__remove:hover {
  background-color: var(--color-status-critical);
  filter: brightness(1.1);
}

.tile-edit__remove :deep(.icon) {
  width: 18px;
  height: 18px;
}

.tile-edit__size {
  right: 34px;
  bottom: 6px;
  min-width: 36px;
  height: 26px;
  padding: 0 8px;
  font-size: 0.75rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

/* A corner bracket, drawn with borders: no icon in the set fits. */
.tile-edit__handle {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 32px;
  height: 32px;
  pointer-events: auto;
  cursor: nwse-resize;
  touch-action: none;
}

.tile-edit__handle::after {
  content: '';
  position: absolute;
  right: 6px;
  bottom: 6px;
  width: 14px;
  height: 14px;
  border-right: 3px solid var(--color-accent);
  border-bottom: 3px solid var(--color-accent);
}

/* Bigger targets for fingers. */
@media (pointer: coarse) {
  .tile-edit__remove {
    top: -12px;
    left: -12px;
    width: 34px;
    height: 34px;
  }

  .tile-edit__size {
    right: 46px;
    height: 32px;
  }

  .tile-edit__handle {
    width: 44px;
    height: 44px;
  }
}
</style>
