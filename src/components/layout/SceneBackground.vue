<script setup lang="ts">
import type { SceneMode } from '../../types/models';

defineProps<{
  mode: SceneMode;
}>();
</script>

<template>
  <div class="scene-background" :data-scene-mode="mode" aria-hidden="true">
    <!-- 双层场景底：按 html[data-scene-mode]（转场控制器 effectiveMode）交叉淡化。
         浅色下主页冷瓷 / 公共页暖金是两套渐变；若共用一层，令牌在 swap 瞬间
         整体替换会硬切。两层各自冻结色温，只动 opacity，才能平滑互溶。 -->
    <div class="scene-background__base scene-background__base--home"></div>
    <div class="scene-background__base scene-background__base--public"></div>
    <div class="scene-background__glow scene-background__glow--gold"></div>
    <div class="scene-background__glow scene-background__glow--pink"></div>
    <div class="scene-background__glow scene-background__glow--violet"></div>
    <div class="scene-background__noise"></div>
  </div>
</template>

<style scoped>
.scene-background {
  position: fixed;
  z-index: 0;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  contain: strict;
  isolation: isolate;
  background: transparent;
}

.scene-background__base {
  position: absolute;
  inset: 0;
  opacity: 0;
  transition: opacity var(--scene-transition-duration) var(--ease-standard);
}

/* 浅色：主页冷瓷 vs 公共页日照金山——层色写死在主题选择器上，
   不依赖 .scene-shell[data-scene-mode]，否则 swap 后退场层会跟着一起变色。 */
html[data-theme='light'] .scene-background__base--home {
  background: var(--scene-bg-home-light);
}

html[data-theme='light'] .scene-background__base--public {
  background: var(--scene-bg-warm-light);
}

html[data-theme='dark'] .scene-background__base--home,
html[data-theme='dark'] .scene-background__base--public {
  background: var(--scene-bg-deep-dark);
}

/* 默认兜底（无 html[data-scene-mode] 时）：非首页壳走暖层，首页壳走冷层 */
.scene-background__base--public {
  background: var(--scene-bg-warm-light);
  opacity: 1;
}

.scene-background__base--home {
  background: var(--scene-bg-home-light);
}

html[data-theme='dark'] .scene-background__base--public {
  background: var(--scene-bg-deep-dark);
}

/* 控制器驱动的激活层：home ↔ public 切换时两层 opacity 对倒 = 色温交叉淡化 */
html[data-scene-mode='home'] .scene-background__base--home {
  opacity: 1;
}

html[data-scene-mode='home'] .scene-background__base--public {
  opacity: 0;
}

html[data-scene-mode='public'] .scene-background__base--home,
html[data-scene-mode='admin'] .scene-background__base--home,
html[data-scene-mode='auth'] .scene-background__base--home {
  opacity: 0;
}

html[data-scene-mode='public'] .scene-background__base--public,
html[data-scene-mode='admin'] .scene-background__base--public,
html[data-scene-mode='auth'] .scene-background__base--public {
  opacity: 1;
}

/* 控制器尚未挂上 data-scene-mode 时，按路由壳层兜底（首屏 / 关闭动效） */
html:not([data-scene-mode]) .scene-shell[data-scene-mode='home'] .scene-background__base--home {
  opacity: 1;
}

html:not([data-scene-mode]) .scene-shell[data-scene-mode='home'] .scene-background__base--public {
  opacity: 0;
}

.scene-background__glow {
  position: absolute;
  inset: -24%;
  opacity: 0;
  transform: translate3d(0, 0, 0) scale(1);
  transition:
    opacity var(--scene-transition-duration) var(--ease-standard),
    transform var(--scene-transition-duration) var(--ease-out-expo);
}

.scene-background__glow--gold {
  background: radial-gradient(circle at 26% 70%, var(--scene-glow-gold) 0%, transparent 58%);
  opacity: calc(var(--scene-mode-intensity) * 0.96);
  transform: var(--scene-gold-transform);
}

.scene-background__glow--pink {
  background: radial-gradient(circle at 74% 24%, var(--scene-glow-pink) 0%, transparent 54%);
  opacity: calc(var(--scene-mode-intensity) * 0.72);
  transform: var(--scene-pink-transform);
}

.scene-background__glow--violet {
  background: radial-gradient(circle at 82% 82%, var(--scene-glow-violet) 0%, transparent 52%);
  opacity: calc(var(--scene-mode-intensity) * 0.54);
  transform: var(--scene-violet-transform);
}

.scene-background__noise {
  position: absolute;
  inset: 0;
  background-image: repeating-radial-gradient(
    circle at 0 0,
    var(--scene-noise-color) 0 0.55px,
    transparent 0.8px 4px
  );
  background-size: 5px 5px;
  mix-blend-mode: soft-light;
  opacity: var(--scene-noise-opacity);
  transition: opacity var(--scene-transition-duration) var(--ease-standard);
}

.scene-background[data-scene-mode='home'] {
  --scene-mode-intensity: var(--scene-mode-home-intensity);
  --scene-gold-transform: translate3d(-3%, 4%, 0) scale(1.08);
  --scene-pink-transform: translate3d(3%, -2%, 0) scale(1.04);
  --scene-violet-transform: translate3d(2%, 3%, 0) scale(1.06);
}

.scene-background[data-scene-mode='public'] {
  --scene-mode-intensity: var(--scene-mode-public-intensity);
  --scene-gold-transform: translate3d(4%, -2%, 0) scale(0.94);
  --scene-pink-transform: translate3d(-3%, 3%, 0) scale(0.9);
  --scene-violet-transform: translate3d(-5%, -3%, 0) scale(0.92);
}

.scene-background[data-scene-mode='admin'] {
  --scene-mode-intensity: var(--scene-mode-admin-intensity);
  --scene-gold-transform: translate3d(1%, -5%, 0) scale(0.86);
  --scene-pink-transform: translate3d(0, 1%, 0) scale(0.82);
  --scene-violet-transform: translate3d(-2%, 0, 0) scale(0.8);
}

.scene-background[data-scene-mode='auth'] {
  --scene-mode-intensity: var(--scene-mode-auth-intensity);
  --scene-gold-transform: translate3d(-5%, -1%, 0) scale(0.98);
  --scene-pink-transform: translate3d(5%, 4%, 0) scale(0.92);
  --scene-violet-transform: translate3d(0, -4%, 0) scale(0.9);
}

/* 移动端保留主暖色层，去掉噪点与第三层渐变，避免小屏合成多层纹理；
   场景的色彩层级与琴弦连接仍由 gold/pink 两层承担。 */
@media (max-width: 768px) {
  .scene-background__noise,
  .scene-background__glow--violet {
    display: none;
  }

  .scene-background__glow {
    inset: -12%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .scene-background__base,
  .scene-background,
  .scene-background__glow,
  .scene-background__noise {
    transition-duration: var(--motion-reduced-duration);
  }
}
</style>
