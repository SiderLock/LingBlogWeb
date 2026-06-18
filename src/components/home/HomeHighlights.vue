<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import Button from 'primevue/button';
import AppIcon from '../common/AppIcon.vue';
import CardCarousel from '../common/CardCarousel.vue';
import type { BlogPostMeta, ProfileInfo, SiteConfig } from '../../types/models';

interface Props {
  posts: BlogPostMeta[];
  profile: ProfileInfo | null;
  config: SiteConfig | null;
  variant?: 'default' | 'sidebar';
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'default',
});
const emit = defineEmits<{ (event: 'navigate', payload: { slug?: string; route?: string; search?: string }): void }>();
const router = useRouter();

const primaryHighlights = computed(() => {
  return [
    {
      id: 'knowledge',
      icon: 'book-open',
      title: '知识分享',
      description: '探索有趣的知识和见解',
      summary: '这里会分享一些有意思的东西和小知识',
      searchTag: '知识分享',
    },
    {
      id: 'projects',
      icon: 'code',
      title: '个人项目',
      description: '创意与实践的结晶',
      summary: '展示个人开发的项目和作品',
      searchTag: '个人项目',
    },
    {
      id: 'resources',
      icon: 'star',
      title: '有趣资源',
      description: '精选推荐与收藏',
      summary: '收集和分享有趣的网站与资源',
      searchTag: '有趣资源',
    },
  ];
});

function navigateToSearch(searchTag: string) {
  router.push({
    name: 'Blog',
    query: { search: searchTag }
  });
}

const timelinePosts = computed(() => props.posts.slice(0, 4));

const friendSpotlight = computed(() => props.profile?.friendLinks?.slice(0, 6) ?? []);

function formatDate(input: string) {
  if (!input) {
    return '未标注';
  }
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(input));
}

function openExternal(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

function getInitial(name: string): string {
  return name.trim().slice(0, 1).toUpperCase() || 'L';
}
</script>

<template>
  <section :class="['highlights', `highlights--${props.variant}`]">
    <header class="highlights__header">
      <h2 class="highlights__title">快捷导航</h2>
    </header>

    <div class="highlights__grid">
      <article v-for="card in primaryHighlights" :key="card.id" class="highlight-card card card-shine">
        <div class="highlight-card__icon">
          <AppIcon :name="card.icon" :size="32" />
        </div>
        <h3 class="highlight-card__title">{{ card.title }}</h3>
        <p class="highlight-card__description">{{ card.description }}</p>
        <p class="highlight-card__summary">{{ card.summary }}</p>
        <Button
          label="查看详情"
          text
          class="highlight-card__button"
          @click="navigateToSearch(card.searchTag)"
        >
          <template #icon>
            <AppIcon name="arrow-right" :size="16" />
          </template>
        </Button>
      </article>
    </div>

    <div class="highlights__secondary">
      <article class="secondary-card card card-shine">
        <header class="secondary-card__header">
          <AppIcon name="clock" :size="20" />
          <h3>最近更新</h3>
        </header>
        <ul class="timeline-list">
          <li v-for="post in timelinePosts" :key="post.slug" class="timeline-item">
            <span class="timeline-item__date">{{ formatDate(post.createdAt) }}</span>
            <button type="button" class="timeline-item__content" @click="emit('navigate', { slug: post.slug })">
              <h4>{{ post.title }}</h4>
              <p>{{ post.summary }}</p>
            </button>
          </li>
          <li v-if="timelinePosts.length === 0" class="timeline-empty">
            还没有文章，发布后这里会自动展示。
          </li>
        </ul>
      </article>

      <article class="secondary-card friend-card card card-shine">
        <CardCarousel
          v-if="friendSpotlight.length > 0"
          :total="friendSpotlight.length"
          :auto-play="true"
          :interval="6000"
        >
          <template #header>
            <div class="secondary-card__header" style="margin-bottom: 0; padding-bottom: 0; border-bottom: none;">
              <AppIcon name="link" :size="20" />
              <h3>友情链接</h3>
            </div>
          </template>
          <template #default="{ index }">
            <button
              class="friend-card__slide"
              type="button"
              @click="openExternal(friendSpotlight[index].url)"
            >
              <div class="friend-card__avatar-group">
                <span class="friend-card__avatar">{{ getInitial(friendSpotlight[index].name) }}</span>
                <div class="friend-card__edge-avatars">
                  <span
                    v-for="(edge, ei) in friendSpotlight.filter((_, i) => i !== index).slice(0, 3)"
                    :key="edge.id"
                    class="friend-card__edge-avatar"
                    :style="{ zIndex: 3 - ei }"
                  >{{ getInitial(edge.name) }}</span>
                </div>
              </div>
              <div class="friend-card__info">
                <strong>{{ friendSpotlight[index].name }}</strong>
                <p>{{ friendSpotlight[index].description ?? friendSpotlight[index].url }}</p>
              </div>
            </button>
          </template>
        </CardCarousel>
        <p v-else class="secondary-empty">
          在管理后台添加友链。
        </p>
      </article>
    </div>
  </section>
</template>

<style scoped>
.highlights {
  display: grid;
  gap: var(--spacing-2xl);
  margin: var(--spacing-2xl) 0;
}

.highlights--sidebar {
  gap: var(--spacing-2xl);
  margin: 0;
}

.highlights--sidebar .secondary-card {
  padding: var(--spacing-lg);
  border-radius: var(--radius-lg);
}

.highlights--sidebar .highlights__header {
  text-align: left;
  margin-bottom: 0;
}

.highlights--sidebar .highlights__title {
  font-size: var(--font-size-xl);
}

.highlights__header {
  text-align: center;
  margin-bottom: 2rem;
}

.highlights__title {
  margin: 0;
  font-size: clamp(1.8rem, 3vw, 2.5rem);
  font-weight: 700;
  background: var(--gradient-primary);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  letter-spacing: 0;
}

.highlights__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: var(--spacing-xl);
  margin-bottom: 2rem;
}

