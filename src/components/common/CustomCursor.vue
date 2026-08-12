<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';

const cursorEl = ref<HTMLElement | null>(null);
const state = ref<'default' | 'hover' | 'click' | 'spotlight'>('default');

// 高频坐标用普通变量存储，绕过 Vue 响应式，避免每帧触发 patch
let mouseX = -100;
let mouseY = -100;
let rafId: number | null = null;

function applyTransform() {
  rafId = null;
  if (cursorEl.value) {
    // translate3d 触发 GPU 合成层，避免 layout / paint
    cursorEl.value.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0) translate(-50%, -50%)`;
  }
}

function onMouseMove(e: MouseEvent) {
  mouseX = e.clientX;
  mouseY = e.clientY;

  // rAF 合并：一帧内多次 mousemove 只写一次 DOM
  if (rafId === null) {
    rafId = requestAnimationFrame(applyTransform);
  }

  // 状态检测 — 同步执行但仅在变化时写 ref，避免无谓的 re-render
  const target = e.target as HTMLElement;
  let newState: typeof state.value = 'default';
  if (target.closest('.spotlight-card')) {
    newState = 'spotlight';
  } else if (target.closest('a, button, [role="button"], .bento-card, .capsule, .hero__cta, .sound-toggle, input, textarea')) {
    newState = 'hover';
  }
  if (newState !== state.value) {
    state.value = newState;
  }
}

function onMouseDown() {
  state.value = 'click';
}

function onMouseUp(e: MouseEvent) {
  const target = e.target as HTMLElement;
  if (target.closest('.spotlight-card')) {
    state.value = 'spotlight';
  } else if (target.closest('a, button, [role="button"], .bento-card, .capsule, .hero__cta, .sound-toggle, input, textarea')) {
    state.value = 'hover';
  } else {
    state.value = 'default';
  }
}

onMounted(() => {
  // 移动端（无 hover 能力）彻底静默：跳过所有事件绑定，避免不必要的内存开销
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  document.addEventListener('mousemove', onMouseMove, { passive: true });
  document.addEventListener('mousedown', onMouseDown);
  document.addEventListener('mouseup', onMouseUp);
});

onUnmounted(() => {
  document.removeEventListener('mousemove', onMouseMove);
  document.removeEventListener('mousedown', onMouseDown);
  document.removeEventListener('mouseup', onMouseUp);
  if (rafId !== null) cancelAnimationFrame(rafId);
});
</script>

<template>
  <div
    ref="cursorEl"
    class="cursor"
    :class="`cursor--${state}`"
  ></div>
</template>

<style scoped>
.cursor {
  position: fixed;
  left: 0;
  top: 0;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  pointer-events: none;
  z-index: 10000;
  /* transform 由 JS 通过 rAF 直接写入，初始移出屏幕 */
  transform: translate3d(-100px, -100px, 0) translate(-50%, -50%);
  transition:
    width 0.2s ease,
    height 0.2s ease,
    border-width 0.2s ease,
    background 0.2s ease,
    opacity 0.22s ease;
  display: none;
  /* 微弱白色光晕，确保在复杂背景下可见（box-shadow 性能远高于 filter:drop-shadow） */
  box-shadow: 0 0 3px rgba(255, 255, 255, 0.5);
  will-change: transform, width, height;
}

/* 默认态：实心小点 */
.cursor--default {
  width: 8px;
  height: 8px;
  background: var(--accent);
  border: 1.5px solid transparent;
}

/* 悬浮态：放大为光环 */
.cursor--hover {
  width: 36px;
  height: 36px;
  background: transparent;
  border: 2px solid var(--accent);
  box-shadow: 0 0 12px var(--accent-glow);
}

/* 点击态：收缩 */
.cursor--click {
  width: 5px;
  height: 5px;
  background: var(--accent);
  border: 1.5px solid transparent;
}

/* Spotlight 融合态：缩成极小点，让位于卡片光晕 */
.cursor--spotlight {
  width: 4px;
  height: 4px;
  background: rgba(255, 255, 255, 0.5);
  border: none;
  box-shadow: none;
}

/* 桌面端 */
@media (hover: hover) and (pointer: fine) {
  .cursor {
    display: block;
  }
}
</style>

<style>
/* 全局：桌面端隐藏默认光标 */
@media (hover: hover) and (pointer: fine) {
  *, *::before, *::after {
    cursor: none !important;
  }
}
</style>
