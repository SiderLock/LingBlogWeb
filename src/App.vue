<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue';
import { RouterView, useRoute, useRouter } from 'vue-router';
import CustomCursor from './components/common/CustomCursor.vue';
import MobileWarningDialog from './components/common/MobileWarningDialog.vue';
import SceneShell from './components/layout/SceneShell.vue';
import SiteTopBar from './components/layout/SiteTopBar.vue';
import { useSceneTransition } from './composables/useSceneTransition';

const Toast = defineAsyncComponent(() => import('primevue/toast'));
const ConfirmDialog = defineAsyncComponent(() => import('primevue/confirmdialog'));
const route = useRoute();
const router = useRouter();
const needsGlobalOverlays = computed(() => route.path !== '/');
const needsConfirmDialog = computed(() => route.path.startsWith('/admin-guanli'));
const isAdminRoute = computed(() => route.path.startsWith('/admin-guanli'));

useSceneTransition(router);
</script>

<template>
  <SceneShell>
    <template #topbar="{ mode }">
      <SiteTopBar :mode="mode" />
    </template>

    <template #content>
      <RouterView v-slot="{ Component, route: r }">
        <component :is="Component" :key="r.path" />
      </RouterView>
    </template>

    <template #global-overlays>
      <CustomCursor v-if="!isAdminRoute" />
      <MobileWarningDialog />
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
  </SceneShell>
</template>

<style>
/* 页面过渡动画 */
.page-fade-enter-active {
  animation: page-fade-in 0.42s var(--ease-out-expo);
  position: relative;
  z-index: 1;
}

.page-fade-leave-active {
  animation: page-fade-out 0.16s var(--ease-standard);
  position: relative;
  z-index: 0;
}

@keyframes page-fade-in {
  0% {
    opacity: 0;
    transform: translate3d(0, 10px, 0) scale(0.994);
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
    transform: translate3d(0, -5px, 0) scale(0.997);
  }
}

/* 原生 View Transition：正文按页面层级决定前进/返回方向。 */
html[data-route-transition]::view-transition-old(root),
html[data-route-transition]::view-transition-new(root) {
  mix-blend-mode: normal;
}

html[data-route-transition]::view-transition-old(root) {
  animation: route-snapshot-out 0.22s var(--ease-standard) both;
}

html[data-route-transition]::view-transition-new(root) {
  animation: route-snapshot-in 0.42s var(--ease-out-expo) both;
}

html[data-route-direction="forward"]::view-transition-old(root) {
  animation-name: route-snapshot-forward-out;
}

html[data-route-direction="forward"]::view-transition-new(root) {
  animation-name: route-snapshot-forward-in;
}

html[data-route-direction="back"]::view-transition-old(root) {
  animation-name: route-snapshot-back-out;
}

html[data-route-direction="back"]::view-transition-new(root) {
  animation-name: route-snapshot-back-in;
}

@keyframes route-snapshot-out {
  to { opacity: 0; transform: translate3d(0, -4px, 0) scale(1.002); }
}

@keyframes route-snapshot-in {
  from { opacity: 0; transform: translate3d(0, 10px, 0) scale(0.996); }
  to { opacity: 1; transform: none; }
}

@keyframes route-snapshot-forward-out {
  to { opacity: 0; transform: translate3d(0, -8px, 0) scale(1.004); }
}

@keyframes route-snapshot-forward-in {
  from { opacity: 0; transform: translate3d(0, 18px, 0) scale(0.992); }
  to { opacity: 1; transform: none; }
}

@keyframes route-snapshot-back-out {
  to { opacity: 0; transform: translate3d(0, 10px, 0) scale(0.994); }
}

@keyframes route-snapshot-back-in {
  from { opacity: 0; transform: translate3d(0, -12px, 0) scale(1.004); }
  to { opacity: 1; transform: none; }
}

/* 主题切换由点击位置向外揭开新主题，不再整页瞬间跳色。 */
html[data-theme-transition]::view-transition-old(root),
html[data-theme-transition]::view-transition-new(root) {
  animation: none;
  mix-blend-mode: normal;
}

html[data-theme-transition]::view-transition-old(root) { z-index: 1; }
html[data-theme-transition]::view-transition-new(root) { z-index: 2; }

/* 持久顶栏脱离整页圆形裁切，独立做均匀的玻璃明暗溶解。首页/公共页共享 frame，后台使用 surface；每个场景只会存在一个匹配节点。 */
html[data-theme-transition] .site-topbar__frame,
html[data-theme-transition] .admin-topbar__surface {
  view-transition-name: site-topbar-theme;
}

html[data-theme-transition]::view-transition-group(site-topbar-theme) {
  z-index: 4;
  animation: none;
}

html[data-theme-transition]::view-transition-old(site-topbar-theme),
html[data-theme-transition]::view-transition-new(site-topbar-theme) {
  mix-blend-mode: normal;
}

html[data-theme-transition]::view-transition-old(site-topbar-theme) {
  animation: topbar-theme-out 0.3s var(--ease-standard) both;
}

html[data-theme-transition]::view-transition-new(site-topbar-theme) {
  animation: topbar-theme-in 0.52s var(--ease-out-expo) both;
}

@keyframes topbar-theme-out {
  to { opacity: 0; }
}

@keyframes topbar-theme-in {
  from { opacity: 0.1; }
  to { opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .page-fade-enter-active,
  .page-fade-leave-active,
  .page-slide-enter-active,
  .page-slide-leave-active,
  .page-scale-enter-active,
  .page-scale-leave-active,
  html[data-route-transition]::view-transition-old(root),
  html[data-route-transition]::view-transition-new(root),
  html[data-theme-transition]::view-transition-old(site-topbar-theme),
  html[data-theme-transition]::view-transition-new(site-topbar-theme) {
    animation: none !important;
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

  html[data-route-transition]::view-transition-old(root) {
    animation-duration: 0.18s;
  }

  html[data-route-transition]::view-transition-new(root) {
    animation-duration: 0.34s;
  }
}
</style>
