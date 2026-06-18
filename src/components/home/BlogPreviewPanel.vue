<script setup lang="ts">
import Button from 'primevue/button';
import Tag from 'primevue/tag';
import CardCarousel from '../common/CardCarousel.vue';
import type { BlogPostMeta } from '../../types/models';

interface Props {
  posts: BlogPostMeta[];
}

const props = defineProps<Props>();
const emit = defineEmits<{
  (event: 'open', slug: string): void;
  (event: 'viewAll'): void;
}>();

function openPost(slug: string) {
  emit('open', slug);
}
</script>

<template>
  <div class="preview card card-shine">
    <div v-if="props.posts.length" class="preview__carousel">
      <CardCarousel :total="props.posts.length">
        <template #header>
          <div class="preview__header">
            <div>
              <h2>最新发布</h2>
              <p class="preview__subtitle">自动生成并按时间排序的博客内容</p>
            </div>
            <Button label="查看全部" outlined @click="emit('viewAll')" />
          </div>
        </template>

        <template #default="{ index }">
          <article class="preview__item" @click="openPost(props.posts[index].slug)">
            <div class="preview__meta">
              <h3 class="preview__title">{{ props.posts[index].title }}</h3>
              <p class="preview__summary">{{ props.posts[index].summary }}</p>
              <div class="preview__tags">
                <Tag
                  v-for="tag in props.posts[index].tags"
                  :key="tag"
                  :value="tag"
                  severity="info"
                  rounded
                />
              </div>
            </div>
            <div class="preview__time">
              <span class="preview__date">{{ new Date(props.posts[index].createdAt).toLocaleDateString() }}</span>
              <Button label="阅读全文" text size="small" @click.stop="openPost(props.posts[index].slug)" />
            </div>
          </article>
        </template>
      </CardCarousel>
    </div>

    <div v-else class="preview__empty">
      <header class="preview__header">
        <div>
          <h2>最新发布</h2>
          <p class="preview__subtitle">自动生成并按时间排序的博客内容</p>
        </div>
      </header>
      <p>暂时还没有文章，快去管理后台发布第一篇内容吧。</p>
    </div>
  </div>
</template>

<style scoped>
.preview {
  padding: var(--spacing-xl);
  display: grid;
  gap: var(--spacing-xl);
  min-height: 390px;
  transition: all var(--transition-normal);
  position: relative;
  overflow: hidden;
}

.preview::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 4px;
  background: linear-gradient(90deg, transparent, #f59e42, #ff8a80, transparent);
  transform: translateX(-100%);
  transition: transform 0.6s ease;
}

.preview:hover::before {
  transform: translateX(100%);
}

.preview:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow-xl);
  border-color: rgba(245, 158, 66, 0.3);
}

.preview__header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--spacing-lg);
  flex: 1;
}

.preview__header h2 {
  margin: 0;
  font-size: var(--font-size-2xl);
  font-weight: 700;
  background: linear-gradient(135deg, #f59e42, #ff8a80);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.preview__subtitle {
  margin: var(--spacing-xs) 0 0;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}

.preview__item {
  display: flex;
  justify-content: space-between;
  gap: var(--spacing-lg);
  padding: var(--spacing-lg);
  padding-bottom: var(--spacing-lg);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: all var(--transition-normal);
  position: relative;
  border-bottom: 1px solid var(--color-border-light);
}

.preview__item::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  background: linear-gradient(180deg, #f59e42, #ff8a80);
  transform: scaleY(0);
  transition: transform var(--transition-normal);
}

.preview__item:hover {
  background: rgba(245, 158, 66, 0.04);
  box-shadow: var(--shadow-sm);
  border-color: rgba(245, 158, 66, 0.2);
}

.preview__item:hover::before {
  transform: scaleY(1);
}

.preview__title {
  margin: 0;
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
  transition: all var(--transition-normal);
  position: relative;
  display: inline-block;
}

.preview__title::after {
  content: '';
  position: absolute;
  bottom: -2px;
  left: 0;
  width: 0;
  height: 2px;
  background: linear-gradient(90deg, #f59e42, #ff8a80);
  transition: width var(--transition-normal);
}

.preview__item:hover .preview__title {
  color: #f59e42;
}

.preview__item:hover .preview__title::after {
  width: 100%;
}

.preview__summary {
  margin: var(--spacing-sm) 0;
  color: var(--color-text-secondary);
  line-height: var(--line-height-relaxed);
  font-size: var(--font-size-base);
  font-weight: 450;
  transition: color var(--transition-fast);
}

.preview__item:hover .preview__summary {
  color: var(--color-text-primary);
}

.preview__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-xs);
}

.preview__tags :deep(.p-tag) {
  transition: all var(--transition-fast);
}

.preview__item:hover .preview__tags :deep(.p-tag) {
  transform: scale(1.05);
  box-shadow: var(--shadow-sm);
}

.preview__time {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--spacing-xs);
  min-width: 130px;
  color: var(--color-text-tertiary);
  font-size: var(--font-size-sm);
}

.preview__empty {
  display: grid;
  place-items: center;
  gap: var(--spacing-xl);
  color: var(--color-text-secondary);
  border: 2px dashed var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--spacing-3xl);
  text-align: center;
  transition: all var(--transition-normal);
}

.preview__empty:hover {
  border-color: rgba(245, 158, 66, 0.4);
  background: rgba(245, 158, 66, 0.02);
}

@media (max-width: 960px) {
  .preview__item {
    flex-direction: column;
  }

  .preview__time {
    flex-direction: row;
    justify-content: space-between;
    width: 100%;
  }
}

@media (max-width: 600px) {
  .preview {
    padding: var(--spacing-lg);
  }
  
  .preview::before,
  .preview__item::before {
    display: none;
  }
  
  .preview:hover,
  .preview__item:hover {
    transform: none;
  }
  
  .preview__title::after {
    display: none;
  }
}

/* ============ 深色模式优化 ============ */
[data-theme="dark"] .preview.card {
  background: linear-gradient(135deg, 
    rgba(36, 31, 26, 0.9), 
    rgba(46, 40, 34, 0.9));
  backdrop-filter: blur(12px) saturate(120%);
  -webkit-backdrop-filter: blur(12px) saturate(120%);
  border: 1px solid rgba(255, 179, 105, 0.2);
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4);
}

[data-theme="dark"] .preview__item {
  border-color: rgba(255, 179, 105, 0.2);
}

[data-theme="dark"] .preview__item:hover {
  background: rgba(255, 179, 105, 0.1);
  border-color: rgba(255, 179, 105, 0.3);
}

[data-theme="dark"] .preview__title {
  color: #ffffff;
  text-shadow: 0 1px 2px rgba(0,0,0,0.5);
  font-weight: 600;
}

[data-theme="dark"] .preview__item:hover .preview__title {
  color: var(--color-primary);
}

[data-theme="dark"] .preview__summary {
  color: rgba(255, 255, 255, 0.85);
  font-weight: 400;
}

[data-theme="dark"] .preview__item:hover .preview__summary {
  color: #ffffff;
}

[data-theme="dark"] .preview__date {
  color: rgba(255, 255, 255, 0.7);
}

[data-theme="dark"] .preview__empty {
  border-color: rgba(255, 179, 105, 0.2);
  color: rgba(255, 255, 255, 0.6);
}

[data-theme="dark"] .preview__empty:hover {
  border-color: rgba(255, 179, 105, 0.3);
  background: rgba(255, 179, 105, 0.05);
}
</style>
