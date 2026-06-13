<script setup lang="ts">
import { RouterView } from 'vue-router';
import Toast from 'primevue/toast';
import ConfirmDialog from 'primevue/confirmdialog';
</script>

<template>
  <RouterView v-slot="{ Component, route }">
    <Transition
      :name="typeof route.meta.transition === 'string' ? route.meta.transition : 'page-fade'"
      mode="out-in"
    >
      <component :is="Component" :key="route.path" />
    </Transition>
  </RouterView>
  <Toast position="top-right" />
  <ConfirmDialog />
</template>

<style>
/* 页面过渡动画 */
.page-fade-enter-active {
  animation: page-fade-in 0.5s cubic-bezier(0.25, 0.1, 0.25, 1);
  position: relative;
  z-index: 1;
}
/* 页面淡入淡出动画 */
.page-fade-leave-active {
  animation: page-fade-out 0.35s cubic-bezier(0.4, 0, 0.2, 1);
  position: relative;
  z-index: 0;
}

/* 过渡期间，清除进入和离开页面所有后代的 backdrop-filter，
   防止层叠上下文干扰文字光栅化（图标是 SVG 不受影响，文字依赖正确的层叠上下文） */
#app .page-fade-enter-active *,
#app .page-fade-enter-active *::before,
#app .page-fade-enter-active *::after,
#app .page-fade-leave-active *,
#app .page-fade-leave-active *::before,
#app .page-fade-leave-active *::after {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

#app .page-fade-leave-active *,
#app .page-fade-leave-active *::before,
#app .page-fade-leave-active *::after {
  transition: none !important;
}

/* 深色模式过渡优化：确保背景色平滑切换 */
[data-theme="dark"] .page-fade-enter-active {
  animation: page-fade-in-dark 0.5s cubic-bezier(0.25, 0.1, 0.25, 1);
}

@keyframes page-fade-in {
  0% {
    opacity: 0;
    transform: translateY(16px) scale(0.99);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes page-fade-in-dark {
  0% {
    opacity: 0;
    transform: translateY(16px) scale(0.99);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes page-fade-out {
  0% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  100% {
    opacity: 0;
    transform: translateY(-12px) scale(0.99);
  }
}

/* 滑动过渡 */
.page-slide-enter-active {
  animation: page-slide-in 0.45s cubic-bezier(0.25, 0.1, 0.25, 1);
}

.page-slide-leave-active {
  animation: page-slide-out 0.35s cubic-bezier(0.4, 0, 0.2, 1);
}

@keyframes page-slide-in {
  0% {
    opacity: 0;
    transform: translateX(30px);
  }
  100% {
    opacity: 1;
    transform: translateX(0);
  }
}

@keyframes page-slide-out {
  0% {
    opacity: 1;
    transform: translateX(0);
  }
  100% {
    opacity: 0;
    transform: translateX(-30px);
  }
}

/* 缩放过渡 */
.page-scale-enter-active {
  animation: page-scale-in 0.4s cubic-bezier(0.68, -0.3, 0.265, 1.3);
}

.page-scale-leave-active {
  animation: page-scale-out 0.3s cubic-bezier(0.4, 0, 1, 1);
}

@keyframes page-scale-in {
  0% {
    opacity: 0;
    transform: scale(0.9);
  }
  100% {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes page-scale-out {
  0% {
    opacity: 1;
    transform: scale(1);
  }
  100% {
    opacity: 0;
    transform: scale(1.05);
  }
}

/* 移动端优化 */
@media (max-width: 768px) {
  .page-fade-enter-active,
  .page-slide-enter-active,
  .page-scale-enter-active {
    animation-duration: 0.3s;
  }
  
  .page-fade-leave-active,
  .page-slide-leave-active,
  .page-scale-leave-active {
    animation-duration: 0.25s;
  }
}
</style>
