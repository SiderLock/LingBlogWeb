<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue';
import { RouterView, useRoute } from 'vue-router';
import CustomCursor from './components/common/CustomCursor.vue';
import MobileWarningDialog from './components/common/MobileWarningDialog.vue';
import { isVtActive } from './composables/useViewTransition';

const Toast = defineAsyncComponent(() => import('primevue/toast'));
const ConfirmDialog = defineAsyncComponent(() => import('primevue/confirmdialog'));
const route = useRoute();
const needsGlobalOverlays = computed(() => route.path !== '/');
const needsConfirmDialog = computed(() => route.path.startsWith('/admin-guanli'));
</script>

<template>
  <CustomCursor />
  <MobileWarningDialog />
  <RouterView v-slot="{ Component, route: r }">
    <Transition
      :name="isVtActive ? 'none' : (typeof r.meta.transition === 'string' ? r.meta.transition : 'page-fade')"
      :mode="isVtActive ? undefined : 'out-in'"
    >
      <component :is="Component" :key="r.path" />
    </Transition>
  </RouterView>

  <Toast v-if="needsGlobalOverlays" position="top-right" />
  <ConfirmDialog v-if="needsConfirmDialog" />

  <!-- 液态光学引擎：SVG 折射滤镜（全局隐形，供 backdrop-filter / filter 引用） -->
  <svg style="position: absolute; width: 0; height: 0; pointer-events: none;" aria-hidden="true">
    <filter id="liquid-refraction" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.008" numOctaves="2" result="noise" />
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="14" xChannelSelector="R" yChannelSelector="G" />
      <feComponentTransfer>
        <feFuncA type="linear" slope="0.9" />
      </feComponentTransfer>
    </filter>
  </svg>
</template>

<style>
/* 页面过渡动画 */
.page-fade-enter-active {
  animation: page-fade-in 0.4s var(--ease-standard);
  position: relative;
  z-index: 1;
}

.page-fade-leave-active {
  animation: page-fade-out 0.25s var(--ease-standard);
  position: relative;
  z-index: 0;
}

@keyframes page-fade-in {
  0% {
    opacity: 0;
    transform: translateY(12px);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}

@keyframes page-fade-out {
  0% {
    opacity: 1;
    transform: none;
  }
  100% {
    opacity: 0;
    transform: translateY(-8px);
  }
}

/* 滑动过渡 */
.page-slide-enter-active {
  animation: page-slide-in 0.45s var(--ease-standard);
}

.page-slide-leave-active {
  animation: page-slide-out 0.35s var(--ease-standard);
}

@keyframes page-slide-in {
  0% {
    opacity: 0;
    transform: translateX(30px);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}

@keyframes page-slide-out {
  0% {
    opacity: 1;
    transform: none;
  }
  100% {
    opacity: 0;
    transform: translateX(-30px);
  }
}

/* 缩放过渡 */
.page-scale-enter-active {
  animation: page-scale-in 0.4s var(--ease-spring);
}

.page-scale-leave-active {
  animation: page-scale-out 0.3s var(--ease-in);
}

@keyframes page-scale-in {
  0% {
    opacity: 0;
    transform: scale(0.9);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}

@keyframes page-scale-out {
  0% {
    opacity: 1;
    transform: none;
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