.highlights--sidebar .highlights__grid {
  grid-template-columns: 1fr;
  gap: var(--spacing-lg);
  margin-bottom: 0;
}

.highlight-card {
  --glow-x: 50%;
  --glow-y: 0%;
  --tilt-x: 0deg;
  --tilt-y: 0deg;
  --lift: 0px;
  --glow-opacity: 0;
  padding: var(--spacing-xl);
  background: rgba(255, 255, 255, 0.46);
  backdrop-filter: blur(22px) saturate(170%) brightness(1.05);
  -webkit-backdrop-filter: blur(22px) saturate(170%) brightness(1.05);
  border: 1px solid rgba(255, 255, 255, 0.34);
  border-radius: 20px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  position: relative;
  overflow: hidden;
  cursor: pointer;
  transform: perspective(950px) rotateX(var(--tilt-x)) rotateY(var(--tilt-y)) translate3d(0, var(--lift), 0);
  transform-style: preserve-3d;
  will-change: transform;
}

.highlights--sidebar .highlight-card {
  padding: var(--spacing-lg);
  border-radius: var(--radius-lg);
}

.highlight-card::before {
  content: '';
  position: absolute;
  inset: 0;
  background:
    radial-gradient(520px circle at var(--glow-x) var(--glow-y), rgba(255, 255, 255, 0.65), transparent 42%),
    radial-gradient(700px circle at var(--glow-x) var(--glow-y), rgba(var(--color-primary-rgb), 0.16), transparent 58%);
  opacity: 0;
  transition: opacity 0.25s ease;
  pointer-events: none;
}

.highlight-card:hover::before {
  opacity: 0.42;
}

.highlight-card::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 0;
  background: linear-gradient(180deg, transparent, rgba(var(--color-primary-rgb), 0.06));
  transition: height 0.4s ease;
}

.highlight-card:hover::after {
  height: 100%;
}

.highlight-card:hover {
  box-shadow: 0 12px 32px rgba(var(--color-primary-rgb), 0.28),
              0 0 0 2px rgba(var(--color-primary-rgb), 0.18);
  --lift: -4px;
}

.highlights--sidebar .highlight-card:hover {
  --lift: -2px;
}

