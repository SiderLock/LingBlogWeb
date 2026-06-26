<script setup lang="ts">
import { ref } from 'vue';
import AppIcon from '../common/AppIcon.vue';
import { useSpotlight } from '../../composables/useSpotlight';

const githubUsername = 'SiderLock'; 
// 使用主题色
const themeColor = 'f59e42';
const heatmapUrl = `https://ghchart.rshah.org/${themeColor}/${githubUsername}`;

const isLoaded = ref(false);
const githubUrl = `https://github.com/${githubUsername}`;

const { mouseX, mouseY, isHovering, onMouseMove, onMouseEnter, onMouseLeave } = useSpotlight();

function handleMouseMove(e: MouseEvent) {
  const el = e.currentTarget as HTMLElement;
  onMouseMove(e, el);
  el.style.setProperty('--mouse-x', mouseX.value);
  el.style.setProperty('--mouse-y', mouseY.value);
  el.style.setProperty('--spotlight-opacity', isHovering.value ? '1' : '0');
}
</script>

<template>
  <a 
    :href="githubUrl" 
    target="_blank" 
    rel="noopener noreferrer"
    class="heatmap-glass-card spotlight-card"
    :class="{ 'is-loaded': isLoaded }"
    :title="`查看 ${githubUsername} 的 GitHub 主页`"
    @mousemove="handleMouseMove"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <div class="heatmap-header">
      <div class="header-title">
        <AppIcon name="github" :size="20" />
        <span>Global Contributions</span>
      </div>
      <div class="header-status">
        <div class="live-pulse"></div>
        <span>Real-time Sync</span>
      </div>
    </div>
    
    <div class="heatmap-body">
      <div v-show="!isLoaded" class="loading-skeleton">Loading GitHub Data...</div>
      <img 
        :src="heatmapUrl" 
        alt="GitHub Contributions Heatmap" 
        class="heatmap-svg"
        @load="isLoaded = true"
        :style="{ opacity: isLoaded ? 1 : 0 }"
        draggable="false"
      />
    </div>

    <div class="heatmap-footer">
      <span class="footer-text">点击查看完整主页</span>
      <AppIcon name="external-link" :size="14" class="footer-icon" />
    </div>
  </a>
</template>

<style scoped>
.heatmap-glass-card {
  width: 100%;
  background: rgba(20, 15, 25, 0.4);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 20px;
  padding: 24px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3), inset 0 0 0 1px rgba(245, 158, 66, 0.05);
  transition: transform 0.4s var(--ease-jelly, cubic-bezier(0.34, 1.56, 0.64, 1));
}

.heatmap-glass-card:hover {
  transform: translateY(-4px);
  border-color: rgba(245, 158, 66, 0.2);
}

.heatmap-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  padding-bottom: 12px;
}

.header-title {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #fff;
  font-family: 'JetBrains Mono', monospace;
  font-weight: 700;
}

.header-status {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.8rem;
  color: rgba(255, 255, 255, 0.4);
}

.live-pulse {
  width: 6px; height: 6px; border-radius: 50%;
  background-color: #f59e42;
  box-shadow: 0 0 8px #f59e42;
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% { transform: scale(0.9); opacity: 0.6; }
  50% { transform: scale(1.2); opacity: 1; box-shadow: 0 0 12px #f59e42; }
}

.heatmap-body {
  position: relative;
  min-height: 120px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.loading-skeleton {
  position: absolute;
  font-family: monospace;
  color: rgba(255, 255, 255, 0.3);
  animation: blink 1.5s infinite;
}

@keyframes blink { 50% { opacity: 0.3; } }

.heatmap-svg {
  width: 100%;
  height: auto;
  transition: opacity 0.5s ease;
  /* 使用滤镜让 SVG 完美融入深色模式 */
  filter: drop-shadow(0 0 4px rgba(245, 158, 66, 0.2));
}

/* 底部跳转提示 */
.heatmap-footer {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.05);
}

.footer-text {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.75rem;
  color: rgba(255, 255, 255, 0.4);
  transition: color 0.3s ease;
}

.footer-icon {
  color: rgba(255, 255, 255, 0.3);
  transition: all 0.3s ease;
}

.heatmap-glass-card:hover .footer-text {
  color: rgba(245, 158, 66, 0.8);
}

.heatmap-glass-card:hover .footer-icon {
  color: rgba(245, 158, 66, 0.8);
  transform: translate(2px, -2px);
}

.heatmap-glass-card:hover {
  cursor: pointer;
}
</style>