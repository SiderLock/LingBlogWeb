import { onUnmounted, type Ref } from 'vue';
import { storeToRefs } from 'pinia';
import { useFocusModeStore } from '../stores/focusMode';

/**
 * 聚焦模式 — 鼠标停留在内容区 3 秒后触发，
 * 移出后 1 秒恢复。
 *
 * 延迟绑定：文章异步加载，内容渲染后需调用 rebind(selector)。
 *
 * 滚动豁免：滚轮/触摸滚动期间鼠标往往静止悬停在正文上，若照常计时，
 * 用户"边滑边读"时顶栏会在 3 秒后突然隐没（被误认为顶栏跟着滚走了）。
 * 因此悬停期间的滚动活动会重置进入倒计时——只有真正停下来阅读才沉浸。
 */
const FOCUS_ENTER_DELAY_MS = 3000;
const FOCUS_LEAVE_DELAY_MS = 1000;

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
    }, FOCUS_ENTER_DELAY_MS);
  };

  // 滚轮/触摸滚动 = 正在主动浏览：重置悬停进入倒计时（仅当倒计时还在走时）。
  const handleReadActivity = () => {
    if (currentEl === null || enterTimer === undefined) return;
    clearEnter();
    enterTimer = setTimeout(() => {
      focusModeStore.setReadingFocusMode(true);
    }, FOCUS_ENTER_DELAY_MS);
  };

  const handleMouseLeave = () => {
    clearEnter();
    if (!focusModeStore.isReadingFocusMode) return;
    leaveTimer = setTimeout(() => {
      focusModeStore.setReadingFocusMode(false);
    }, FOCUS_LEAVE_DELAY_MS);
  };

  /** 解绑当前元素与文档级活动监听。 */
  function unbindCurrent() {
    if (!currentEl) return;
    currentEl.removeEventListener('mouseenter', handleMouseEnter);
    currentEl.removeEventListener('mouseleave', handleMouseLeave);
    document.removeEventListener('wheel', handleReadActivity);
    document.removeEventListener('touchmove', handleReadActivity);
    currentEl = null;
  }

  /**
   * 绑定或重新绑定内容元素。
   * 文章异步加载后调用此方法。
   */
  function rebind(selector: string) {
    unbindCurrent();
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) return;
    el.addEventListener('mouseenter', handleMouseEnter);
    el.addEventListener('mouseleave', handleMouseLeave);
    document.addEventListener('wheel', handleReadActivity, { passive: true });
    document.addEventListener('touchmove', handleReadActivity, { passive: true });
    currentEl = el;
  }

  onUnmounted(() => {
    clearEnter();
    clearLeave();
    unbindCurrent();
    focusModeStore.setReadingFocusMode(false);
  });

  return { isFocused, rebind };
}
