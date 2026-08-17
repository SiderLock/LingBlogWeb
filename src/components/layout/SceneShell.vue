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
</style>
