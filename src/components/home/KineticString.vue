<script setup lang="ts">
import { computed } from 'vue';
import { TRACKS } from '../../data/tracks';

interface Props {
  scrollTop: number;
  scrollHeight: number;
  currentTrack: number;
}

const props = defineProps<Props>();

// 流光位置：基于滚动进度映射到容器高度
const glowY = computed(() => {
  if (!props.scrollHeight || props.scrollHeight <= 0) return 0;
  const progress = props.scrollTop / props.scrollHeight;
  return Math.max(0, Math.min(progress * 100, 100));
});

// 流光位置：基于滚动进度映射，限制范围防止溢出
const glowStyle = computed(() => {
  // 限制进度最高为 100% 减去流光本身的高度占比，防止流光跑出屏幕外
  const maxTop = 100 - (120 / window.innerHeight * 100);
  const clampedY = Math.max(0, Math.min(glowY.value, maxTop));
  return {
    top: `${clampedY}%`,
  };
});

const currentKaomoji = computed(() => TRACKS[props.currentTrack]?.kaomoji ?? '(｡･ω･｡)');
</script>

<template>
  <div class="kinetic-string">
    <!-- 基准线 -->
    <div class="kinetic-string__baseline"></div>

    <!-- 流光 -->
    <div class="kinetic-string__glow" :style="glowStyle">
      <div class="kinetic-string__glow-core"></div>
      <div class="kinetic-string__glow-aura"></div>
    </div>

    <!-- 颜文字伴随 -->
    <Transition name="kaomoji-fade" mode="out-in">
      <span :key="currentTrack" class="kinetic-string__kaomoji" :style="glowStyle">
        {{ currentKaomoji }}
      </span>
    </Transition>
  </div>
</template>

<style scoped>
.kinetic-string {
  position: fixed;
  top: 0;
  left: 8%;
  width: 1px;
  height: 100vh;
  z-index: 50;
  pointer-events: none;
}

/* 基准线：暗金色 10% 透明度 */
.kinetic-string__baseline {
  position: absolute;
  inset: 0;
  width: 1px;
  background: rgba(180, 140, 60, 0.1);
}

/* 流光：120px 长的纯白+金黄发光 */
.kinetic-string__glow {
  position: absolute;
  left: -0.5px;
  width: 2px;
  height: 120px;
  transform: translateY(-60px);
  will-change: top;
}

.kinetic-string__glow-core {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent, #fff 50%, transparent);
  border-radius: 2px;
}

.kinetic-string__glow-aura {
  position: absolute;
  inset: -4px -8px;
  background: radial-gradient(ellipse 16px 60px at center, rgba(255, 200, 80, 0.4), transparent 70%);
  filter: blur(4px);
}

/* 颜文字伴随 */
.kinetic-string__kaomoji {
  position: absolute;
  left: 12px;
  top: 0;
  transform: translateY(-50%);
  font-size: 16px;
  color: rgba(255, 220, 150, 0.8);
  white-space: nowrap;
  text-shadow: 0 0 12px rgba(255, 180, 50, 0.4);
  will-change: top;
}

/* 颜文字切换动画 */
.kaomoji-fade-enter-active,
.kaomoji-fade-leave-active {
  transition: opacity 0.3s ease, transform 0.3s var(--ease-jelly);
}

.kaomoji-fade-enter-from {
  opacity: 0;
  transform: translateY(-50%) scale(0.5);
}

.kaomoji-fade-leave-to {
  opacity: 0;
  transform: translateY(-50%) scale(1.5);
}

/* 移动端隐藏琴弦 */
@media (max-width: 768px) {
  .kinetic-string {
    display: none;
  }
}
</style>
