<script setup lang="ts">
import { computed } from 'vue';
import { Eye, EyeOff } from '@lucide/vue';
import { useFocusModeStore } from '../../stores/focusMode';

withDefaults(defineProps<{ compact?: boolean }>(), {
  compact: false,
});

const focusModeStore = useFocusModeStore();
const isFocusMode = computed(() => focusModeStore.isFocusMode);
const controlLabel = computed(() => isFocusMode.value ? '退出沉浸' : '沉浸阅读');
const controlHint = computed(() => isFocusMode.value
  ? '退出沉浸阅读（也可按 Esc）'
  : '弱化页面装饰，专注阅读内容');

function handleToggle() {
  focusModeStore.toggleFocusMode();
}

</script>

<template>
  <button
    class="focus-mode-toggle"
    :class="{
      'focus-mode-toggle--active': isFocusMode,
      'focus-mode-toggle--compact': compact,
    }"
    :title="controlHint"
    :aria-label="controlHint"
    :aria-pressed="isFocusMode"
    @click="handleToggle"
  >
    <Transition name="focus-icon" mode="out-in">
      <EyeOff v-if="isFocusMode" key="focused" :size="17" />
      <Eye v-else key="normal" :size="17" />
    </Transition>
    <span v-if="!compact" class="focus-mode-toggle__label">{{ controlLabel }}</span>
  </button>
</template>

<style scoped>
.focus-mode-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-width: 44px;
  min-height: 44px;
  padding: 0 11px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  font: inherit;
  transition:
    color 0.25s ease,
    background-color 0.25s ease,
    box-shadow 0.3s var(--ease-out-expo),
    transform 0.3s var(--ease-out-expo);
}

.focus-mode-toggle:hover {
  background: var(--bg-glass);
  color: var(--text-main);
}

.focus-mode-toggle--active {
  background: color-mix(in srgb, var(--color-primary) 13%, transparent);
  color: var(--color-primary);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-primary) 18%, transparent);
}

.focus-mode-toggle--active:hover {
  background: color-mix(in srgb, var(--color-primary) 22%, transparent);
}

.focus-mode-toggle:active {
  transform: scale(0.96);
}

.focus-mode-toggle--compact {
  width: 44px;
  height: 44px;
  padding: 0;
  border-radius: var(--radius-full, 9999px);
}

.focus-mode-toggle__label {
  white-space: nowrap;
  font-family: var(--font-family-mono);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.focus-icon-enter-active,
.focus-icon-leave-active {
  transition: opacity 0.18s ease, transform 0.22s var(--ease-out-expo);
}

.focus-icon-enter-from {
  opacity: 0;
  transform: scale(0.72) rotate(-12deg);
}

.focus-icon-leave-to {
  opacity: 0;
  transform: scale(0.72) rotate(12deg);
}
</style>
