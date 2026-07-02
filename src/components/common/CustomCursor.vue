<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';

const x = ref(-100);
const y = ref(-100);
const state = ref<'default' | 'hover' | 'click' | 'spotlight'>('default');

function onMouseMove(e: MouseEvent) {
  x.value = e.clientX;
  y.value = e.clientY;

  const target = e.target as HTMLElement;
  // Spotlight-card 优先：缩小光标让位于卡片光晕
  if (target.closest('.spotlight-card')) {
    state.value = 'spotlight';
  } else if (target.closest('a, button, [role="button"], .bento-card, .capsule, .hero__cta, .sound-toggle, input, textarea')) {
    state.value = 'hover';
  } else {
    state.value = 'default';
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
  document.addEventListener('mousemove', onMouseMove, { passive: true });
  document.addEventListener('mousedown', onMouseDown);
  document.addEventListener('mouseup', onMouseUp);
});

onUnmounted(() => {
  document.removeEventListener('mousemove', onMouseMove);
  document.removeEventListener('mousedown', onMouseDown);
  document.removeEventListener('mouseup', onMouseUp);
});
</script>

<template>
  <div
    class="cursor"
    :class="`cursor--${state}`"
    :style="{ left: `${x}px`, top: `${y}px` }"
  ></div>
</template>

<style scoped>
.cursor {
  position: fixed;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  pointer-events: none;
  z-index: 10000;
  transform: translate(-50%, -50%);
  transition: width 0.2s ease, height 0.2s ease, border-width 0.2s ease, background 0.2s ease;
  display: none;
  /* 微弱白色投影，确保在复杂背景下可见 */
  filter: drop-shadow(0 0 1.5px rgba(255, 255, 255, 0.5));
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
  filter: none;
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
