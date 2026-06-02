<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';

const progress = ref(0);
let rafId: number | undefined;

function updateProgress() {
  const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
  if (scrollHeight <= 0) {
    progress.value = 0;
    return;
  }
  const scrolled = window.scrollY;
  progress.value = Math.min(100, Math.max(0, (scrolled / scrollHeight) * 100));
}

function requestProgressUpdate() {
  if (rafId !== undefined) {
    return;
  }
  rafId = window.requestAnimationFrame(() => {
    rafId = undefined;
    updateProgress();
  });
}

onMounted(() => {
  window.addEventListener('scroll', requestProgressUpdate, { passive: true });
  window.addEventListener('resize', requestProgressUpdate);
  updateProgress();
});

onUnmounted(() => {
  window.removeEventListener('scroll', requestProgressUpdate);
  window.removeEventListener('resize', requestProgressUpdate);
  if (rafId !== undefined) {
    window.cancelAnimationFrame(rafId);
  }
});
</script>

<template>
  <div class="scroll-progress">
    <div class="scroll-progress__bar" :style="{ width: `${progress}%` }"></div>
  </div>
</template>

<style scoped>
.scroll-progress {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 3px;
  background: rgba(var(--color-primary-rgb), 0.1);
  z-index: var(--z-sticky);
  overflow: hidden;
}

.scroll-progress__bar {
  height: 100%;
  background: linear-gradient(
    90deg,
    var(--color-primary),
    var(--color-secondary),
    var(--color-accent)
  );
  background-size: 200% 100%;
  transition: width 0.1s ease-out;
  animation: progress-gradient 3s linear infinite;
  box-shadow: 0 0 10px rgba(var(--color-primary-rgb), 0.5);
}

@keyframes progress-gradient {
  0% {
    background-position: 0% 50%;
  }
  50% {
    background-position: 100% 50%;
  }
  100% {
    background-position: 0% 50%;
  }
}

/* 深色主题 */
:global(.dark-theme) .scroll-progress {
  background: rgba(255, 255, 255, 0.05);
}

:global(.dark-theme) .scroll-progress__bar {
  box-shadow: 0 0 15px rgba(var(--color-primary-rgb), 0.7);
}

/* 移动端优化 */
@media (max-width: 768px) {
  .scroll-progress {
    height: 2px;
  }
}
</style>
