<script setup lang="ts">
import { ArrowLeft, ArrowRight } from '@lucide/vue';
import type { BlogPostMeta } from '../../types/models';

defineProps<{
  previous: BlogPostMeta | null;
  next: BlogPostMeta | null;
}>();

const emit = defineEmits<{ (e: 'open', slug: string): void }>();
</script>

<template>
  <div v-if="previous || next" class="post-nav">
    <button
      v-if="previous"
      type="button"
      class="post-nav__item sheen-sweep"
      @click="emit('open', previous.slug)"
    >
      <span class="post-nav__label">
        <ArrowLeft :size="14" />
        上一篇
      </span>
      <strong class="post-nav__title">{{ previous.title }}</strong>
    </button>
    <button
      v-if="next"
      type="button"
      class="post-nav__item post-nav__item--next sheen-sweep"
      @click="emit('open', next.slug)"
    >
      <span class="post-nav__label">
        下一篇
        <ArrowRight :size="14" />
      </span>
      <strong class="post-nav__title">{{ next.title }}</strong>
    </button>
  </div>
</template>

<style scoped>
/* 卡片基调与 BlogRelatedPosts 的卡片同族（surface-card token 族），刻意各自持有 */
.post-nav {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: var(--spacing-lg);
}

.post-nav__item {
  display: grid;
  gap: var(--spacing-xs);
  padding: var(--spacing-lg) var(--spacing-xl);
  border: 1px solid var(--surface-card-border);
  border-radius: var(--surface-card-radius);
  background: var(--surface-card-bg);
  box-shadow: inset 0 1px 0 var(--surface-card-highlight);
  color: var(--text-main);
  cursor: pointer;
  text-align: left;
  transition: border-color var(--transition-normal), box-shadow var(--transition-normal), transform var(--transition-normal), scale 0.2s var(--ease-out-expo);
}

.post-nav__item--next {
  text-align: right;
}

.post-nav__label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--text-dim);
  font-size: var(--font-size-sm);
}

/* 箭头微动效：悬停时指向阅读方向轻推，与 BlogRelatedPosts 的箭头语言一致 */
.post-nav__label svg {
  transition: transform var(--transition-fast);
}

.post-nav__item:hover .post-nav__label svg {
  transform: translateX(-2px);
}

.post-nav__item--next:hover .post-nav__label svg {
  transform: translateX(2px);
}

@media (prefers-reduced-motion: reduce) {
  .post-nav__label svg {
    transition: none;
  }
}

.post-nav__title {
  font-size: var(--font-size-base);
  line-height: var(--line-height-snug);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.post-nav__item:active { scale: var(--press-sink-soft); transition-duration: var(--press-in); transition-timing-function: var(--ease-standard); }

.post-nav__item:hover {
  border-color: var(--surface-card-border-hover);
  box-shadow: var(--surface-card-shadow-hover);
  transform: translateY(-3px);
}
</style>