.highlight-card__icon {
  width: 56px;
  height: 56px;
  background: var(--gradient-primary);
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  font-size: 1.5rem;
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
  position: relative;
  z-index: 1;
  box-shadow: 0 4px 12px rgba(var(--color-primary-rgb), 0.3);
  flex-shrink: 0;
}

.highlights--sidebar .highlight-card__icon {
  width: 48px;
  height: 48px;
  border-radius: 10px;
}

.highlight-card__icon i {
  display: block;
  line-height: 1;
  font-size: 1.5rem;
}

.highlight-card:hover .highlight-card__icon {
  transform: scale(1.1) rotate(5deg);
  box-shadow: 0 8px 20px rgba(var(--color-primary-rgb), 0.45);
}

.highlight-card__title {
  margin: 0;
  font-size: 1.4rem;
  font-weight: 600;
  color: var(--color-text-primary);
  position: relative;
  z-index: 1;
  transition: all 0.3s ease;
}

.highlight-card:hover .highlight-card__title {
  color: var(--color-primary);
  transform: translateX(4px);
}

.highlight-card__description {
  margin: 0;
  font-size: 1.1rem;
  font-weight: 500;
  color: var(--color-text-primary);
  position: relative;
  z-index: 1;
  transition: color 0.3s ease;
}

.highlight-card:hover .highlight-card__description {
  color: var(--color-text-primary);
}

.highlight-card__summary {
  margin: 0;
  font-size: 0.95rem;
  color: var(--color-text-secondary);
  font-weight: 450;
  line-height: 1.7;
  letter-spacing: 0.01em;
  flex: 1;
  position: relative;
  z-index: 1;
  transition: color 0.3s ease;
}

.highlight-card:hover .highlight-card__summary {
  color: var(--color-text-secondary);
}

.highlight-card__button {
  align-self: flex-start;
  color: var(--color-primary);
  font-weight: 500;
  position: relative;
  z-index: 1;
  transition: all 0.3s ease;
}

.highlight-card:hover .highlight-card__button {
  transform: translateX(4px);
  color: var(--color-primary-dark);
}

.highlight-card__button :deep(.p-button-icon) {
  transition: transform 0.3s ease;
}

.highlight-card:hover .highlight-card__button :deep(.p-button-icon) {
  transform: translateX(4px);
}

.highlights__secondary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: var(--spacing-xl);
}

.highlights--sidebar .highlights__secondary {
  grid-template-columns: 1fr;
  gap: var(--spacing-lg);
}

.secondary-card {
  --glow-x: 50%;
  --glow-y: 0%;
  --tilt-x: 0deg;
  --tilt-y: 0deg;
  --lift: 0px;
  --glow-opacity: 0;
  padding: var(--spacing-xl);
  background: rgba(255, 255, 255, 0.46);
  backdrop-filter: blur(22px) saturate(170%) brightness(1.05);
  -webkit-backdrop-filter: blur(22px) saturate(170%) brightness(1.05);
  border: 1px solid rgba(255, 255, 255, 0.34);
  border-radius: 20px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
  position: relative;
  overflow: hidden;
  transform: perspective(950px) rotateX(var(--tilt-x)) rotateY(var(--tilt-y)) translate3d(0, var(--lift), 0);
  transform-style: preserve-3d;
  will-change: transform;
}

.secondary-card::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    radial-gradient(520px circle at var(--glow-x) var(--glow-y), rgba(255, 255, 255, 0.60), transparent 42%),
    radial-gradient(700px circle at var(--glow-x) var(--glow-y), rgba(var(--color-primary-rgb), 0.14), transparent 58%);
  opacity: var(--glow-opacity);
  transition: opacity 0.25s ease;
  pointer-events: none;
}

.secondary-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 4px;
  height: 0;
  background: linear-gradient(180deg, var(--color-primary), var(--color-secondary));
  transition: height 0.4s ease;
}

.secondary-card:hover::before {
  height: 100%;
}

.secondary-card:hover {
  box-shadow: 0 8px 24px rgba(var(--color-primary-rgb), 0.22), 0 0 0 1px rgba(var(--color-primary-rgb), 0.12);
  --lift: -2px;
  --glow-opacity: 0.34;
}

