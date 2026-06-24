<script setup lang="ts">
import { computed } from 'vue';
import { TRACKS } from '../../data/tracks';

interface Props {
  scrollTop: number;
  scrollHeight: number;
  currentTrack: number;
}
const props = defineProps<Props>();

// 流光位置
const glowY = computed(() => {
  if (!props.scrollHeight || props.scrollHeight <= 0) return 0;
  const progress = props.scrollTop / props.scrollHeight;
  const maxTop = 100 - (120 / window.innerHeight * 100);
  return Math.max(0, Math.min(progress * 100, maxTop));
});

const glowStyle = computed(() => ({ top: `${glowY.value}%` }));

// 流光是否经过中枢（50% 位置 ± 3% 容差）
const isGlowNearCenter = computed(() => {
  return Math.abs(glowY.value - 50) < 3;
});

// 拨盘偏移量：当前轨道居中时，整个列表需要上移多少
// 每个条目高 48px，当前轨道应该在中间（第 3 个位置，index 2）
const dialOffset = computed(() => {
  return -props.currentTrack * 48;
});

// 每个轨道条目的样式（基于与当前轨道的距离）
function getItemStyle(index: number) {
  const distance = Math.abs(index - props.currentTrack);
  const isCurrent = index === props.currentTrack;

  // 透明度：当前 1，相邻 0.4，更远 0.15
  let opacity = 1;
  if (distance === 1) opacity = 0.4;
  else if (distance >= 2) opacity = 0.15;

  // 缩放：当前 1.1，相邻 0.9，更远 0.8
  let scale = 1.1;
  if (distance === 1) scale = 0.9;
  else if (distance >= 2) scale = 0.8;

  // 颜色：当前白色，其他灰色
  const color = isCurrent ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 255, 255, 0.4)';

  return {
    opacity: String(opacity),
    transform: `scale(${scale})`,
    color,
  };
}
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

    <!-- 拨盘容器（固定在屏幕中央） -->
    <div class="kinetic-string__dial-wrapper">
      <div
        class="kinetic-string__dial"
        :style="{ transform: `translateY(${dialOffset}px)` }"
      >
        <div
          v-for="(track, index) in TRACKS"
          :key="track.id"
          class="dial-item"
          :class="{ 'dial-item--active': index === currentTrack }"
          :style="getItemStyle(index)"
        >
          <span class="dial-item__dot"></span>
          <span class="dial-item__title">{{ track.title }}</span>
          <span class="dial-item__kaomoji">{{ track.kaomoji }}</span>
        </div>
      </div>
    </div>

    <!-- 中心高光线（流光经过时点亮） -->
    <div
      class="kinetic-string__center-glow"
      :class="{ 'kinetic-string__center-glow--lit': isGlowNearCenter }"
    ></div>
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

/* 基准线 */
.kinetic-string__baseline {
  position: absolute;
  inset: 0;
  width: 1px;
  background: rgba(180, 140, 60, 0.1);
}

/* 流光 */
.kinetic-string__glow {
  position: absolute;
  left: -0.5px;
  width: 2px;
  height: 120px;
  transform: translateY(-60px);
  will-change: top;
  transition: top 0.08s linear;
}

.kinetic-string__glow-core {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent, rgba(255, 255, 255, 0.9) 30%, rgba(255, 255, 255, 0.9) 70%, transparent);
  border-radius: 2px;
}

.kinetic-string__glow-aura {
  position: absolute;
  inset: -6px -12px;
  background: radial-gradient(ellipse 24px 70px at center, rgba(255, 200, 80, 0.35), transparent 70%);
  filter: blur(6px);
}

/* 拨盘容器：固定在屏幕中央，裁剪溢出 */
.kinetic-string__dial-wrapper {
  position: absolute;
  top: 50%;
  left: 12px;
  transform: translateY(-50%);
  height: 48px; /* 只显示一个条目的高度 */
  overflow: hidden;
  display: flex;
  align-items: center;
}

/* 拨盘：垂直排列所有条目，通过 translateY 滚动 */
.kinetic-string__dial {
  display: flex;
  flex-direction: column;
  transition: transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
}

/* 单个拨盘条目 */
.dial-item {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 48px;
  padding: 0 4px;
  transition: all 0.4s var(--ease-jelly);
  white-space: nowrap;
}

.dial-item__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(180, 140, 60, 0.3);
  flex-shrink: 0;
  transition: all 0.3s var(--ease-jelly);
}

.dial-item--active .dial-item__dot {
  background: rgba(255, 180, 50, 0.9);
  box-shadow: 0 0 10px rgba(255, 180, 50, 0.5);
  transform: scale(1.4);
}

.dial-item__title {
  font-family: 'JetBrains Mono', monospace;
  font-size: 13px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  transition: all 0.3s var(--ease-jelly);
}

.dial-item--active .dial-item__title {
  text-shadow: 0 0 16px rgba(255, 180, 50, 0.4);
}

.dial-item__kaomoji {
  font-size: 12px;
  opacity: 0;
  transform: translateX(-8px);
  transition: all 0.3s var(--ease-jelly);
}

.dial-item--active .dial-item__kaomoji {
  opacity: 0.6;
  transform: translateX(0);
}

/* 中心高光线：流光经过时在拨盘位置产生光晕 */
.kinetic-string__center-glow {
  position: absolute;
  top: 50%;
  left: -4px;
  width: 8px;
  height: 48px;
  transform: translateY(-50%);
  border-radius: 4px;
  background: transparent;
  transition: all 0.3s var(--ease-jelly);
}

.kinetic-string__center-glow--lit {
  background: rgba(255, 180, 50, 0.15);
  box-shadow: 0 0 20px rgba(255, 180, 50, 0.3), 0 0 40px rgba(255, 180, 50, 0.1);
}

/* 移动端隐藏 */
@media (max-width: 768px) {
  .kinetic-string {
    display: none;
  }
}
</style>
