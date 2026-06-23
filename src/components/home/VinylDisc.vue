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
  position: absolute;
  top: 50%;
  right: -15%;
  width: min(100vh, 80vw);
  height: min(100vh, 80vw);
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
  transition: transform 0.5s cubic-bezier(0.4, 0, 0.2, 1);
  opacity: 0.15;
  transform: translateY(-50%) rotate(var(--vinyl-rotation, 0deg));
}

.vinyl-disc__label {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: clamp(60px, 8vw, 100px);
  height: clamp(60px, 8vw, 100px);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: clamp(14px, 2vw, 20px);
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  color: white;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.15);
}

.vinyl-disc__kaomoji {
  display: block;
}

/* 深色模式 */
:global([data-theme="dark"]) .vinyl-disc {
  opacity: 0.3;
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
</style>
