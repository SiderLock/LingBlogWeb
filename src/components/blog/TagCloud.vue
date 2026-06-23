<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import AppIcon from '../common/AppIcon.vue';

interface Tag {
  name: string;
  count: number;
}

const props = defineProps<{
  tags: Record<string, number>;
}>();

const router = useRouter();

const tagList = computed(() => {
  const tags: Tag[] = Object.entries(props.tags).map(([name, count]) => ({
    name,
    count,
  }));
  return tags.sort((a, b) => b.count - a.count);
});

const maxCount = computed(() => Math.max(...tagList.value.map(t => t.count), 1));

function getTagSize(count: number): number {
  const minSize = 0.8;
  const maxSize = 1.35;
  return minSize + ((count / maxCount.value) * (maxSize - minSize));
}

function getTagColor(count: number): string {
  const ratio = count / maxCount.value;
  if (ratio > 0.7) return 'var(--color-primary)';
  if (ratio > 0.4) return 'var(--color-secondary)';
  return 'var(--color-accent)';
}

function handleTagClick(tagName: string) {
  // 导航到博客列表页并筛选标签
  router.push({
    name: 'Blog',
    query: { tag: tagName },
  });
}
</script>

<template>
  <div class="tag-cloud card">
    <h3 class="tag-cloud__title">
      <AppIcon name="tags" :size="20" />
      标签云
    </h3>
    <div class="tag-cloud__content">
      <button
        v-for="tag in tagList"
        :key="tag.name"
        class="tag-item"
        :style="{
          fontSize: `${getTagSize(tag.count)}rem`,
          '--tag-color': getTagColor(tag.count),
        }"
        @click="handleTagClick(tag.name)"
      >
        {{ tag.name }}
        <span class="tag-count">({{ tag.count }})</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.tag-cloud {
  --tag-radius-adaptive: clamp(14px, 4.8vw, 22px);
  padding: var(--spacing-xl);
}

.tag-cloud__title {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  margin: 0 0 var(--spacing-lg) 0;
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
}

.tag-cloud__title i {
  color: var(--color-primary);
}

.tag-cloud__content {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
  align-items: center;
  justify-content: flex-start;
  padding: var(--spacing-md) 0 0;
}

.tag-item {
  position: relative;
  display: inline-flex;
  align-items: baseline;
  gap: var(--spacing-xs);
  padding: var(--spacing-sm) var(--spacing-md);
  background: linear-gradient(135deg, 
    rgba(var(--color-primary-rgb), 0.08), 
    rgba(var(--color-secondary-rgb), 0.05)
  );
  color: var(--tag-color);
  border: 1px solid rgba(var(--color-primary-rgb), 0.18);
  border-radius: var(--tag-radius-adaptive);
  font-weight: var(--font-weight-medium);
  font-family: var(--font-family-subtitle);
  cursor: pointer;
  transition: background-color var(--transition-base), box-shadow var(--transition-base), transform var(--transition-base), color var(--transition-base);
  outline: none;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.42);
}

.tag-item::before {
  content: '#';
  opacity: 0.6;
}

.tag-count {
  font-size: 0.75em;
  opacity: 0.7;
}

.tag-item:hover {
  transform: translateY(-1px);
  background: linear-gradient(135deg,
    rgba(var(--color-primary-rgb), 0.15),
    rgba(var(--color-secondary-rgb), 0.1)
  );
  box-shadow: 
    0 4px 12px rgba(var(--color-primary-rgb), 0.2),
    0 0 20px rgba(var(--color-primary-rgb), 0.1);
  border-color: rgba(var(--color-primary-rgb), 0.4);
}

.tag-item:active {
  transform: translateY(0);
  transition-duration: 0.1s;
}

/* 深色主题 */
:global([data-theme="dark"]) .tag-item,
:global(.dark-theme) .tag-item {
  background: linear-gradient(135deg, rgba(255, 179, 105, 0.12), rgba(255, 179, 167, 0.08));
  border-color: rgba(255, 179, 105, 0.22);
  color: #ffd0a3;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

:global([data-theme="dark"]) .tag-item:hover,
:global(.dark-theme) .tag-item:hover {
  background: linear-gradient(135deg, rgba(255, 179, 105, 0.18), rgba(255, 179, 167, 0.12));
  box-shadow: 0 4px 12px rgba(255, 179, 105, 0.18);
}

:global([data-theme="dark"]) .tag-cloud__title,
:global(.dark-theme) .tag-cloud__title {
  color: var(--color-text-primary);
}

/* 移动端优化 */
@media (max-width: 768px) {
  .tag-cloud {
    padding: var(--spacing-lg);
  }

  .tag-cloud__content {
    gap: var(--spacing-sm);
    padding: var(--spacing-sm) 0 0;
  }

  .tag-item {
    font-size: var(--font-size-sm) !important;
    min-height: 40px;
    border-radius: clamp(16px, 5.8vw, 24px);
  }
}
</style>
