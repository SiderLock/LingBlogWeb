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
  border: 1px solid rgba(var(--color-primary-rgb), 0.2);
  border-radius: var(--radius-full);
  font-weight: var(--font-weight-medium);
  cursor: pointer;
  transition: all var(--transition-smooth);
  border: none;
  outline: none;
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
  transform: translateY(-3px) scale(1.05);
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
  transform: translateY(-1px) scale(1.02);
  transition-duration: 0.1s;
}

/* 深色主题 */
:global(.dark-theme) .tag-item {
  background: linear-gradient(135deg,
    rgba(93, 173, 226, 0.1),
    rgba(155, 89, 182, 0.08)
  );
  border-color: rgba(93, 173, 226, 0.3);
}

:global(.dark-theme) .tag-item:hover {
  background: linear-gradient(135deg,
    rgba(93, 173, 226, 0.2),
    rgba(155, 89, 182, 0.15)
  );
  box-shadow:
    0 4px 12px rgba(93, 173, 226, 0.3),
    0 0 20px rgba(93, 173, 226, 0.15);
}

/* 动画入场效果 */
.tag-item {
  animation: tag-fade-in 0.4s ease-out backwards;
}

.tag-item:nth-child(1) { animation-delay: 0.05s; }
.tag-item:nth-child(2) { animation-delay: 0.1s; }
.tag-item:nth-child(3) { animation-delay: 0.15s; }
.tag-item:nth-child(4) { animation-delay: 0.2s; }
.tag-item:nth-child(5) { animation-delay: 0.25s; }
.tag-item:nth-child(n+6) { animation-delay: 0.3s; }

@keyframes tag-fade-in {
  from {
    opacity: 0;
    transform: scale(0.5) rotate(-5deg);
  }
  to {
    opacity: 1;
    transform: scale(1) rotate(0);
  }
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
  }
}
</style>
