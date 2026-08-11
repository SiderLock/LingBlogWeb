<script setup lang="ts">
import { computed } from 'vue';
import Eye from 'lucide-vue-next/dist/esm/icons/eye.js';
import EyeOff from 'lucide-vue-next/dist/esm/icons/eye-off.js';
import { useFocusModeStore } from '../../stores/focusMode';

const focusModeStore = useFocusModeStore();
const isFocusMode = computed(() => focusModeStore.isFocusMode);

function handleToggle() {
  focusModeStore.toggleFocusMode();
}
</script>

<template>
  <button
    class="focus-mode-toggle"
    :class="{ 'focus-mode-toggle--active': isFocusMode }"
    :title="isFocusMode ? '退出专注模式' : '进入专注模式'"
    :aria-label="isFocusMode ? '退出专注模式' : '进入专注模式'"
    :aria-pressed="isFocusMode"
    @click="handleToggle"
  >
    <EyeOff v-if="isFocusMode" :size="18" />
    <Eye v-else :size="18" />
  </button>
</template>

<style scoped>
.focus-mode-toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  transition: all 0.3s ease;
}

.focus-mode-toggle:hover {
  background: var(--bg-glass);
  color: var(--text-main);
}

.focus-mode-toggle--active {
  background: rgba(245, 158, 66, 0.15);
  color: rgba(245, 158, 66, 1);
}

.focus-mode-toggle--active:hover {
  background: rgba(245, 158, 66, 0.25);
}
</style>
