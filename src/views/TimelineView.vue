<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Card from 'primevue/card';
import Tag from 'primevue/tag';
import AppIcon from '../components/common/AppIcon.vue';
import SiteTopBar from '../components/layout/SiteTopBar.vue';
import { api } from '../services/api';
import { setPageMeta } from '../services/seo';
import type { TimelineEvent } from '../types/models';

gsap.registerPlugin(ScrollTrigger);

const events = ref<TimelineEvent[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);

const timelineRef = ref<HTMLElement | null>(null);

function animateTimeline() {
  if (!timelineRef.value) return;

  const items = timelineRef.value.querySelectorAll('.timeline-item');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  const offsetX = isMobile ? 0 : 48;

  if (reducedMotion) {
    gsap.set(items, { opacity: 1, x: 0 });
    return;
  }
  
  items.forEach((item, index) => {
    gsap.fromTo(
      item,
      {
        opacity: 0,
        x: index % 2 === 0 ? -offsetX : offsetX,
      },
      {
        opacity: 1,
        x: 0,
        duration: 0.8,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: item,
          start: 'top 80%',
          end: 'top 20%',
          toggleActions: 'play none none reverse',
        },
      }
    );
  });
}

async function loadTimeline() {
  loading.value = true;
  error.value = null;
  try {
    events.value = await api.fetchTimeline();
    loading.value = false;
    await nextTick();
    animateTimeline();
  } catch (err) {
    console.error('[timeline] load failed', err);
    error.value = '编年史加载失败';
    loading.value = false;
  } finally {
    ScrollTrigger.refresh();
  }
}

onMounted(() => {
  setPageMeta({
    title: 'WebSite TimeLine',
    description: '记录翎巡个人主页从 Demo 到上线和持续优化的开发里程碑。',
    type: 'website',
  });
  loadTimeline();
});

onUnmounted(() => {
  ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
});

function getTypeColor(type: TimelineEvent['type']): string {
  const colors = {
    milestone: 'danger',
    feature: 'success',
    update: 'info',
    launch: 'warn',
    optimization: 'secondary',
    fix: 'danger',
  };
  return colors[type];
}

function getTypeLabel(type: TimelineEvent['type']): string {
  const labels = {
    milestone: '里程碑',
    feature: '新功能',
    update: '更新',
    launch: '发布',
    optimization: '优化',
    fix: '修复',
  };
  return labels[type];
}
</script>

<template>
  <div class="timeline-view">
    <SiteTopBar />
    <div class="timeline-view__header">
      <div class="timeline-view__hero">
        <div class="timeline-view__icon">
          <AppIcon name="history" :size="48" />
        </div>
        <h1 class="timeline-view__title">WebSite TimeLine</h1>
        <p class="timeline-view__subtitle">记录开发时刻的点点滴滴</p>
      </div>
    </div>

    <p v-if="error" class="timeline-view__error">{{ error }}</p>
    <p v-else-if="loading" class="timeline-view__loading">正在加载编年史...</p>

    <div v-else ref="timelineRef" class="timeline-container">
      <div class="timeline-line"></div>
      
      <div
        v-for="(event, index) in events"
        :key="event.id"
        class="timeline-item"
        :class="{ 'timeline-item--right': index % 2 === 1 }"
      >
        <div class="timeline-item__dot">
          <AppIcon :name="event.icon" :size="24" />
        </div>
        
        <Card class="timeline-item__card">
          <template #header>
            <div class="timeline-item__header">
              <Tag :severity="getTypeColor(event.type)" :value="getTypeLabel(event.type)" />
              <span class="timeline-item__date">{{ event.date }}</span>
            </div>
          </template>
          
          <template #title>
            <h3 class="timeline-item__title">{{ event.title }}</h3>
          </template>
          
          <template #content>
            <p class="timeline-item__description">{{ event.description }}</p>
          </template>
        </Card>
      </div>
    </div>

    <div class="timeline-view__footer">
      <div class="timeline-view__continue">
        <AppIcon name="arrow-down" :size="24" />
        <p>未完待续...</p>
      </div>
      <div class="timeline-view__ai-credit">
        <AppIcon name="sparkles" :size="16" />
        <span>本页面内容由 AI 辅助生成</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.timeline-view {
  min-height: 100vh;
  padding: var(--spacing-md) var(--spacing-xl) var(--spacing-4xl);
  background: linear-gradient(180deg, 
    rgba(var(--color-primary-rgb), 0.03) 0%,
    transparent 50%,
    rgba(var(--color-secondary-rgb), 0.03) 100%);
  overflow-x: hidden;
}

.timeline-view__header {
  max-width: 800px;
  margin: var(--spacing-2xl) auto var(--spacing-2xl);
  text-align: center;
}

.timeline-view__hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-lg);
  padding: var(--spacing-2xl) var(--spacing-xl);
}

.timeline-view__icon {
  width: 80px;
  height: 80px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  border-radius: 50%;
  box-shadow: 0 8px 24px rgba(var(--color-primary-rgb), 0.3);
  animation: float 3s ease-in-out infinite;
}

@keyframes float {
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-10px); }
}

.timeline-view__icon i {
  font-size: 2.5rem;
  color: white;
}

