<script setup lang="ts">
import { computed } from 'vue';
import Avatar from 'primevue/avatar';
import Button from 'primevue/button';
import AppIcon from '../common/AppIcon.vue';
import type { ProfileInfo } from '../../types/models';

interface Props {
  profile: ProfileInfo | null;
}

const props = defineProps<Props>();
const emit = defineEmits<{ (event: 'addFriendLink'): void }>();

const friendLinks = computed(() => props.profile?.friendLinks ?? []);
const friendCount = computed(() => friendLinks.value.length);

// 根据友链数量动态计算列数
const gridColumns = computed(() => {
  const count = friendCount.value;
  if (count === 0) return 1;
  if (count === 1) return 1;
  if (count === 2) return 2;
  if (count <= 4) return 2;
  if (count <= 6) return 3;
  return 3; // 最多3列
});

function friendDomain(url: string): string {
  try {
    return new URL(url).hostname;
  } catch (error) {
    console.warn('[friendDomain] malformed url', error);
    return url;
  }
}

function openLink(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}
</script>

<template>
  <aside class="friend-links card">
    <header class="friend-links__header">
      <div class="friend-links__title">
        <AppIcon name="link" :size="20" />
        <h3>友情链接</h3>
        <span class="friend-links__count" v-if="friendCount > 0">{{ friendCount }}</span>
      </div>
      <Button 
        text 
        rounded 
        severity="secondary"
        @click="emit('addFriendLink')" 
      >
        <template #icon>
          <AppIcon name="plus-circle" :size="20" />
        </template>
      </Button>
    </header>
    
    <div 
      v-if="friendLinks.length" 
      class="friend-links__grid"
      :style="{ 'grid-template-columns': `repeat(${gridColumns}, 1fr)` }"
    >
      <article 
        v-for="link in friendLinks" 
        :key="link.id" 
        class="friend-card"
        @click="openLink(link.url)"
      >
        <Avatar :image="link.avatar" shape="circle" size="large" class="friend-card__avatar" />
        <div class="friend-card__info">
          <h4 class="friend-card__name">{{ link.name }}</h4>
          <span class="friend-card__domain">{{ friendDomain(link.url) }}</span>
        </div>
      </article>
    </div>
    
    <div v-else class="friend-links__empty">
      <AppIcon name="users" :size="32" />
      <p>暂无友链</p>
      <small>点击右上角添加</small>
    </div>
  </aside>
</template>

<style scoped>
.friend-links {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-lg);
  padding: var(--spacing-xl);
  min-width: 280px;
  transition: all var(--transition-normal);
  position: relative;
  overflow: hidden;
}

.friend-links::before {
  content: '';
  position: absolute;
  top: -50%;
  right: -50%;
  width: 200px;
  height: 200px;
  background: radial-gradient(circle, rgba(var(--color-primary-rgb), 0.1), transparent);
  border-radius: 50%;
  transition: all var(--transition-slow);
}

.friend-links:hover::before {
  width: 300px;
  height: 300px;
  top: -60%;
  right: -60%;
}

.friend-links__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: var(--spacing-md);
  border-bottom: 2px solid var(--color-border);
}

.friend-links__title {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
}

.friend-links__title i {
  font-size: var(--font-size-xl);
  color: var(--color-primary);
}

.friend-links__title h3 {
  margin: 0;
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-bold);
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.friend-links__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  padding: 0 var(--spacing-xs);
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  color: white;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  border-radius: var(--radius-full);
  box-shadow: 0 2px 8px rgba(var(--color-primary-rgb), 0.3);
}

.friend-links__grid {
  display: grid;
  gap: var(--spacing-md);
  /* grid-template-columns 由 computed 动态设置 */
}

.friend-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-sm);
  padding: var(--spacing-lg);
  border-radius: var(--radius-lg);
  background: var(--color-surface-2);
  border: 2px solid var(--color-border);
  transition: all var(--transition-normal);
  cursor: pointer;
  position: relative;
  overflow: hidden;
}

