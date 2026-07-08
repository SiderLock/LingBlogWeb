<script setup lang="ts">
import { TRACKS } from '../../data/tracks';

interface Props {
  currentTrack: number;
  isTransitioning?: boolean;
}

defineProps<Props>();
</script>

<template>
  <div class="track-indicator" :class="{ 'track-indicator--transitioning': isTransitioning }">
    <div class="track-indicator__dots">
      <!-- 高亮滑块：跟随当前轨道位置 -->
      <div
        class="track-indicator__slider"
        :style="{ transform: `translateX(${currentTrack * 12}px)` }"
      />
      <span
        v-for="track in TRACKS"
        :key="track.id"
        class="track-indicator__dot"
        :class="{ 'track-indicator__dot--active': track.id === currentTrack }"
      />
    </div>
    <span class="track-indicator__count">{{ currentTrack + 1 }}/{{ TRACKS.length }}</span>
    <span class="track-indicator__kaomoji">{{ TRACKS[currentTrack]?.kaomoji }}</span>
  </div>
</template>

<style scoped>
.track-indicator {
  position: fixed;
  bottom: 24px;
  right: 24px;
  z-index: 100;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: rgba(255, 255, 255, 0.8);
  backdrop-filter: blur(12px);
  border-radius: 20px;
  border: 1px solid rgba(0, 0, 0, 0.06);
  font-size: 13px;
  color: var(--color-text-secondary);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.track-indicator__dots {
  display: flex;
  gap: 4px;
  position: relative;
}

/* 高亮滑块：跟随当前轨道，果冻缓动 */
.track-indicator__slider {
  position: absolute;
  top: 0;
  left: 0;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-primary);
  opacity: 0.25;
  transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1);
  pointer-events: none;
}

.track-indicator__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-text-tertiary);
  opacity: 0.3;
  transition: all 0.3s ease;
}

.track-indicator__dot--active {
  opacity: 1;
  background: var(--color-primary);
  transform: scale(1.2);
}

/* 冷却期果冻反馈：轨道切换时活跃圆点产生挤压回弹 */
.track-indicator--transitioning .track-indicator__dot--active {
  animation: jelly-squish 0.6s ease-out;
}

@keyframes jelly-squish {
  0%   { transform: scale(1.2); }
  30%  { transform: scale(1.4, 0.8); }
  60%  { transform: scale(0.9, 1.3); }
  100% { transform: scale(1.2); }
}

.track-indicator__count {
  font-variant-numeric: tabular-nums;
  min-width: 24px;
  text-align: center;
}

.track-indicator__kaomoji {
  font-size: 14px;
}

/* 深色模式 */
:global([data-theme="dark"]) .track-indicator {
  background: rgba(36, 31, 26, 0.8);
  border-color: rgba(255, 255, 255, 0.1);
  color: var(--color-text-secondary);
}

@media (max-width: 768px) {
  .track-indicator {
    bottom: 16px;
    right: 16px;
    padding: 6px 10px;
    font-size: 12px;
  }
}
</style>