.timeline-view__title {
  margin: 0;
  font-size: clamp(2rem, 5vw, 3rem);
  font-weight: var(--font-weight-bold);
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.timeline-view__subtitle {
  margin: 0;
  font-size: var(--font-size-lg);
  color: var(--color-text-secondary);
  font-weight: var(--font-weight-medium);
}

.timeline-view__loading,
.timeline-view__error {
  max-width: 800px;
  margin: 0 auto var(--spacing-2xl);
  padding: var(--spacing-xl);
  text-align: center;
  color: var(--color-text-secondary);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.timeline-view__error {
  color: var(--color-danger);
}

.timeline-container {
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  position: relative;
  padding: var(--spacing-2xl) 0;
  overflow: visible;
}

.timeline-line {
  position: absolute;
  left: 50%;
  top: 0;
  bottom: 0;
  width: 4px;
  background: linear-gradient(180deg,
    transparent 0%,
    var(--color-primary) 10%,
    var(--color-primary) 90%,
    transparent 100%);
  transform: translateX(-50%);
  box-shadow: 0 0 20px rgba(var(--color-primary-rgb), 0.3);
}

.timeline-item {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 60px 1fr;
  gap: var(--spacing-xl);
  margin-bottom: var(--spacing-3xl);
}

.timeline-item__dot {
  position: relative;
  grid-column: 2;
  width: 60px;
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  border: 4px solid var(--color-surface);
  border-radius: 50%;
  z-index: 2;
  box-shadow: 0 4px 16px rgba(var(--color-primary-rgb), 0.4);
  transition: all var(--transition-normal);
  flex-shrink: 0;
}

.timeline-item__dot i {
  font-size: 1.5rem;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
}

.timeline-item:hover .timeline-item__dot {
  transform: scale(1.15);
  box-shadow: 0 8px 24px rgba(var(--color-primary-rgb), 0.6);
}

.timeline-item__card {
  grid-column: 1;
  transition: all var(--transition-normal);
}

.timeline-item--right .timeline-item__card {
  grid-column: 3;
}

.timeline-item__card:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow-xl);
}

.timeline-item__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--spacing-xl) var(--spacing-2xl);
  background: var(--color-surface-2);
  border-radius: var(--radius-lg) var(--radius-lg) 0 0;
}

.timeline-item__date {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-tertiary);
  font-family: 'SF Mono', monospace;
}

.timeline-item__title {
  margin: 0;
  padding: 0 var(--spacing-2xl);
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-text);
  text-align: center;
}

.timeline-item__description {
  margin: 0;
  padding: 0 var(--spacing-2xl) var(--spacing-xl);
  font-size: var(--font-size-base);
  line-height: var(--line-height-relaxed);
  color: var(--color-text-secondary);
  text-align: center;
}

.timeline-view__footer {
  max-width: 800px;
  margin: var(--spacing-4xl) auto 0;
  text-align: center;
}

.timeline-view__continue {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-md);
  padding: var(--spacing-2xl);
  color: var(--color-text-tertiary);
  animation: pulse 2s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 0.5; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.05); }
}

.timeline-view__continue i {
  font-size: 2rem;
}

.timeline-view__continue p {
  margin: 0;
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-medium);
}

.timeline-view__ai-credit {
  margin-top: var(--spacing-3xl);
  padding-top: var(--spacing-xl);
  border-top: 1px solid rgba(var(--color-border-rgb), 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-xs);
  font-size: var(--font-size-sm);
  color: var(--color-text-tertiary);
  opacity: 0.7;
  transition: opacity var(--transition-normal);
}

.timeline-view__ai-credit:hover {
  opacity: 1;
}

.timeline-view__ai-credit i {
  font-size: 0.875rem;
  animation: sparkle 2s ease-in-out infinite;
}

@keyframes sparkle {
  0%, 100% { 
    opacity: 0.5;
    transform: scale(1);
  }
  50% { 
    opacity: 1;
    transform: scale(1.2);
  }
}

/* 响应式 */
@media (max-width: 768px) {
  .timeline-view {
    padding: var(--spacing-xl) var(--spacing-md) var(--spacing-3xl);
  }

  .timeline-view__header {
    margin: var(--spacing-lg) auto var(--spacing-xl);
  }

  .timeline-view__hero {
    padding: var(--spacing-xl) var(--spacing-md);
  }

  .timeline-line {
    left: 30px;
  }

  .timeline-item {
    grid-template-columns: 60px minmax(0, 1fr);
    gap: var(--spacing-lg);
    width: 100%;
  }

  .timeline-item__dot {
    grid-column: 1;
    width: 50px;
    height: 50px;
  }

  .timeline-item__card {
    grid-column: 2 !important;
  }

  .timeline-item__dot i {
    font-size: 1.2rem;
  }

  .timeline-item__header {
    padding: var(--spacing-md) var(--spacing-lg);
  }

  .timeline-item__title {
    padding: 0 var(--spacing-lg);
    font-size: var(--font-size-lg);
  }

  .timeline-item__description {
    padding: 0 var(--spacing-lg) var(--spacing-md);
    font-size: var(--font-size-sm);
  }

  .timeline-view__ai-credit {
    font-size: 0.75rem;
  }
}

/* 深色主题适配 */
.dark-theme .timeline-view {
  background: linear-gradient(180deg, 
    rgba(var(--color-primary-rgb), 0.05) 0%,
    transparent 50%,
    rgba(var(--color-secondary-rgb), 0.05) 100%);
}

.dark-theme .timeline-item__header {
  background: rgba(30, 35, 45, 0.8);
}

.dark-theme .timeline-item__dot {
  border-color: rgba(20, 25, 30, 0.9);
}
</style>