.secondary-card__header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1.5rem;
  padding-bottom: 1rem;
  border-bottom: 2px solid rgba(var(--color-primary-rgb), 0.14);
  transition: border-color 0.3s ease;
}

.secondary-card:hover .secondary-card__header {
  border-color: rgba(var(--color-primary-rgb), 0.5);
}

.secondary-card__header i {
  font-size: 1.3rem;
  color: var(--color-primary);
  transition: all 0.4s ease;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.secondary-card:hover .secondary-card__header i {
  transform: scale(1.2) rotate(15deg);
  color: var(--color-primary-dark);
}

.secondary-card__header h3 {
  margin: 0;
  font-size: 1.3rem;
  font-weight: 600;
  color: var(--color-text-primary);
  transition: color 0.3s ease;
}

.secondary-card:hover .secondary-card__header h3 {
  color: var(--color-primary);
}

.timeline-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.timeline-item {
  display: flex;
  gap: 1rem;
  align-items: flex-start;
  transition: all 0.3s ease;
  padding: 0.75rem;
  border-radius: 8px;
  position: relative;
}

.timeline-item::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  background: linear-gradient(180deg, var(--color-primary), var(--color-secondary));
  transform: scaleY(0);
  transition: transform 0.3s ease;
}

.timeline-item:hover::before {
  transform: scaleY(1);
}

.timeline-item:hover {
  background: rgba(var(--color-primary-rgb), 0.04);
  transform: translateX(8px);
}

.timeline-item__date {
  flex-shrink: 0;
  padding: 0.5rem 1rem;
  background: var(--color-bg-secondary);
  color: var(--color-text-secondary);
  font-size: 0.85rem;
  font-weight: 500;
  border-radius: 8px;
  transition: all 0.3s ease;
}

.timeline-item:hover .timeline-item__date {
  background: var(--gradient-primary);
  color: white;
  transform: scale(1.05);
}

.timeline-item__content {
  flex: 1;
  background: none;
  border: none;
  padding: 0;
  text-align: left;
  cursor: pointer;
  transition: all 0.3s ease;
}

.timeline-item__content:hover {
  transform: translateX(4px);
}

.timeline-item__content h4 {
  margin: 0 0 0.5rem 0;
  font-size: 1.05rem;
  font-weight: 600;
  color: var(--color-text-primary);
  transition: color 0.3s ease;
  position: relative;
  display: inline-block;
}

.timeline-item__content:hover h4 {
  color: var(--color-primary);
}

.timeline-item__content h4::after {
  content: '';
  position: absolute;
  bottom: -2px;
  left: 0;
  width: 0;
  height: 2px;
  background: var(--color-primary);
  transition: width 0.3s ease;
}

.timeline-item__content:hover h4::after {
  width: 100%;
}

.timeline-item__content p {
  margin: 0;
  font-size: 0.9rem;
  color: var(--color-text-secondary);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.timeline-empty,
.secondary-empty {
  padding: 2rem 1rem;
  text-align: center;
  color: var(--color-text-secondary);
  font-size: 0.95rem;
}

.friend-card__slide {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  padding: 1.5rem;
  background: var(--color-bg-secondary);
  border: none;
  border-radius: 16px;
  cursor: pointer;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  text-align: left;
  width: 100%;
}

.friend-card__slide:hover {
  background: linear-gradient(135deg, rgba(var(--color-primary-rgb), 0.06), var(--color-bg-secondary));
  transform: translateY(-2px);
  box-shadow: 0 4px 16px rgba(var(--color-primary-rgb), 0.15);
}

.friend-card__avatar-group {
  position: relative;
  flex-shrink: 0;
  padding-right: 2rem;
}

.friend-card__avatar {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--gradient-primary);
  color: white;
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-bold);
  border: 2px solid transparent;
  box-shadow: 0 4px 12px rgba(var(--color-primary-rgb), 0.22);
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
  position: relative;
  z-index: 4;
}

.friend-card__slide:hover .friend-card__avatar {
  transform: scale(1.1) rotate(5deg);
  border-color: var(--color-primary);
  box-shadow: 0 6px 16px rgba(var(--color-primary-rgb), 0.35);
}

