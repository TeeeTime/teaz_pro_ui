<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import Icon from '../icons/Icon.vue'

/**
 * A panel over the page: a drawer from the right on wide screens, a sheet
 * from the bottom on phones. Closes on Escape, on the close button and on
 * the backdrop; focus moves into it when it opens and back when it closes.
 */
export interface SheetProps {
  open: boolean
  title: string
}

const props = defineProps<SheetProps>()
const emit = defineEmits<{ close: [] }>()

const panel = ref<HTMLElement | null>(null)
let returnFocus: HTMLElement | null = null

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.stopPropagation()
    emit('close')
  }
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      returnFocus = document.activeElement as HTMLElement | null
      window.addEventListener('keydown', onKeydown, true)
      await nextTick()
      panel.value?.focus()
    } else {
      window.removeEventListener('keydown', onKeydown, true)
      returnFocus?.focus?.()
      returnFocus = null
    }
  },
)

onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown, true))
</script>

<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div v-if="open" class="sheet">
        <div class="sheet__backdrop" @click="emit('close')" />
        <section ref="panel" class="sheet__panel" role="dialog" aria-modal="true" :aria-label="title" tabindex="-1">
          <header class="sheet__header">
            <h2 class="sheet__title">{{ title }}</h2>
            <button type="button" class="sheet__close" aria-label="Close" @click="emit('close')">
              <Icon name="x" />
            </button>
          </header>
          <div class="sheet__body">
            <slot />
          </div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.sheet {
  position: fixed;
  inset: 0;
  z-index: 900;
  /* It covers the screen, so it's the container the phone layout below asks about. */
  container-type: size;
}

.sheet__backdrop {
  position: absolute;
  inset: 0;
  background-color: var(--color-backdrop);
}

.sheet__panel {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  width: min(420px, 100%);
  background-color: var(--color-bg);
  border-left: 1px solid var(--color-border);
  box-shadow: -8px 0 32px var(--color-shadow-strong);
  outline: none;
}

.sheet__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--color-border);
}

.sheet__title {
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--color-text-primary);
}

.sheet__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid transparent;
  background: none;
  color: var(--color-text-secondary);
  cursor: pointer;
}

.sheet__close:hover {
  background-color: var(--color-surface-hover);
  color: var(--color-text-primary);
}

.sheet__close:focus-visible {
  outline: 2px solid var(--color-accent);
}

.sheet__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 16px 20px 24px;
}

.sheet-enter-active,
.sheet-leave-active {
  transition: opacity var(--transition-medium);
}

.sheet-enter-active .sheet__panel,
.sheet-leave-active .sheet__panel {
  transition: transform var(--transition-medium);
}

.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;
}

.sheet-enter-from .sheet__panel,
.sheet-leave-to .sheet__panel {
  transform: translateX(32px);
}

/* Phones: a sheet from the bottom, most of the screen tall. */
@container (max-width: 688px) {
  .sheet__panel {
    top: auto;
    left: 0;
    width: 100%;
    max-height: 85cqh;
    padding-bottom: env(safe-area-inset-bottom);
    border-left: none;
    border-top: 1px solid var(--color-border);
    box-shadow: 0 -8px 32px var(--color-shadow-strong);
  }

  .sheet-enter-from .sheet__panel,
  .sheet-leave-to .sheet__panel {
    transform: translateY(48px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .sheet-enter-active .sheet__panel,
  .sheet-leave-active .sheet__panel {
    transition: none;
  }
}
</style>
