import { ref, watch } from 'vue';
import { defineStore } from 'pinia';

export const useFocusModeStore = defineStore('focusMode', () => {
  const isFocusMode = ref(false);
  const STORAGE_KEY = 'focus-mode';

  function loadSettings() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved !== null) isFocusMode.value = saved === 'true';
    } catch {
      /* localStorage 不可用时静默降级 */
    }
  }

  function applySettings() {
    document.documentElement.setAttribute('data-focus-mode', String(isFocusMode.value));
  }

  function toggleFocusMode() {
    isFocusMode.value = !isFocusMode.value;
  }

  // 自动持久化 + 应用
  watch(isFocusMode, () => {
    try {
      localStorage.setItem(STORAGE_KEY, String(isFocusMode.value));
    } catch {
      /* 忽略写入失败 */
    }
    applySettings();
  });

  // 初始化
  loadSettings();
  applySettings();

  return { isFocusMode, toggleFocusMode };
});
