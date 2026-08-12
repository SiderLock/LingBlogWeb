import { computed, ref, watch } from 'vue';
import { defineStore } from 'pinia';

export const useFocusModeStore = defineStore('focusMode', () => {
  const isManualFocusMode = ref(false);
  const isReadingFocusMode = ref(false);
  const suppressReadingFocus = ref(false);
  const isFocusMode = computed(() => isManualFocusMode.value || isReadingFocusMode.value);
  const STORAGE_KEY = 'focus-mode';

  function loadSettings() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved !== null) isManualFocusMode.value = saved === 'true';
    } catch {
      /* localStorage 不可用时静默降级 */
    }
  }

  function applySettings() {
    document.documentElement.setAttribute('data-focus-mode', String(isFocusMode.value));
  }

  function toggleFocusMode() {
    if (isFocusMode.value) {
      exitFocusMode();
      return;
    }
    isManualFocusMode.value = true;
  }

  function exitFocusMode() {
    suppressReadingFocus.value = isReadingFocusMode.value;
    isManualFocusMode.value = false;
    isReadingFocusMode.value = false;
  }

  function setReadingFocusMode(active: boolean) {
    if (!active) {
      isReadingFocusMode.value = false;
      suppressReadingFocus.value = false;
      return;
    }
    if (!suppressReadingFocus.value) {
      isReadingFocusMode.value = true;
    }
  }

  // 只持久化用户主动选择；正文悬停触发的阅读沉浸是临时状态。
  watch(isManualFocusMode, () => {
    try {
      localStorage.setItem(STORAGE_KEY, String(isManualFocusMode.value));
    } catch {
      /* 忽略写入失败 */
    }
  });

  watch(isFocusMode, () => {
    applySettings();
  });

  // 初始化
  loadSettings();
  applySettings();

  return {
    isFocusMode,
    isManualFocusMode,
    isReadingFocusMode,
    toggleFocusMode,
    exitFocusMode,
    setReadingFocusMode,
  };
});
