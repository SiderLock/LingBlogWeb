<script setup lang="ts">
import { ArrowRight } from '@lucide/vue';
import type { BlogPostMeta } from '../../types/models';

defineProps<{
  posts: BlogPostMeta[];
}>();

const emit = defineEmits<{ (e: 'open', slug: string): void }>();
</script>

<template>
  <section v-if="posts.length" class="related-posts" aria-label="相关文章">
    <h2 class="related-posts__heading">相关文章</h2>
    <div class="related-posts__grid">
      <button
        v-for="item in posts"
        :key="item.slug"
        type="button"
        class="related-posts__card sheen-sweep"
        @click="emit('open', item.slug)"
      >
        <img
          v-if="item.cover"
          class="related-posts__thumb"
          :src="item.cover"
          :alt="''"
          loading="lazy"
          decoding="async"
        />
        <div class="related-posts__info">
          <span class="related-posts__title">{{ item.title }}</span>
          <small class="related-posts__summary">{{ item.summary }}</small>
        </div>
        <ArrowRight :size="16" class="related-posts__arrow" />
      </button>
    </div>
  </section>
</template>

<style scoped>
/* 卡片基调与 BlogPostNav 的卡片同族（surface-card token 族），刻意各自持有 */
.related-posts__heading {
  margin: 0 0 var(--spacing-md);
  color: var(--text-main);
  font-size: var(--font-size-xl);
}

.related-posts__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: var(--spacing-md);
}

.related-posts__card {
  display: flex;
  align-items: flex-start;
  gap: var(--spacing-sm);
  padding: var(--spacing-lg);
  border: 1px solid var(--surface-card-border);
  border-radius: var(--surface-card-radius);
  background: var(--surface-card-bg);
  box-shadow: inset 0 1px 0 var(--surface-card-highlight);
  color: var(--text-main);
  cursor: pointer;
  text-align: left;
  transition: border-color var(--transition-normal), box-shadow var(--transition-normal), transform var(--transition-normal), scale 0.2s var(--ease-out-expo);
}

.related-posts__info {
  display: grid;
  gap: var(--spacing-xs);
  flex: 1;
  min-width: 0;
}

.related-posts__thumb {
  width: 48px;
  height: 48px;
  flex-shrink: 0;
  object-fit: cover;
  border-radius: 10px;
  border: 1px solid var(--surface-card-border);
  background: var(--surface-card-bg-strong);
}

.related-posts__title {
  font-weight: var(--font-weight-semibold);
  font-size: var(--font-size-base);
  line-height: var(--line-height-snug);
}

.related-posts__summary {
  color: var(--text-muted);
  line-height: var(--reading-line-height, var(--line-height-relaxed));
  font-size: var(--font-size-sm);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.related-posts__arrow {
  flex-shrink: 0;
  color: var(--text-dim);
  transition: all var(--transition-fast);
  margin-top: 2px;
}

.related-posts__card:active { scale: var(--press-sink-soft); transition-duration: var(--press-in); transition-timing-function: var(--ease-standard); }

.related-posts__card:hover {
  border-color: var(--surface-card-border-hover);
  box-shadow: var(--surface-card-shadow-hover);
  transform: translateY(-3px);
}

.related-posts__card:hover .related-posts__arrow {
  color: var(--accent);
  transform: translateX(4px);
}
</style>