.friend-card__edge-avatars {
  position: absolute;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
}

.friend-card__edge-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--gradient-secondary, var(--gradient-primary));
  color: white;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  border: 2px solid var(--color-bg-secondary);
  margin-left: -10px;
  transition: all 0.3s ease;
}

.friend-card__slide:hover .friend-card__edge-avatar {
  border-color: rgba(var(--color-primary-rgb), 0.2);
}

.friend-card__info {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  flex: 1;
  min-width: 0;
}

.friend-card__info strong {
  font-size: 1.1rem;
  font-weight: 600;
  color: var(--color-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 0.3s ease;
}

.friend-card__slide:hover .friend-card__info strong {
  color: var(--color-primary);
}

.friend-card__info p {
  margin: 0;
  font-size: 0.9rem;
  color: var(--color-text-secondary);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

@media (max-width: 768px) {
  .highlights__grid {
    grid-template-columns: 1fr;
  }

  .highlights__secondary {
    grid-template-columns: 1fr;
  }
}

/* 深色主题适配 */
:global([data-theme="dark"] .highlights__title) {
  background: var(--gradient-primary);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

:global([data-theme="dark"] .highlight-card) {
  background: linear-gradient(135deg, 
    rgba(36, 31, 26, 0.9), 
    rgba(46, 40, 34, 0.9));
  backdrop-filter: blur(12px) saturate(120%);
  -webkit-backdrop-filter: blur(12px) saturate(120%);
  border: 1px solid rgba(var(--color-primary-rgb), 0.2);
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4);
}

:global([data-theme="dark"] .highlight-card:hover) {
  background: linear-gradient(135deg, 
    rgba(46, 40, 34, 0.95), 
    rgba(56, 50, 44, 0.95));
  box-shadow: 
    0 12px 32px rgba(var(--color-primary-rgb), 0.15),
    0 0 0 1px rgba(var(--color-primary-rgb), 0.25);
  border-color: rgba(var(--color-primary-rgb), 0.4);
}

:global([data-theme="dark"] .highlight-card__title) {
  color: var(--color-text-primary);
  text-shadow: 0 2px 4px rgba(0,0,0,0.5);
  font-weight: 600;
}

:global([data-theme="dark"] .highlight-card:hover .highlight-card__title) {
  color: var(--color-primary);
}

:global([data-theme="dark"] .highlight-card__description) {
  color: rgba(255, 255, 255, 0.95);
  font-weight: 500;
}

:global([data-theme="dark"] .highlight-card:hover .highlight-card__description) {
  color: var(--color-text-primary);
}

:global([data-theme="dark"] .highlight-card__summary) {
  color: rgba(255, 255, 255, 0.8);
}

:global([data-theme="dark"] .highlight-card:hover .highlight-card__summary) {
  color: var(--color-text-secondary);
}

:global([data-theme="dark"] .secondary-card) {
  background: linear-gradient(135deg, 
    rgba(36, 31, 26, 0.9), 
    rgba(46, 40, 34, 0.9));
  backdrop-filter: blur(12px) saturate(120%);
  -webkit-backdrop-filter: blur(12px) saturate(120%);
  border: 1px solid rgba(var(--color-primary-rgb), 0.2);
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4);
}

:global([data-theme="dark"] .secondary-card:hover) {
  background: linear-gradient(135deg, 
    rgba(46, 40, 34, 0.95), 
    rgba(56, 50, 44, 0.95));
  box-shadow: 
    0 8px 24px rgba(var(--color-primary-rgb), 0.15),
    0 0 0 1px rgba(var(--color-primary-rgb), 0.25);
}

:global([data-theme="dark"] .secondary-card__header) {
  border-bottom-color: rgba(var(--color-primary-rgb), 0.25);
}

:global([data-theme="dark"] .secondary-card:hover .secondary-card__header) {
  border-bottom-color: rgba(var(--color-primary-rgb), 0.4);
}

:global([data-theme="dark"] .secondary-card__header h3) {
  color: var(--color-text-primary);
}

:global([data-theme="dark"] .secondary-card:hover .secondary-card__header h3) {
  color: var(--color-primary);
}

:global([data-theme="dark"] .timeline-item) {
  background: transparent;
}

:global([data-theme="dark"] .timeline-item:hover) {
  background: rgba(var(--color-primary-rgb), 0.08);
}

:global([data-theme="dark"] .timeline-item__date) {
  background: rgba(255, 255, 255, 0.15);
  color: rgba(255, 255, 255, 0.9);
}

:global([data-theme="dark"] .timeline-item:hover .timeline-item__date) {
  background: var(--gradient-primary);
  color: white;
}

:global([data-theme="dark"] .timeline-item__content h4) {
  color: var(--color-text-primary);
}

:global([data-theme="dark"] .timeline-item__content:hover h4) {
  color: var(--color-primary);
}

:global([data-theme="dark"] .timeline-item__content p) {
  color: rgba(255, 255, 255, 0.7);
}

:global([data-theme="dark"] .friend-card__slide) {
  background: rgba(36, 31, 26, 0.8);
  border: 1px solid rgba(var(--color-primary-rgb), 0.2);
}

:global([data-theme="dark"] .friend-card__slide:hover) {
  background: rgba(var(--color-primary-rgb), 0.15);
  box-shadow: 0 4px 16px rgba(var(--color-primary-rgb), 0.25);
}

:global([data-theme="dark"] .friend-card__info strong) {
  color: var(--color-text-primary);
}

:global([data-theme="dark"] .friend-card__info p) {
  color: rgba(255, 255, 255, 0.7);
}

:global([data-theme="dark"] .friend-card__edge-avatar) {
  border-color: rgba(36, 31, 26, 0.9);
}

:global([data-theme="dark"] .timeline-empty),
:global([data-theme="dark"] .secondary-empty) {
  color: rgba(255, 255, 255, 0.6);
}

:global([data-theme="dark"] .highlights .highlight-card),
:global(.dark-theme .highlights .highlight-card),
:global([data-theme="dark"] .highlights .secondary-card),
:global(.dark-theme .highlights .secondary-card) {
  background: linear-gradient(135deg, rgba(36, 31, 26, 0.9), rgba(46, 40, 34, 0.88)) !important;
  border: 1px solid rgba(var(--color-primary-rgb), 0.22) !important;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.05) !important;
}

