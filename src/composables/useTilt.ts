import { onBeforeUnmount } from 'vue';
import {
  formatTiltParallax,
  formatTiltRotate,
  resolveTiltSample,
  type TiltOptions,
} from '../utils/tilt';

interface PendingTilt {
  rx: string;
  ry: string;
  px: string;
  py: string;
  cover: HTMLElement | null;
}

/**
 * 卡片 2.5D 倾斜 + 封面视差。
 * 只写 --tilt-rx/--tilt-ry（外壳 rotate）与 --parallax-x/--parallax-y（封面 translate），
 * 与卡片本体的 hover transform、press scale、magnetic translate 正交。
 * 性能口径与 useMagnetic / useSpotlight 一致：事件只记坐标，rAF 合并写入。
 *
 * 用法：
 *   外壳: @pointermove="(e) => tilt.track(e, e.currentTarget as HTMLElement)"
 *         @pointerleave="(e) => tilt.reset(e.currentTarget as HTMLElement)"
 *   封面标 data-tilt-parallax，由外壳内自动查找。
 */

export function useTilt(options: TiltOptions = {}) {
  const pending = new Map<HTMLElement, PendingTilt>();
  const touched = new Set<HTMLElement>();
  let flushFrame = 0;

  function enabled(): boolean {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function findCover(shell: HTMLElement): HTMLElement | null {
    return shell.querySelector<HTMLElement>('[data-tilt-parallax]');
  }

  function clearEl(shell: HTMLElement, cover: HTMLElement | null) {
    shell.style.removeProperty('--tilt-rx');
    shell.style.removeProperty('--tilt-ry');
    const target = cover ?? findCover(shell);
    if (target) {
      target.style.removeProperty('--parallax-x');
      target.style.removeProperty('--parallax-y');
    }
    pending.delete(shell);
    touched.delete(shell);
  }

  function flush() {
    flushFrame = 0;
    for (const [shell, item] of pending) {
      shell.style.setProperty('--tilt-rx', item.rx);
      shell.style.setProperty('--tilt-ry', item.ry);
      if (item.cover) {
        item.cover.style.setProperty('--parallax-x', item.px);
        item.cover.style.setProperty('--parallax-y', item.py);
      }
      touched.add(shell);
    }
    pending.clear();
  }

  function schedule() {
    if (flushFrame) return;
    flushFrame = window.requestAnimationFrame(flush);
  }

  function track(event: PointerEvent, shell: HTMLElement) {
    if (!enabled()) return;
    const sample = resolveTiltSample(event.clientX, event.clientY, shell.getBoundingClientRect(), options);
    const rotate = formatTiltRotate(sample);
    const parallax = formatTiltParallax(sample);
    pending.set(shell, {
      rx: rotate.rx,
      ry: rotate.ry,
      px: parallax.x,
      py: parallax.y,
      cover: findCover(shell),
    });
    schedule();
  }

  function reset(shell: HTMLElement) {
    if (flushFrame && pending.has(shell)) {
      pending.delete(shell);
      return;
    }
    clearEl(shell, null);
  }

  onBeforeUnmount(() => {
    if (flushFrame) {
      window.cancelAnimationFrame(flushFrame);
      flushFrame = 0;
    }
    pending.clear();
    for (const shell of touched) {
      clearEl(shell, null);
    }
    touched.clear();
  });

  return { track, reset };
}
