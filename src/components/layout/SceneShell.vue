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
</script>

<template>
  <div class="scene-shell" :data-scene-mode="sceneMode">
    <SceneBackground :mode="sceneMode" />

    <!-- 顶部溶解层：页面内容滚过常驻顶栏时柔和融入底色，而不是被硬切一刀。
         位于内容之上、顶栏之下；纯渐变，不用 backdrop-filter，
         移动端零模糊层开销。仅公共场景启用——首页顶栏会随轨道隐没，
         后台有自己的表面语言。 -->
    <div
      v-if="sceneMode === 'public'"
      class="scene-shell__scrim"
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

/* 顶栏溶解层：固定在视口顶端，位于内容之上、顶栏之下 */
.scene-shell__scrim {
  position: fixed;
  z-index: var(--z-sticky);
  top: 0;
  left: 0;
  right: 0;
  height: var(--public-scrim-height, 128px);
  background: var(--public-scrim-top);
  pointer-events: none;
}

/* 小屏顶栏更矮，过厚的溶解层会吃掉首屏内容，按比例收薄 */
@media (max-width: 768px) {
  .scene-shell__scrim {
    height: calc(var(--public-scrim-height, 128px) * 0.6);
  }
}
</style>