:global([data-theme="dark"] .highlights .highlight-card:hover),
:global(.dark-theme .highlights .highlight-card:hover),
:global([data-theme="dark"] .highlights .secondary-card:hover),
:global(.dark-theme .highlights .secondary-card:hover) {
  background: linear-gradient(135deg, rgba(46, 40, 34, 0.96), rgba(56, 50, 44, 0.94)) !important;
  border-color: rgba(var(--color-primary-rgb), 0.36) !important;
}

:global([data-theme="dark"] .highlights .highlight-card__title),
:global(.dark-theme .highlights .highlight-card__title),
:global([data-theme="dark"] .highlights .highlight-card__description),
:global(.dark-theme .highlights .highlight-card__description),
:global([data-theme="dark"] .highlights .secondary-card__header h3),
:global(.dark-theme .highlights .secondary-card__header h3),
:global([data-theme="dark"] .highlights .timeline-item__content h4),
:global(.dark-theme .highlights .timeline-item__content h4),
:global([data-theme="dark"] .highlights .friend-card__info strong),
:global(.dark-theme .highlights .friend-card__info strong) {
  color: var(--color-text-primary) !important;
}

:global([data-theme="dark"] .highlights .friend-card__info p),
:global(.dark-theme .highlights .friend-card__info p),
:global([data-theme="dark"] .highlights .timeline-empty),
:global(.dark-theme .highlights .timeline-empty),
:global([data-theme="dark"] .highlights .secondary-empty),
:global(.dark-theme .highlights .secondary-empty) {
  color: var(--color-text-secondary) !important;
}

:global([data-theme="dark"] .highlights .friend-card__slide),
:global(.dark-theme .highlights .friend-card__slide) {
  background: rgba(26, 22, 18, 0.72) !important;
  border-color: rgba(var(--color-primary-rgb), 0.2) !important;
}

</style>
