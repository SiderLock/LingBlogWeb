import { watch } from 'vue';
import { useMotionLifecycle } from './useMotionLifecycle';

// ============ 光标跟随投影（聚光灯）共享坐标追踪 ============
// 性能原则与 CustomCursor 一致：
// 1. mousemove 只记坐标，requestAnimationFrame 合并为每帧一次 CSS 变量写入，
//    高刷鼠标（120Hz+ 轮询）下不再逐事件写样式；
// 2. 元素矩形按代数缓存：滚动/resize 只递增代数，下一帧才重新
//    getBoundingClientRect，且读取发生在本帧样式写入之前，避免读写交错
//    造成的强制布局抖动；
// 3. 显隐完全交给 .spotlight-card:hover 的 CSS 规则，JS 不写 opacity，
//    行内残留问题天然自愈（元素被翻页移走时 mouseleave 不会触发）。

interface CachedRect {
  rect: DOMRect;
  generation: number;
}

const rectCache = new WeakMap<HTMLElement, CachedRect>();
const pendingWrites = new Map<HTMLElement, { x: number; y: number }>();
let layoutGeneration = 0;
let flushFrame: number | null = null;
let globalListenersBound = false;
let reducedMotionQuery: MediaQueryList | null = null;

function invalidateLayout() {
  layoutGeneration += 1;
}

function ensureGlobalListeners() {
  if (globalListenersBound || typeof window === 'undefined') return;
  globalListenersBound = true;
  // capture：页面任何容器的滚动都视为布局失效；passive：不阻塞滚动
  window.addEventListener('scroll', invalidateLayout, { passive: true, capture: true });
  window.addEventListener('resize', invalidateLayout);
  reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
}

function getRect(el: HTMLElement): DOMRect {
  const cached = rectCache.get(el);
  if (cached && cached.generation === layoutGeneration) return cached.rect;
  const rect = el.getBoundingClientRect();
  rectCache.set(el, { rect, generation: layoutGeneration });
  return rect;
}

function flushPendingWrites() {
  flushFrame = null;
  for (const [el, pos] of pendingWrites) {
    el.style.setProperty('--mouse-x', `${pos.x.toFixed(2)}%`);
    el.style.setProperty('--mouse-y', `${pos.y.toFixed(2)}%`);
  }
  pendingWrites.clear();
}

/**
 * 光标跟随投影的坐标写入：在 mousemove 高频事件中调用，
 * 内部按帧合并后直接写元素的 --mouse-x / --mouse-y（百分比）。
 */
export function trackSpotlightMove(event: MouseEvent, el: HTMLElement) {
  ensureGlobalListeners();
  if (reducedMotionQuery?.matches) return;
  const rect = getRect(el);
  if (rect.width <= 0 || rect.height <= 0) return;
  pendingWrites.set(el, {
    x: ((event.clientX - rect.left) / rect.width) * 100,
    y: ((event.clientY - rect.top) / rect.height) * 100,
  });
  if (flushFrame === null) {
    flushFrame = window.requestAnimationFrame(flushPendingWrites);
  }
}

/** 取消某元素待写入的坐标（元素被重置或离开时调用，防止迟到的样式写入） */
export function cancelSpotlight(el: HTMLElement) {
  pendingWrites.delete(el);
}

// ============ 单卡片聚光灯组合式函数 ============

export function useSpotlight() {
  const lifecycle = useMotionLifecycle();
  lifecycle.start();
  let leaveTimer: number | null = null;
  let activeElement: HTMLElement | null = null;

  function resetSpotlight() {
    if (leaveTimer !== null) {
      window.clearTimeout(leaveTimer);
      leaveTimer = null;
    }
    if (activeElement) {
      cancelSpotlight(activeElement);
      // 移除行内属性而非写 0：把显隐交还给 .spotlight-card:hover 的 CSS 规则，
      // 避免行内 opacity 残留压住后续 hover
      activeElement.style.removeProperty('--spotlight-opacity');
      activeElement = null;
    }
  }

  function onMouseMove(e: MouseEvent, el: HTMLElement) {
    if (!lifecycle.documentVisible.value || lifecycle.reducedMotion.value) return;
    if (activeElement && activeElement !== el) {
      cancelSpotlight(activeElement);
      activeElement.style.removeProperty('--spotlight-opacity');
    }
    activeElement = el;

    // 取消待定的 leave 事件
    if (leaveTimer !== null) {
      window.clearTimeout(leaveTimer);
      leaveTimer = null;
    }
    trackSpotlightMove(e, el);
  }

  function onMouseEnter() {
    if (!lifecycle.documentVisible.value || lifecycle.reducedMotion.value) return;
    if (leaveTimer !== null) {
      window.clearTimeout(leaveTimer);
      leaveTimer = null;
    }
  }

  function onMouseLeave() {
    if (!lifecycle.documentVisible.value || lifecycle.reducedMotion.value) {
      resetSpotlight();
      return;
    }
    if (leaveTimer !== null) window.clearTimeout(leaveTimer);
    // 延迟 150ms 检查，滚动时 mouseleave 会很快被 mouseenter 取消
    leaveTimer = window.setTimeout(() => {
      leaveTimer = null;
      resetSpotlight();
    }, 150);
  }

  watch([lifecycle.documentVisible, lifecycle.reducedMotion], ([visible, reduced]) => {
    if (!visible || reduced) resetSpotlight();
  });

  lifecycle.registerCleanup(resetSpotlight);

  return {
    onMouseMove,
    onMouseEnter,
    onMouseLeave,
  };
}
