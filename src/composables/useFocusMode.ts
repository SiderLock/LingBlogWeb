import { onMounted, onUnmounted, ref, type Ref } from 'vue';

/**
 * 聚焦模式 — 鼠标停留在内容区 3 秒后触发，
 * 移出后 1 秒恢复。
 *
 * @param contentSelector 文章内容选择器
 */
export function useFocusMode(contentSelector: string): {
  isFocused: Ref<boolean>;
} {
  const isFocused = ref(false);
  let enterTimer: ReturnType<typeof setTimeout> | undefined;
  let leaveTimer: ReturnType<typeof setTimeout> | undefined;

  const clearEnter = () => {
    if (enterTimer) {
      clearTimeout(enterTimer);
      enterTimer = undefined;
    }
  };

  const clearLeave = () => {
    if (leaveTimer) {
      clearTimeout(leaveTimer);
      leaveTimer = undefined;
    }
  };

  const handleMouseEnter = () => {
    clearLeave();
    if (isFocused.value) return;
    enterTimer = setTimeout(() => {
      isFocused.value = true;
      document.body.classList.add('focus-mode');
    }, 3000);
  };

  const handleMouseLeave = () => {
    clearEnter();
    if (!isFocused.value) return;
    leaveTimer = setTimeout(() => {
      isFocused.value = false;
      document.body.classList.remove('focus-mode');
    }, 1000);
  };

  onMounted(() => {
    const el = document.querySelector<HTMLElement>(contentSelector);
    if (!el) return;
    el.addEventListener('mouseenter', handleMouseEnter);
    el.addEventListener('mouseleave', handleMouseLeave);
  });

  onUnmounted(() => {
    clearEnter();
    clearLeave();
    const el = document.querySelector<HTMLElement>(contentSelector);
    el?.removeEventListener('mouseenter', handleMouseEnter);
    el?.removeEventListener('mouseleave', handleMouseLeave);
    document.body.classList.remove('focus-mode');
  });

  return { isFocused };
}
