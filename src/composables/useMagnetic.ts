import { onBeforeUnmount } from 'vue';
import {
  resolveMagneticPull,
  type MagneticOptions,
} from '../utils/magnetic';

/**
 * 主 CTA 磁吸：指针在按钮附近时按钮轻微朝指针偏移，离开后弹回。
 * 只写 --mag-x / --mag-y（CSS 的 translate 消费），与 hover 的 transform、
 * 按压的 scale 正交。性能口径与 CustomCursor / useSpotlight 一致：
 * 事件只记坐标，rAF 合并为每帧一次 CSS 变量写入。
 *
 * 用法（模板侧，可挂到多个元素）：
 *   @pointermove="(e) => magnetic.track(e, e.currentTarget as HTMLElement)"
 *   @pointerleave="(e) => magnetic.reset(e.currentTarget as HTMLElement)"
 */

export function useMagnetic(options: MagneticOptions = {}) {
  const pending = new Map<HTMLElement, { x: number; y: number }>();
  const touched = new Set<HTMLElement>();
  let flushFrame = 0;

  function magneticEnabled(): boolean {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function clearEl(el: HTMLElement) {
    el.style.removeProperty('--mag-x');
    el.style.removeProperty('--mag-y');
    touched.delete(el);
    pending.delete(el);
  }

  function flush() {
    flushFrame = 0;
    for (const [el, pull] of pending) {
      el.style.setProperty('--mag-x', `${pull.x.toFixed(2)}px`);
      el.style.setProperty('--mag-y', `${pull.y.toFixed(2)}px`);
      touched.add(el);
    }
    pending.clear();
  }

  function schedule() {
    if (flushFrame) return;
    flushFrame = window.requestAnimationFrame(flush);
  }

  function track(event: PointerEvent, el: HTMLElement) {
    if (!magneticEnabled()) return;
    const pull = resolveMagneticPull(event.clientX, event.clientY, el.getBoundingClientRect(), options);
    pending.set(el, { x: pull.x, y: pull.y });
    schedule();
  }

  function reset(el: HTMLElement) {
    if (flushFrame && pending.has(el)) {
      // 本帧还未写入：直接丢掉，避免 leave 后又写回拉扯
      pending.delete(el);
      return;
    }
    clearEl(el);
  }

  onBeforeUnmount(() => {
    if (flushFrame) {
      window.cancelAnimationFrame(flushFrame);
      flushFrame = 0;
    }
    pending.clear();
    for (const el of touched) {
      el.style.removeProperty('--mag-x');
      el.style.removeProperty('--mag-y');
    }
    touched.clear();
  });

  return { track, reset };
}
