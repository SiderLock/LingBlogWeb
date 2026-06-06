<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from '../common/AppIcon.vue';
import type { BlogPostMeta } from '../../types/models';

const props = defineProps<{
  posts: BlogPostMeta[];
}>();

const stats = computed(() => {
  const published = props.posts.filter(p => p.published);
  const totalWords = published.reduce((sum, post) => sum + (post.wordCount ?? 0), 0);
  const tags = new Set<string>();
  published.forEach(post => {
    post.tags?.forEach((tag: string) => tags.add(tag));
  });

  const latestPost = [...published].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0];
  const latestDate = latestPost
    ? new Date(latestPost.updatedAt).toLocaleDateString('zh-CN')
    : '-';

  return [
    {
      icon: 'file-text',
      label: '文章总数',
      value: published.length,
      unit: '篇',
      color: 'var(--color-primary)',
      gradient: 'linear-gradient(135deg, #f59e42, #e67e22)',
    },
    {
      icon: 'align-left',
      label: '总字数',
      value: totalWords >= 1000 ? (totalWords / 1000).toFixed(1) : totalWords,
      unit: totalWords >= 1000 ? 'k' : '字',
      color: 'var(--color-secondary)',
      gradient: 'linear-gradient(135deg, #ff8a80, #f06292)',
    },
    {
      icon: 'tags',
      label: '标签数',
      value: tags.size,
      unit: '个',
      color: 'var(--color-accent)',
      gradient: 'linear-gradient(135deg, #ce93d8, #ba68c8)',
    },
    {
      icon: 'clock',
      label: '最近更新',
      value: latestDate,
      unit: '',
      compact: true,
      color: '#ffa726',
      gradient: 'linear-gradient(135deg, #ffb74d, #ffa726)',
    },
  ];
});
</script>

<template>
  <div class="stats-panel" :class="{ 'stats-panel--compact': posts.length < 4 }">
    <div
      v-for="stat in stats"
      :key="stat.label"
      class="stat-card card"
    >
      <div class="stat-icon" :style="{ background: stat.gradient }">
        <AppIcon :name="stat.icon" :size="24" />
      </div>
      <div class="stat-content">
        <div class="stat-value" :class="{ 'stat-value--compact': stat.compact }">
          {{ stat.value }}{{ stat.unit }}
        </div>
        <div class="stat-label">{{ stat.label }}</div>
      </div>
      <div class="stat-decoration"></div>
    </div>
  </div>
</template>

<style scoped>
.stats-panel {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: var(--spacing-lg);
  margin-bottom: var(--spacing-2xl);
}

.stats-panel--compact {
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  margin-bottom: var(--spacing-xl);
}

.stat-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--spacing-lg);
  padding: var(--spacing-xl);
  overflow: hidden;
  animation: stat-slide-in 0.5s ease-out backwards;
}

.stats-panel--compact .stat-card {
  padding: var(--spacing-lg);
}

.stat-card:nth-child(1) { animation-delay: 0.1s; }
.stat-card:nth-child(2) { animation-delay: 0.2s; }
.stat-card:nth-child(3) { animation-delay: 0.3s; }
.stat-card:nth-child(4) { animation-delay: 0.4s; }

@keyframes stat-slide-in {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.stat-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 60px;
  height: 60px;
  border-radius: var(--radius-lg);
  color: white;
  font-size: 1.5rem;
  flex-shrink: 0;
  box-shadow: var(--shadow-md);
  transition: all var(--transition-smooth);
}

.stat-icon i {
  display: block;
  line-height: 1;
}

.stat-card:hover .stat-icon {
  transform: rotate(5deg) scale(1.1);
  box-shadow: var(--shadow-lg);
}

.stat-content {
  flex: 1;
  z-index: 1;
}

.stat-value {
  font-size: var(--font-size-3xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-text-primary);
  line-height: 1.2;
  margin-bottom: var(--spacing-xs);
  transition: all var(--transition-base);
  overflow-wrap: anywhere;
}

.stat-value--compact {
  font-size: var(--font-size-2xl);
  white-space: nowrap;
}

.stat-label {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  font-weight: var(--font-weight-medium);
}

.stat-decoration {
  position: absolute;
  top: -20px;
  right: -20px;
  width: 100px;
  height: 100px;
  background: radial-gradient(circle, rgba(var(--color-primary-rgb), 0.1), transparent 70%);
  border-radius: 50%;
  pointer-events: none;
  transition: all var(--transition-slow);
}

.stat-card:hover .stat-decoration {
  transform: scale(1.5);
  opacity: 0.5;
}

.stat-card:hover {
  transform: translateY(-2px);
}

.stat-card:hover .stat-value {
  transform: scale(1.05);
  color: var(--color-primary);
}

/* 深色主题 */
:global(.dark-theme) .stat-card {
  background: rgba(37, 43, 59, 0.6);
  backdrop-filter: blur(10px);
}

:global(.dark-theme) .stat-icon {
  box-shadow: 
    var(--shadow-md),
    0 0 20px rgba(var(--color-primary-rgb), 0.3);
}

/* 移动端优化 */
@media (max-width: 768px) {
  .stats-panel {
    grid-template-columns: repeat(2, 1fr);
    gap: var(--spacing-sm);
    margin-bottom: var(--spacing-lg);
  }

  .stat-card {
    align-items: flex-start;
    gap: var(--spacing-sm);
    padding: var(--spacing-md);
  }

  .stat-icon {
    width: 40px;
    height: 40px;
    border-radius: var(--radius-md);
  }

  .stat-value {
    font-size: var(--font-size-xl);
    margin-bottom: 0;
  }

  .stat-value--compact {
    font-size: var(--font-size-lg);
  }

  .stat-label {
    font-size: var(--font-size-xs);
  }
}

@media (max-width: 480px) {
  .stats-panel {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
