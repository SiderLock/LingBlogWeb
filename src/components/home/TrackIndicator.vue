<script setup lang="ts">
import { TRACKS } from '../../data/tracks';

interface Props {
  currentTrack: number;
}

defineProps<Props>();
</script>

<template>
  <div class="track-indicator">
    <div class="track-indicator__dots">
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
