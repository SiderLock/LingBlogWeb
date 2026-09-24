<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onUnmounted, watch } from 'vue';
import { RouterView, useRoute, useRouter } from 'vue-router';
import CustomCursor from './components/common/CustomCursor.vue';
import SceneShell from './components/layout/SceneShell.vue';
import SiteTopBar from './components/layout/SiteTopBar.vue';
import { useSceneTransition } from './composables/useSceneTransition';
import { useGlobalPointerLight } from './composables/usePointerLight';

const Toast = defineAsyncComponent(() => import('primevue/toast'));
const ConfirmDialog = defineAsyncComponent(() => import('primevue/confirmdialog'));
const route = useRoute();
const router = useRouter();
const needsGlobalOverlays = computed(() => route.path !== '/');
const needsConfirmDialog = computed(() => route.path.startsWith('/admin-guanli'));
const isAdminRoute = computed(() => route.path.startsWith('/admin-guanli'));

useSceneTransition(router);
// 指针 = 全局光点（--lx/--ly），水印与半透卡共用
useGlobalPointerLight();

/**
 * 路由切换后的焦点接管。
 *
 * 点掉的链接随旧页面一起销毁，焦点会掉回 <body>——键盘与读屏用户因此丢失
 * "现在在哪一页"。这里把焦点交给新页面的主标题（没有则交给 main），并用
 * tabindex="-1" 让它可编程聚焦而不进入 Tab 序列。
 *
 * 只在 path 真正变化时执行：query 变化（博客列表筛选、编年史 ?release=）
 * 属于"同页状态更新"，抢焦点会把用户从搜索框里踢出去。
 */
let focusTargetEl: HTMLElement | null = null;

function releaseFocusTarget() {
  if (!focusTargetEl) return;
  focusTargetEl.removeAttribute('tabindex');
  focusTargetEl = null;
}

watch(() => route.path, async (_next, previous) => {
  if (previous === undefined) return;
  // 等 DOM 换页完成再判断：此刻被点掉的旧节点才真正脱离文档，
  // "焦点还在页面里"的判断必须发生在那之后，否则每次都会被自己挡掉
  await nextTick();
  const active = document.activeElement;
  // 用户已经在页面内操作（例如自动聚焦的输入框）时不打断
  if (active instanceof HTMLElement && active !== document.body && document.contains(active)) return;
  const heading = document.querySelector<HTMLElement>('.scene-shell__content h1');
  const target = heading ?? document.querySelector<HTMLElement>('.scene-shell__content main');
  if (!target) return;
  releaseFocusTarget();
  focusTargetEl = target;
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  // preventScroll：滚动位置由 router scrollBehavior 决定，焦点接管不得覆盖它
  target.focus({ preventScroll: true });
});

onUnmounted(releaseFocusTarget);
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
      <!-- PrimeVue 5 的 Toast 默认 mode="stacked"（叠放：最新一条完整可读，旧的从后面露一条边），
           这里就用 v5 的默认，不写 mode。想回到升级前的竖排列表加 mode="expanded" 即可。
           limit 默认 3，超过自动丢弃最旧的，无需另配。 -->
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
/* 页面切换动效由持久 SceneShell 的场景编排驱动（main.css 的 data-scene-phase
   体系）；此处仅保留 View Transition 相关样式。旧的 .page-fade/slide/scale
   类从未被任何 <Transition> 引用，已清理。 */

/* 焦点接管用的 h1/main（tabindex="-1"）不该画出焦点环——它是一次程序化落位，
   不是用户 Tab 过来的。用 [tabindex="-1"] 限定，键盘可达元素仍走各自的
   :focus-visible 规则。 */
.scene-shell__content h1[tabindex='-1']:focus,
.scene-shell__content main[tabindex='-1']:focus {
  outline: none;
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
  html[data-route-transition]::view-transition-old(root),
  html[data-route-transition]::view-transition-new(root),
  html[data-theme-transition]::view-transition-old(site-topbar-theme),
  html[data-theme-transition]::view-transition-new(site-topbar-theme) {
    animation: none !important;
  }
}

/* 移动端优化 */
@media (max-width: 768px) {
  html[data-route-transition]::view-transition-old(root) {
    animation-duration: 0.18s;
  }

  html[data-route-transition]::view-transition-new(root) {
    animation-duration: 0.34s;
  }
}
</style>
