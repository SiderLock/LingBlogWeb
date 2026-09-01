<script setup lang="ts">
import type { TocItem } from '../../composables/useArticleToc';

defineProps<{
  items: TocItem[];
  activeId: string;
}>();

const emit = defineEmits<{ (e: 'navigate', id: string): void }>();
</script>

<template>
  <aside class="blog-detail__sidebar">
    <nav v-if="items.length" class="blog-detail__toc-sidebar" aria-label="文章目录">
      <strong class="blog-detail__toc-title">目录</strong>
      <div class="toc-indicator"></div>
      <a
        v-for="item in items"
        :key="item.id"
        :href="`#${item.id}`"
        class="toc-link"
        :class="[
          `toc-link--level-${item.level}`,
          { 'toc-link--active': activeId === item.id }
        ]"
        @click.prevent="emit('navigate', item.id)"
      >
        {{ item.text }}
      </a>
    </nav>
  </aside>
</template>

<style scoped>
/* Desktop TOC sidebar */
.blog-detail__sidebar {
  /* 跟随视口渐进加宽：窄 PC 保 180px，宽屏最多 220px，
     与正文列同步吸收详情页加宽后的空间 */
  flex: 0 0 clamp(180px, 13vw, 220px);
  position: sticky;
  top: 80px;
  align-self: start;
  display: none;
}

@media (min-width: 900px) {
  .blog-detail__sidebar {
    display: block;
  }
}

.blog-detail__toc-sidebar {
  display: grid;
  gap: var(--spacing-xs);
  padding: var(--spacing-lg) var(--spacing-md);
  background: var(--public-surface, var(--surface-card-bg));
  border: 1px solid var(--public-border, var(--surface-card-border));
  border-radius: var(--surface-card-radius);
  box-shadow: var(--surface-card-shadow);
  max-height: calc(100vh - 140px);
  overflow-y: auto;
  position: relative;
  /* 细滚动条：透明轨道融入卡片，悬停点亮为强调色 */
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--text-dim) 42%, transparent) transparent;
}

.blog-detail__toc-sidebar::-webkit-scrollbar {
  width: 6px;
}

.blog-detail__toc-sidebar::-webkit-scrollbar-track {
  background: transparent;
}

.blog-detail__toc-sidebar::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--text-dim) 42%, transparent);
  border-radius: 999px;
}

.blog-detail__toc-sidebar::-webkit-scrollbar-thumb:hover {
  background: color-mix(in srgb, var(--accent) 55%, transparent);
}

.blog-detail__toc-title {
  color: var(--text-main);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  text-transform: uppercase;
  letter-spacing: var(--letter-spacing-wider);
  margin-bottom: var(--spacing-xs);
}

.toc-link {
  color: var(--text-muted);
  text-decoration: none;
  line-height: var(--line-height-relaxed);
  font-size: var(--font-size-sm);
  padding: 3px 0 3px 10px;
  border-left: 2px solid transparent;
  transition: color var(--transition-fast), border-color var(--transition-fast), transform var(--transition-fast);
}

.toc-link:hover {
  color: var(--accent);
  transform: translateX(2px);
}

/* 弹簧曲线指示器：CSS 合成层驱动，静止时没有 JS 帧循环 */
.toc-indicator {
  position: absolute;
  left: 0;
  top: 0;
  width: 2px;
  height: 0;
  opacity: 0;
  background: var(--accent);
  border-radius: 0 1px 1px 0;
  pointer-events: none;
  z-index: 1;
  transition:
    transform 420ms var(--ease-spring),
    height 420ms var(--ease-spring),
    opacity var(--transition-fast);
}

.toc-link--active {
  color: var(--accent);
  font-weight: var(--font-weight-semibold);
}

.toc-link--level-3 {
  padding-left: 24px;
  font-size: var(--font-size-xs);
}
</style>
