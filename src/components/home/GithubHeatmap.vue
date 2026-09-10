<script setup lang="ts">
import { ref } from 'vue';
import AppIcon from '../common/AppIcon.vue';
import { useSpotlight } from '../../composables/useSpotlight';
import { GITHUB_HEATMAP_URL, GITHUB_PROFILE_URL, GITHUB_USERNAME } from '../../data/homeMedia';

const isLoaded = ref(false);
const hasError = ref(false);

const { onMouseMove, onMouseEnter, onMouseLeave } = useSpotlight();

function handleMouseMove(e: MouseEvent) {
  onMouseMove(e, e.currentTarget as HTMLElement);
}
</script>

<template>
  <a 
    :href="GITHUB_PROFILE_URL"
    target="_blank" 
    rel="noopener noreferrer"
    class="heatmap-glass-card spotlight-card"
    :class="{ 'is-loaded': isLoaded }"
    :title="`查看 ${GITHUB_USERNAME} 的 GitHub 主页`"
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
        <span>12H Cache Sync</span>
      </div>
    </div>
    
    <div class="heatmap-body">
      <div v-show="!isLoaded && !hasError" class="loading-skeleton">Loading GitHub Data...</div>
      <div v-if="hasError" class="loading-skeleton loading-skeleton--error">GitHub 数据暂时不可用</div>
      <img
        v-show="!hasError"
        :src="GITHUB_HEATMAP_URL"
        alt="GitHub Contributions Heatmap"
        class="heatmap-svg"
        width="663"
        height="104"
        loading="eager"
        decoding="async"
        fetchpriority="low"
        referrerpolicy="no-referrer"
        @load="isLoaded = true"
        @error="hasError = true"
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
  display: block;
  box-sizing: border-box;
  width: 100%;
  color: inherit;
  text-decoration: none;
  background: var(--surface-card-bg);
  -webkit-backdrop-filter: blur(var(--surface-card-blur)) saturate(136%);
  backdrop-filter: blur(var(--surface-card-blur)) saturate(136%);
  border: 1px solid var(--surface-card-border);
  border-radius: var(--surface-card-radius);
  padding: 24px;
  box-shadow: var(--surface-card-shadow);
  transition:
    transform 0.42s var(--ease-out-expo),
    border-color 0.3s var(--ease-standard),
    box-shadow 0.36s var(--ease-standard);
}

.heatmap-glass-card:hover {
  transform: translateY(-4px);
  border-color: var(--surface-card-border-hover);
  box-shadow: var(--surface-card-shadow-hover);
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
  color: var(--text-main);
  font-family: 'JetBrains Mono', monospace;
  font-weight: 700;
}

.header-status {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.8rem;
  color: var(--text-dim);
}

.live-pulse {
  width: 6px; height: 6px; border-radius: 50%;
  background-color: var(--accent);
  box-shadow: 0 0 8px color-mix(in srgb, var(--accent) 70%, transparent);
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% { transform: scale(0.9); opacity: 0.6; }
  50% { transform: scale(1.2); opacity: 1; box-shadow: 0 0 12px color-mix(in srgb, var(--accent) 70%, transparent); }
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
  color: var(--text-dim);
  animation: blink 1.5s infinite;
}

.loading-skeleton--error {
  color: var(--color-warning);
}

@keyframes blink { 50% { opacity: 0.3; } }

.heatmap-svg {
  width: 100%;
  height: auto;
  transition: opacity 0.5s ease;
  /* 使用滤镜让 SVG 完美融入当前主题 */
  filter: drop-shadow(0 0 4px color-mix(in srgb, var(--accent) 16%, transparent));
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
  color: var(--text-dim);
  transition: color 0.3s ease;
}

.footer-icon {
  color: var(--text-dim);
  transition: all 0.3s ease;
}

.heatmap-glass-card:hover .footer-text {
  color: var(--accent);
}

.heatmap-glass-card:hover .footer-icon {
  color: var(--accent);
  transform: translate(2px, -2px);
}

.heatmap-glass-card:hover {
  cursor: pointer;
}

@media (max-width: 768px) {
  .heatmap-header {
    gap: 10px;
    margin-bottom: 8px;
    padding-bottom: 8px;
  }

  .header-title {
    gap: 7px;
    font-size: 0.78rem;
  }

  .header-status {
    gap: 5px;
    font-size: 0.66rem;
  }

  .heatmap-body {
    min-height: 64px;
    /* 贡献图是 663×104 的固定画布：小屏等比缩到 390 宽会把格子压成 3px，
       既点不中也看不出深浅。改为保留可读的最小宽度 + 容器内横向滚动，
       两端用 mask 渐隐，滚动到边界时不会出现"半格"的硬切口。 */
    justify-content: flex-start;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
    -webkit-mask-image: var(--edge-fade-x);
    mask-image: var(--edge-fade-x);
  }

  .heatmap-body::-webkit-scrollbar {
    display: none;
  }

  .heatmap-svg {
    /* 21 周可见即可读；663 是原生宽度，缩到 560 仍保证格子 ≥ 7px */
    width: 560px;
    min-width: 560px;
    flex: 0 0 auto;
  }

  .heatmap-footer {
    margin-top: 8px;
    padding-top: 8px;
  }

  .footer-text {
    font-size: 0.68rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .heatmap-glass-card,
  .heatmap-svg,
  .footer-icon {
    transition: none;
  }
}
</style>