.friend-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: -100%;
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, transparent, rgba(var(--color-primary-rgb), 0.1), transparent);
  transition: left 0.5s ease;
}

.friend-card:hover::before {
  left: 100%;
}

.friend-card:hover {
  transform: translateY(-4px);
  border-color: var(--color-primary);
  box-shadow: var(--shadow-lg), 0 0 0 1px rgba(var(--color-primary-rgb), 0.2);
  background: linear-gradient(135deg, rgba(var(--color-primary-rgb), 0.05), var(--color-surface-2));
}

.friend-card__avatar {
  transition: all var(--transition-normal);
  border: 3px solid transparent;
}

.friend-card:hover .friend-card__avatar {
  transform: scale(1.15) rotate(5deg);
  border-color: var(--color-primary);
  box-shadow: 0 8px 16px rgba(0, 0, 0, 0.2);
}

.friend-card__info {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-2xs);
  text-align: center;
  width: 100%;
}

.friend-card__name {
  margin: 0;
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text);
  transition: all var(--transition-fast);
  position: relative;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}

.friend-card:hover .friend-card__name {
  color: var(--color-primary);
  transform: scale(1.05);
}

.friend-card__domain {
  font-size: var(--font-size-xs);
  color: var(--color-text-tertiary);
  transition: color var(--transition-fast);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}

.friend-card:hover .friend-card__domain {
  color: var(--color-text-secondary);
}

.friend-links__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-sm);
  padding: var(--spacing-3xl) var(--spacing-xl);
  border-radius: var(--radius-lg);
  border: 2px dashed var(--color-border);
  color: var(--color-text-tertiary);
  text-align: center;
  transition: all var(--transition-normal);
}

.friend-links__empty i {
  font-size: 3rem;
  color: var(--color-text-quaternary);
  transition: all var(--transition-normal);
}

.friend-links__empty p {
  margin: 0;
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-semibold);
}

.friend-links__empty small {
  font-size: var(--font-size-sm);
  color: var(--color-text-quaternary);
}

.friend-links__empty:hover {
  border-color: var(--color-primary);
  background: var(--color-surface-2);
}

.friend-links__empty:hover i {
  transform: scale(1.1);
  color: var(--color-primary);
}

/* 响应式布局 */
@media (max-width: 1200px) {
  .friend-links__grid {
    grid-template-columns: repeat(2, 1fr) !important;
  }
}

@media (max-width: 768px) {
  .friend-links {
    min-width: unset;
    padding: var(--spacing-lg);
  }
  
  .friend-links__grid {
    grid-template-columns: repeat(2, 1fr) !important;
    gap: var(--spacing-sm);
  }
  
  .friend-card {
    padding: var(--spacing-md);
  }
  
  .friend-card__name {
    font-size: var(--font-size-sm);
  }
  
  .friend-card__domain {
    font-size: var(--font-size-xs);
  }
  
  /* 移动端减少动画复杂度 */
  .friend-links::before,
  .friend-card::before {
    display: none;
  }
  
  .friend-card:hover,
  .friend-card:hover .friend-card__avatar {
    transform: none;
  }
}

@media (max-width: 480px) {
  .friend-links__grid {
    grid-template-columns: 1fr !important;
  }
}

/* 深色主题适配 */
.dark-theme .friend-links {
  background: rgba(30, 35, 45, 0.8);
}

.dark-theme .friend-card {
  background: rgba(40, 46, 58, 0.6);
  border-color: rgba(255, 255, 255, 0.1);
}

.dark-theme .friend-card:hover {
  background: linear-gradient(135deg, rgba(var(--color-primary-rgb), 0.1), rgba(40, 46, 58, 0.8));
  border-color: var(--color-primary);
}

.dark-theme .friend-links__empty {
  background: rgba(25, 30, 38, 0.5);
  border-color: rgba(255, 255, 255, 0.1);
}

:global(.dark-theme) .friend-links__empty:hover {
  background: rgba(35, 40, 50, 0.7);
  border-color: var(--color-primary);
}
</style>
