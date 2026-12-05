<script setup lang="ts">
/**
 * An on/off switch with its label: a checkbox underneath (role="switch"),
 * so keyboard, forms and screen readers work as usual. The default slot is
 * the label; anything in it (a count, a badge) is part of what's clicked.
 *
 *   <Switch v-model="overclock">Overclock machines</Switch>
 */
export interface SwitchProps {
  disabled?: boolean
}

defineProps<SwitchProps>()
const model = defineModel<boolean>({ default: false })
</script>

<template>
  <label class="switch" :class="{ 'switch--disabled': disabled }">
    <input v-model="model" class="switch__input" type="checkbox" role="switch" :disabled="disabled" />
    <span class="switch__track" aria-hidden="true" />
    <span class="switch__label"><slot /></span>
  </label>
</template>

<style scoped>
.switch {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 28px;
  cursor: pointer;
}

.switch--disabled {
  opacity: 0.55;
  cursor: default;
}

/* Hidden but focusable: the track shows its state and focus. */
.switch__input {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
  margin: 0;
  pointer-events: none;
}

.switch__track {
  position: relative;
  flex: none;
  width: 36px;
  height: 20px;
  background: var(--color-surface-active);
  border: 1px solid var(--color-border);
  transition:
    background-color var(--transition-fast),
    border-color var(--transition-fast);
}

.switch__track::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  background: var(--color-text-secondary);
  transition: transform var(--transition-fast);
}

.switch__input:checked + .switch__track {
  background: var(--color-accent);
  border-color: var(--color-accent);
}

.switch__input:checked + .switch__track::after {
  background: var(--color-text-on-accent);
  transform: translateX(16px);
}

.switch__input:focus-visible + .switch__track {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.switch__label {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

@media (pointer: coarse) {
  .switch {
    min-height: 40px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .switch__track,
  .switch__track::after {
    transition: none;
  }
}
</style>
