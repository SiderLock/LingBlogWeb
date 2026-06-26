<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';

const cursorX = ref(0);
const cursorY = ref(0);
const isHoveringCard = ref(false);
const isClicking = ref(false);

function onMouseMove(e: MouseEvent) {
  cursorX.value = e.clientX;
  cursorY.value = e.clientY;
}

function onMouseDown() {
  isClicking.value = true;
}

function onMouseUp() {
  isClicking.value = false;
}

function onMouseEnter(e: MouseEvent) {
  const target = e.target as HTMLElement;
  if (target.closest('.spotlight-card, .bento-card, .capsule')) {
    isHoveringCard.value = true;
  }
}

function onMouseLeave() {
  isHoveringCard.value = false;
}

onMounted(() => {
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mousedown', onMouseDown);
  document.addEventListener('mouseup', onMouseUp);
  document.addEventListener('mouseover', onMouseEnter);
  document.addEventListener('mouseout', onMouseLeave);
});

onUnmounted(() => {
  document.removeEventListener('mousemove', onMouseMove);
  document.removeEventListener('mousedown', onMouseDown);
  document.removeEventListener('mouseup', onMouseUp);
  document.removeEventListener('mouseover', onMouseEnter);
  document.removeEventListener('mouseout', onMouseLeave);
});
</script>

<template>
  <div
    class="custom-cursor"
    :class="{
      'is-hovering-card': isHoveringCard,
      'is-clicking': isClicking
    }"
    :style="{
      left: `${cursorX}px`,
      top: `${cursorY}px`
    }"
  ></div>
</template>

<style scoped>
.custom-cursor {
  position: fixed;
  width: 6px;
  height: 6px;
  background: white;
  border-radius: 50%;
  pointer-events: none;
  z-index: 9999;
  transform: translate(-50%, -50%);
  transition: width 0.2s ease, height 0.2s ease, background 0.2s ease;
  mix-blend-mode: difference;
  display: none;
}

.custom-cursor.is-hovering-card {
  width: 32px;
  height: 32px;
  background: rgba(245, 158, 66, 0.3);
  border: 2px solid rgba(245, 158, 66, 0.5);
  box-shadow: 0 0 20px rgba(245, 158, 66, 0.3);
}

.custom-cursor.is-clicking {
  width: 4px;
  height: 4px;
}

/* 桌面端显示自定义光标 */
@media (hover: hover) {
  .custom-cursor {
    display: block;
  }
}
</style>

<style>
/* 全局样式：桌面端隐藏默认光标 */
@media (hover: hover) {
  body {
    cursor: none !important;
  }
  
  a, button, [role="button"] {
    cursor: none !important;
  }
}
</style>
