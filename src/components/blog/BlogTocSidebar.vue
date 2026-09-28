<script setup lang="ts">
import ScrollArea from 'primevue/scrollarea';
import ScrollAreaContent from 'primevue/scrollareacontent';
import ScrollAreaHandle from 'primevue/scrollareahandle';
import ScrollAreaScrollbar from 'primevue/scrollareascrollbar';
import ScrollAreaViewport from 'primevue/scrollareaviewport';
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
      <!-- 滚动交给 PrimeVue 5 的 ScrollArea：自绘细滚动条 + 上下边缘渐进渐隐（mask），
           与全站「内容溶解」的边缘处理同一种画法。标题留在滚动区外，长目录滚动时不再被带走。 -->
      <ScrollArea mask class="blog-detail__toc-area">
        <ScrollAreaViewport>
          <ScrollAreaContent class="blog-detail__toc-list">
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
          </ScrollAreaContent>
        </ScrollAreaViewport>
        <ScrollAreaScrollbar orientation="vertical">
          <ScrollAreaHandle />
        </ScrollAreaScrollbar>
      </ScrollArea>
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
  top: var(--scene-sticky-offset, 80px);
  align-self: start;
  display: none;
}

@media (min-width: 900px) {
  .blog-detail__sidebar {
    display: block;
  }
}

.blog-detail__toc-sidebar {
  /* 两行网格而不是 flex：滚动区那一行用 minmax(0, 1fr) 才会被压成「确定尺寸」，
     视口主题里的 height:100% 才能解析成卡片剩余高度。
     用 flex 时（flex-basis: auto）浏览器不把收缩后的高度当确定值，视口会按内容撑到
     1500px 高、从卡片里溢出去且永不出现滚动条；flex-basis: 0 又会在短目录时把卡片压扁。 */
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: var(--spacing-xs);
  padding: var(--spacing-lg) var(--spacing-md);
  background: var(--public-surface, var(--surface-card-bg));
  border: 1px solid var(--public-border, var(--surface-card-border));
  border-radius: var(--surface-card-radius);
  box-shadow: var(--surface-card-shadow);
  max-height: calc(100vh - 140px);

  /* ScrollArea 令牌覆写：视口内边距归零（卡片自带 padding，指示器要贴住左缘）；
     句柄沿用原来的「细、低调、悬停点亮为强调色」语言 */
  --p-scrollarea-viewport-padding: 0;
  --p-scrollarea-scrollbar-size: 4px;
  --p-scrollarea-handle-background: color-mix(in srgb, var(--text-dim) 42%, transparent);
  --p-scrollarea-mask-fade-size: 28px;
}

/* 网格子项：必须能收缩到比内容矮，否则视口撑到目录全高、永远不出现滚动 */
.blog-detail__toc-area {
  min-height: 0;
}

/* 指示器与目录链接共用同一坐标系 —— useArticleToc 用 activeLink.offsetTop 定位指示器，
   它取的是最近定位祖先的坐标，所以这一层必须是 position: relative */
.blog-detail__toc-list {
  position: relative;
  display: grid;
  gap: var(--spacing-xs);
}

.blog-detail__toc-sidebar :deep(.p-scrollarea-handle) {
  transition: background var(--transition-fast);
}

.blog-detail__toc-sidebar :deep(.p-scrollarea-handle:hover) {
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
