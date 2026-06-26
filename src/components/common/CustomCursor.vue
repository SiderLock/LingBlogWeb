<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';

// 内点：即时跟随，无延迟
const dotX = ref(0);
const dotY = ref(0);

// 外环：平滑跟随，有轻微延迟感
const ringX = ref(0);
const ringY = ref(0);

const state = ref<'default' | 'card' | 'text' | 'click'>('default');
let rafId = 0;

function onMouseMove(e: MouseEvent) {
  dotX.value = e.clientX;
  dotY.value = e.clientY;

  const target = e.target as HTMLElement;
  if (target.closest('a, button, [role="button"], .spotlight-card, .bento-card, .capsule, .hero__cta')) {
    state.value = 'card';
  } else if (target.closest('p, h1, h2, h3, h4, span, .log-entry, .tag-card')) {
    state.value = 'text';
  } else {
    state.value = 'default';
  }
}

function onMouseDown() {
  state.value = 'click';
}

function onMouseUp(e: MouseEvent) {
  const target = e.target as HTMLElement;
  if (target.closest('a, button, [role="button"], .spotlight-card, .bento-card, .capsule')) {
    state.value = 'card';
  } else {
    state.value = 'default';
  }
}

// 外环平滑跟随动画
function animateRing() {
  ringX.value += (dotX.value - ringX.value) * 0.18;
  ringY.value += (dotY.value - ringY.value) * 0.18;
  rafId = requestAnimationFrame(animateRing);
}

onMounted(() => {
  document.addEventListener('mousemove', onMouseMove, { passive: true });
  document.addEventListener('mousedown', onMouseDown);
  document.addEventListener('mouseup', onMouseUp);
  rafId = requestAnimationFrame(animateRing);
});

onUnmounted(() => {
  document.removeEventListener('mousemove', onMouseMove);
  document.removeEventListener('mousedown', onMouseDown);
  document.removeEventListener('mouseup', onMouseUp);
  cancelAnimationFrame(rafId);
});
</script>

<template>
  <!-- 外环：平滑跟随 -->
  <div
    class="cursor-ring"
    :class="`cursor-ring--${state}`"
    :style="{ left: `${ringX}px`, top: `${ringY}px` }"
  ></div>
  <!-- 内点：即时跟随 -->
  <div
    class="cursor-dot"
    :class="`cursor-dot--${state}`"
    :style="{ left: `${dotX}px`, top: `${dotY}px` }"
  ></div>
</template>

<style scoped>
/* ===== 外环 ===== */
.cursor-ring {
  position: fixed;
  width: 28px;
  height: 28px;
  border: 1.5px solid rgba(245, 158, 66, 0.4);
  border-radius: 50%;
  pointer-events: none;
  z-index: 10000;
  transform: translate(-50%, -50%);
  transition: width 0.25s var(--ease-jelly, cubic-bezier(0.34, 1.56, 0.64, 1)),
              height 0.25s var(--ease-jelly, cubic-bezier(0.34, 1.56, 0.64, 1)),
              border-color 0.25s ease,
              background 0.25s ease;
  display: none;
}

/* ===== 内点 ===== */
.cursor-dot {
  position: fixed;
  width: 5px;
  height: 5px;
  background: rgba(245, 158, 66, 0.9);
  border-radius: 50%;
  pointer-events: none;
  z-index: 10001;
  transform: translate(-50%, -50%);
  transition: width 0.15s ease, height 0.15s ease, background 0.2s ease;
  display: none;
}

/* ===== 状态样式 ===== */

/* 默认 */
.cursor-ring--default {
  width: 28px;
  height: 28px;
  border-color: rgba(245, 158, 66, 0.35);
}
.cursor-dot--default {
  width: 5px;
  height: 5px;
  background: rgba(245, 158, 66, 0.85);
}

/* 悬浮卡片 — 放大 + 填充 */
.cursor-ring--card {
  width: 42px;
  height: 42px;
  border-color: rgba(245, 158, 66, 0.6);
  background: rgba(245, 158, 66, 0.08);
  box-shadow: 0 0 16px rgba(245, 158, 66, 0.15);
}
.cursor-dot--card {
  width: 7px;
  height: 7px;
  background: rgba(245, 158, 66, 1);
  box-shadow: 0 0 6px rgba(245, 158, 66, 0.6);
}

/* 悬浮文字 — 缩小为细线 */
.cursor-ring--text {
  width: 18px;
  height: 18px;
  border-color: rgba(245, 158, 66, 0.5);
  border-width: 1px;
}
.cursor-dot--text {
  width: 3px;
  height: 3px;
  background: rgba(245, 158, 66, 0.7);
}

/* 点击 — 收缩 */
.cursor-ring--click {
  width: 16px;
  height: 16px;
  border-color: rgba(245, 158, 66, 0.8);
  background: rgba(245, 158, 66, 0.15);
}
.cursor-dot--click {
  width: 3px;
  height: 3px;
  background: rgba(245, 158, 66, 1);
}

/* 桌面端显示 */
@media (hover: hover) and (pointer: fine) {
  .cursor-ring,
  .cursor-dot {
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
