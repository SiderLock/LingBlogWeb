<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import SceneBackground from './SceneBackground.vue';
import { resolveSceneMode } from '../../utils/sceneMode';
import { useFocusModeStore } from '../../stores/focusMode';

const route = useRoute();
const focusModeStore = useFocusModeStore();
const isArticleDetail = computed(() => route.name === 'BlogDetail');
const sceneMode = computed(() => resolveSceneMode({
  path: route.path,
  meta: route.meta,
}));
const showsTopbar = computed(() => sceneMode.value !== 'auth');

/**
 * 溶解层的强度分档。它的强度只该由"顶栏下面压着的是什么"决定：
 * - deep：博客详情页。沿用正文列范围，但只在顶栏下沿保留短而轻的过渡，
 *   避免滚动正文和目录落点被装饰模糊覆盖。
 * - default：列表页 / 编年史。顶栏下面是搜索框、卡片边缘或粘性年份标尺——
 *   给元素边缘糊上一层反而显得脏，所以只保留"刚好盖住顶栏再收住"的量。
 */
const scrimTier = computed(() => (isArticleDetail.value ? 'deep' : 'default'));
</script>

<template>
  <div class="scene-shell" :data-scene-mode="sceneMode" :data-reading-detail="isArticleDetail ? 'article' : undefined">
    <SceneBackground :mode="sceneMode" />

    <!-- 文章页仅保留顶栏下沿 8px 过渡；手动沉浸时与顶栏一起退场。
         移动端仍由 GPU 预算层关闭 backdrop-filter，只画淡色底。 -->
    <div
      v-if="sceneMode === 'public' && !(isArticleDetail && focusModeStore.isManualFocusMode)"
      class="scene-shell__scrim"
      :data-scrim-tier="scrimTier"
      aria-hidden="true"
    ></div>

    <div v-if="showsTopbar && $slots.topbar" class="scene-shell__topbar">
      <slot name="topbar" :mode="sceneMode"></slot>
    </div>

    <div class="scene-shell__content">
      <slot name="content" :mode="sceneMode"></slot>
    </div>

    <div class="scene-shell__overlays">
      <slot name="overlays" :mode="sceneMode"></slot>
      <slot name="global-overlays" :mode="sceneMode"></slot>
    </div>
  </div>
</template>

<style scoped>
.scene-shell {
  position: relative;
  isolation: isolate;
  width: 100%;
  min-height: 100vh;
  min-height: 100dvh;
  color: var(--color-text-primary);
  background: transparent;
}

.scene-shell[data-scene-mode='home'] { --scene-mode: home; }
.scene-shell[data-scene-mode='public'] { --scene-mode: public; }
.scene-shell[data-scene-mode='admin'] { --scene-mode: admin; }
.scene-shell[data-scene-mode='auth'] { --scene-mode: auth; }

/* 文章锚点位于顶栏（12 + 64px）下方 12px，渐隐比落点提前 4px 结束。 */
.scene-shell[data-reading-detail='article'] { --article-topbar-clearance: 88px; }

.scene-shell__topbar,
.scene-shell__content,
.scene-shell__overlays {
  position: relative;
}

.scene-shell__topbar {
  z-index: var(--z-fixed);
}

.scene-shell__content {
  z-index: 1;
  min-height: inherit;
}

.scene-shell__overlays {
  z-index: var(--z-modal);
}

/* 顶栏溶解层：固定在视口顶端，位于内容之上、顶栏之下。
   模糊与淡色底共用同一道 mask——mask 负责让"模糊强度"本身沿高度衰减，
   于是顶栏区间是实心磨砂、下沿外 ~24px 归零，中间没有硬边。 */
.scene-shell__scrim {
  position: fixed;
  z-index: var(--z-sticky);
  top: 0;
  left: 0;
  right: 0;
  height: var(--public-scrim-height, 100px);
  pointer-events: none;
  background: rgba(var(--public-scrim-rgb), var(--public-scrim-tint, 0.82));
  backdrop-filter: blur(var(--public-scrim-blur, 10px)) saturate(135%);
  -webkit-backdrop-filter: blur(var(--public-scrim-blur, 10px)) saturate(135%);
  -webkit-mask-image: linear-gradient(
    180deg,
    #000 0%,
    #000 var(--public-scrim-solid, 58%),
    transparent 100%
  );
  mask-image: linear-gradient(
    180deg,
    #000 0%,
    #000 var(--public-scrim-solid, 58%),
    transparent 100%
  );
}

/* 文章页：导航自身保持清晰表面，正文上方只铺轻薄边缘，目录侧栏不参与模糊。 */
.scene-shell__scrim[data-scrim-tier='deep'] {
  height: calc(var(--article-topbar-clearance, 88px) - 4px);
  --public-scrim-blur: 4px;
  --public-scrim-tint: 0.28;
  --public-scrim-solid: 40%;
  left: var(--blog-column-inset-left, 0px);
  right: var(--blog-column-inset-right, 0px);
}

/* 小屏双行顶栏 8px + 54px = 62px：默认尾部 24px，文章尾部 8px。 */
@media (max-width: 768px) {
  .scene-shell[data-reading-detail='article'] {
    --article-topbar-clearance: calc(74px + env(safe-area-inset-top, 0px));
  }

  .scene-shell__scrim {
    height: calc(var(--public-scrim-height, 100px) * 0.76 + 10px);
  }
}
</style>
