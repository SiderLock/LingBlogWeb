<script setup lang="ts">
import { ref } from 'vue';
import { useWebGLBackground } from '../../composables/useWebGLBackground';

const canvasRef = ref<HTMLCanvasElement | null>(null);
useWebGLBackground(canvasRef);
</script>

<template>
  <canvas ref="canvasRef" class="webgl-bg" aria-hidden="true"></canvas>
</template>

<style scoped>
.webgl-bg {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 0;
  pointer-events: none;
  /* canvas 不可见时仍占位，由 JS 控制是否实际渲染 */
  visibility: hidden;
}

/* WebGL 激活后（body.webgl-active）才显示 */
:global(body.webgl-active) .webgl-bg {
  visibility: visible;
}
</style>
