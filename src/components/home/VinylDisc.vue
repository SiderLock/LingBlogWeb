<script setup lang="ts">
import { computed } from 'vue';
import { TRACKS } from '../../data/tracks';

interface Props {
  currentTrack: number;
  vinylRotation: number;
}

const props = defineProps<Props>();

const currentKaomoji = computed(() => TRACKS[props.currentTrack]?.kaomoji ?? '');
</script>

<template>
  <div
    class="vinyl-disc"
    :style="{ '--vinyl-rotation': `${vinylRotation}deg` }"
  >
    <div class="vinyl-disc__label">
      <span class="vinyl-disc__kaomoji">{{ currentKaomoji }}</span>
    </div>
  </div>
</template>

<style scoped>
.vinyl-disc {
  position: fixed;
  top: 50%;
  left: 0;
  width: 140vh;
  height: 140vh;
  border-radius: 50%;
  background:
    repeating-radial-gradient(
      circle,
      transparent 0px,
      transparent 2px,
      rgba(0, 0, 0, 0.03) 2px,
      rgba(0, 0, 0, 0.03) 3px
    ),
    radial-gradient(circle, rgba(0, 0, 0, 0.08) 30%, rgba(0, 0, 0, 0.03) 70%);
  z-index: 0;
  pointer-events: none;
  will-change: transform;
  opacity: 0.15;
  transform: translate(-50%, -50%) rotate(var(--vinyl-rotation, 0deg));
}

.vinyl-disc__label {
  position: absolute;
  top: 50%;
  left: 52%;
  transform: translate(-50%, -50%);
  width: clamp(50px, 6vw, 80px);
  height: clamp(50px, 6vw, 80px);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: clamp(12px, 1.5vw, 18px);
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  color: white;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.15);
}

.vinyl-disc__kaomoji {
  display: block;
  /* 反向旋转抵消唱片旋转，保持颜文字正向 */
  transform: rotate(calc(-1 * var(--vinyl-rotation, 0deg)));
}

/* 深色模式 */
:global([data-theme="dark"]) .vinyl-disc {
  opacity: 0.25;
  background:
    repeating-radial-gradient(
      circle,
      transparent 0px,
      transparent 2px,
      rgba(255, 255, 255, 0.02) 2px,
      rgba(255, 255, 255, 0.02) 3px
    ),
    radial-gradient(circle, rgba(255, 255, 255, 0.04) 30%, rgba(255, 255, 255, 0.01) 70%);
}

/* 移动端：唱片缩小并移到底部 */
@media (max-width: 768px) {
  .vinyl-disc {
    width: 100vw;
    height: 100vw;
    top: auto;
    bottom: -30%;
    left: 50%;
    opacity: 0.1;
  }

  .vinyl-disc__label {
    left: 50%;
    width: clamp(40px, 10vw, 60px);
    height: clamp(40px, 10vw, 60px);
    font-size: clamp(10px, 2.5vw, 14px);
  }
}
</style>
