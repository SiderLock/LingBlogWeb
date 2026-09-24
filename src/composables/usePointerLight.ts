import { onBeforeUnmount, onMounted, readonly, ref } from 'vue';
import { useMotionLifecycle } from './useMotionLifecycle';

/**
 * 全局指针光点：把光标当作唯一光源，写入视口坐标 CSS 变量
 * `--lx` / `--ly`（px）与 `--light-on`（0|1）。
 *
 * 水印、卡片表面共用同一光源——光打在半透卡上，底下的水印接光并回亮。
 * 高频 mousemove 只记坐标，rAF 合并后直写 documentElement，不进 Vue 渲染图。
 */

const lx = ref('50%');
const ly = ref('45%');
const active = ref(false);

let rafId = 0;
let bound = false;
let pendingX = 0;
let pendingY = 0;
let hasPending = false;

function flush() {
  rafId = 0;
  if (!hasPending) return;
  hasPending = false;
  const root = document.documentElement;
  root.style.setProperty('--lx', `${pendingX}px`);
  root.style.setProperty('--ly', `${pendingY}px`);
  root.style.setProperty('--light-on', '1');
  lx.value = `${pendingX}px`;
  ly.value = `${pendingY}px`;
  active.value = true;
}

function onPointerMove(event: PointerEvent) {
  if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
  pendingX = event.clientX;
  pendingY = event.clientY;
  hasPending = true;
  if (rafId === 0) rafId = requestAnimationFrame(flush);
}

function onPointerLeave() {
  const root = document.documentElement;
  root.style.setProperty('--light-on', '0');
  active.value = false;
}

export function useGlobalPointerLight() {
  const lifecycle = useMotionLifecycle();
  lifecycle.start();

  function unbind() {
    if (!bound) return;
    bound = false;
    window.removeEventListener('pointermove', onPointerMove, { passive: true } as EventListenerOptions);
    document.removeEventListener('pointerleave', onPointerLeave);
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    hasPending = false;
  }

  function bind() {
    if (bound) return;
    if (lifecycle.reducedMotion.value || !lifecycle.documentVisible.value) return;
    bound = true;
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);
  }

  onMounted(() => {
    if (lifecycle.reducedMotion.value) return;
    bind();
  });

  lifecycle.registerCleanup(unbind);

  onBeforeUnmount(unbind);

  return {
    lx: readonly(lx),
    ly: readonly(ly),
    active: readonly(active),
  };
}
