<script setup lang="ts">
import { computed } from 'vue';

const trackNodes = [
  { title: 'Hero', kaomoji: '(｡･ω･｡)' },
  { title: 'Profile', kaomoji: '(✧◡✧)' },
  { title: 'Blog', kaomoji: '(￣▽￣)' },
  { title: 'Links', kaomoji: '(≧∇≦)' },
  { title: 'History', kaomoji: '(⌐■_■)' }
];

interface Props {
  scrollTop: number;
  scrollHeight: number;
  currentTrack: number;
}
const props = defineProps<Props>();

const glowY = computed(() => {
  if (!props.scrollHeight || props.scrollHeight <= 0) return 0;
  const progress = props.scrollTop / props.scrollHeight;
  const maxTop = 100 - (120 / window.innerHeight * 100);
  return Math.max(0, Math.min(progress * 100, maxTop));
});

const glowStyle = computed(() => ({ top: `${glowY.value}%` }));
</script>

<template>
  <div class="kinetic-string">
    <div class="kinetic-string__baseline"></div>

    <div class="kinetic-string__glow" :style="glowStyle">
      <div class="kinetic-string__glow-core"></div>
      <div class="kinetic-string__glow-aura"></div>
    </div>

    <div class="kinetic-string__nodes">
      <div 
        v-for="(node, index) in trackNodes" 
        :key="index"
        class="track-node"
        :class="{ 'is-active': currentTrack === index }"
        :style="{ top: `${index * 25}%` }"
      >
        <span class="node-kaomoji">{{ node.kaomoji }}</span>
        <span class="node-title">{{ node.title }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.kinetic-string {
  position: fixed; top: 0; left: 8%;
  width: 1px; height: 100vh;
  z-index: 50; pointer-events: none;
}
.kinetic-string__baseline {
  position: absolute; inset: 0; width: 1px; background: rgba(180, 140, 60, 0.1);
}
.kinetic-string__glow {
  position: absolute; left: -0.5px; width: 2px; height: 120px;
  transform: translateY(-60px); will-change: top;
}
.kinetic-string__glow-core {
  position: absolute; inset: 0;
  background: linear-gradient(180deg, transparent, #fff 50%, transparent); border-radius: 2px;
}
.kinetic-string__glow-aura {
  position: absolute; inset: -4px -8px;
  background: radial-gradient(ellipse 16px 60px at center, rgba(255, 200, 80, 0.4), transparent 70%);
  filter: blur(4px);
}

/* === 节点文字容器 === */
.kinetic-string__nodes {
  position: absolute; inset: 0; width: 100px;
}
.track-node {
  position: absolute; left: 16px;
  transform: translateY(-50%);
  display: flex; flex-direction: column;
  
  /* 默认：虚化、缩小、压暗 */
  opacity: 0.25;
  filter: blur(2px);
  transform: translateY(-50%) scale(0.85);
  transform-origin: left center;
  transition: all 0.5s var(--ease-jelly);
}

/* 激活状态：清晰、放大、提亮 */
.track-node.is-active {
  opacity: 1;
  filter: blur(0px);
  transform: translateY(-50%) scale(1.1);
}

.node-kaomoji {
  font-size: 14px;
  color: rgba(255, 220, 150, 0.9);
  text-shadow: 0 0 10px rgba(255, 180, 50, 0.4);
}
.node-title {
  font-family: 'JetBrains Mono', sans-serif;
  font-size: 12px; font-weight: 700;
  color: #fff; text-transform: uppercase;
  letter-spacing: 0.1em; margin-top: 4px;
}
@media (max-width: 768px) { .kinetic-string { display: none; } }
</style>
