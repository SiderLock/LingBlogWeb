<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import SceneBackground from './SceneBackground.vue';
import { resolveSceneMode } from '../../utils/sceneMode';

const route = useRoute();
const sceneMode = computed(() => resolveSceneMode({
  path: route.path,
  meta: route.meta,
}));
const showsTopbar = computed(() => sceneMode.value !== 'auth');

/**
 * 溶解层的强度分档。它的强度只该由"顶栏下面压着的是什么"决定：
 * - deep：博客详情页。顶栏下沿紧贴一张全幅头图（桌面 96px / 移动 64px 就开始了），
 *   图像在磨砂下化开是这套效果最好的用武之地，给足纵深。
 * - default：列表页 / 编年史。顶栏下面是搜索框、卡片边缘或粘性年份标尺——
 *   给元素边缘糊上一层反而显得脏，所以只保留"刚好盖住顶栏再收住"的量。
 */
const scrimTier = computed(() => (route.name === 'BlogDetail' ? 'deep' : 'default'));
</script>

<template>
  <div class="scene-shell" :data-scene-mode="sceneMode">
    <SceneBackground :mode="sceneMode" />

    <!-- 顶部溶解层：内容滚过常驻顶栏时在磨砂里化开，而不是被一片色罩盖住。
         强度分档见 scrimTier；高度只到顶栏下沿 +24px，比此前的固定色罩还短。
         移动端由 main.css 的 GPU 预算层统一关掉 backdrop-filter，
         这里退化为同高度的淡色底——仍然成立，只是不付模糊的钱。 -->
    <div
      v-if="sceneMode === 'public'"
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

/* deep：博客详情页。顶栏下沿紧贴全幅头图，此前额外多给 18px 纵深（118px）与一档
   14px 模糊。实测正文行高 29.6px，而"顶栏下沿 76px + 一行半 44px ≈ 120px"——原值
   118px 在高度上本就等于一行半，真正让溶解显得重的是那档更重的模糊与多出的纵深。
   故纵深收到 8px（108px，顶栏外过渡带 32px ≈ 1 行），模糊收回 12px。

   横向：只盖正文列（BlogDetailView 实测写入 --blog-column-inset-*），
   不铺满视口——TOC 侧栏保持清晰。变量缺失时退回 0 = 全宽，与改版前一致。 */
.scene-shell__scrim[data-scrim-tier='deep'] {
  height: calc(var(--public-scrim-height, 100px) + 8px);
  --public-scrim-blur: 12px;
  left: var(--blog-column-inset-left, 0px);
  right: var(--blog-column-inset-right, 0px);
}

/* 小屏双行顶栏 8px + 54px = 62px，下沿再保留 24px 溶解空间。 */
@media (max-width: 768px) {
  .scene-shell__scrim {
    height: calc(var(--public-scrim-height, 100px) * 0.76 + 10px);
  }

  /* deep 档同步收窄：移动端顶栏外过渡带 82 - 52 ≈ 30px，与桌面同量级 */
  .scene-shell__scrim[data-scrim-tier='deep'] {
    height: calc((var(--public-scrim-height, 100px) + 8px) * 0.76 + 10px);
  }
}
</style>
