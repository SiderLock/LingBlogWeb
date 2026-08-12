import { onUnmounted, type Ref } from 'vue';
import { storeToRefs } from 'pinia';
import { useFocusModeStore } from '../stores/focusMode';

/**
 * 聚焦模式 — 鼠标停留在内容区 3 秒后触发，
 * 移出后 1 秒恢复。
 *
 * 延迟绑定：文章异步加载，内容渲染后需调用 rebind(selector)。
 */
export function useFocusMode(): {
  isFocused: Ref<boolean>;
  rebind: (selector: string) => void;
} {
  const focusModeStore = useFocusModeStore();
  const { isFocusMode: isFocused } = storeToRefs(focusModeStore);
  let enterTimer: ReturnType<typeof setTimeout> | undefined;
  let leaveTimer: ReturnType<typeof setTimeout> | undefined;
  let currentEl: HTMLElement | null = null;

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
      focusModeStore.setReadingFocusMode(true);
    }, 3000);
  };

  const handleMouseLeave = () => {
    clearEnter();
    if (!focusModeStore.isReadingFocusMode) return;
    leaveTimer = setTimeout(() => {
      focusModeStore.setReadingFocusMode(false);
    }, 1000);
  };

  /**
   * 绑定或重新绑定内容元素。
   * 文章异步加载后调用此方法。
   */
  function rebind(selector: string) {
    if (currentEl) {
      currentEl.removeEventListener('mouseenter', handleMouseEnter);
      currentEl.removeEventListener('mouseleave', handleMouseLeave);
      currentEl = null;
    }
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) return;
    el.addEventListener('mouseenter', handleMouseEnter);
    el.addEventListener('mouseleave', handleMouseLeave);
    currentEl = el;
  }

  onUnmounted(() => {
    clearEnter();
    clearLeave();
    if (currentEl) {
      currentEl.removeEventListener('mouseenter', handleMouseEnter);
      currentEl.removeEventListener('mouseleave', handleMouseLeave);
      currentEl = null;
    }
    focusModeStore.setReadingFocusMode(false);
  });

  return { isFocused, rebind };
}
