<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Card from 'primevue/card';
import AppIcon from '../components/common/AppIcon.vue';
import PageDecorations from '../components/common/PageDecorations.vue';
import SiteTopBar from '../components/layout/SiteTopBar.vue';
import { api } from '../services/api';
import { setPageMeta } from '../services/seo';
import type { TimelineEvent } from '../types/models';

gsap.registerPlugin(ScrollTrigger);

const events = ref<TimelineEvent[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);

const timelineRef = ref<HTMLElement | null>(null);
let timelineAnimationContext: gsap.Context | undefined;

type TimelineFilter = TimelineEvent['type'] | 'all';
const activeType = ref<TimelineFilter>('all');
const typeOrder: TimelineFilter[] = ['all', 'launch', 'milestone', 'feature', 'update', 'optimization', 'fix'];

function getEventTimestamp(input: string): number {
  const normalized = input.includes(' ') ? input.replace(' ', 'T') : input;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
}

function getEventSequence(event: TimelineEvent): number {
  const parsed = Number.parseInt(event.id, 10);
  return Number.isNaN(parsed) ? 0 : parsed;
}

const sortedEvents = computed(() => {
  return [...events.value].sort((a, b) => {
    const dateDiff = getEventTimestamp(b.date) - getEventTimestamp(a.date);
    if (dateDiff !== 0) return dateDiff;
    return getEventSequence(b) - getEventSequence(a);
  });
});

const latestEvent = computed(() => sortedEvents.value[0] ?? null);
const milestoneCount = computed(() => events.value.filter((event) => event.type === 'milestone' || event.type === 'launch').length);
const typeCount = computed(() => new Set(events.value.map((event) => event.type)).size);
const filteredEvents = computed(() => {
  if (activeType.value === 'all') {
    return sortedEvents.value;
  }
  return sortedEvents.value.filter((event) => event.type === activeType.value);
});

const filterOptions = computed(() => {
  const counts = events.value.reduce<Record<string, number>>((acc, event) => {
    acc[event.type] = (acc[event.type] ?? 0) + 1;
    return acc;
  }, {});
  return [
    { value: 'all' as const, label: '全部', count: events.value.length },
    ...Object.entries(counts).map(([type, count]) => ({
      value: type as TimelineEvent['type'],
      label: getTypeLabel(type as TimelineEvent['type']),
      count,
    })).sort((a, b) => typeOrder.indexOf(a.value) - typeOrder.indexOf(b.value)),
  ];
});

function animateTimeline() {
  if (!timelineRef.value) return;

  const items = timelineRef.value.querySelectorAll('.timeline-item');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  const offsetX = 32;

  timelineAnimationContext?.revert();

  if (reducedMotion || isMobile) {
    gsap.set(items, { opacity: 1, x: 0, clearProps: 'transform,opacity' });
    return;
  }

  timelineAnimationContext = gsap.context(() => {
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
          duration: 0.45,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: item,
            start: 'top 82%',
            end: 'top 18%',
            toggleActions: 'play none none none',
          },
        },
      );
    });
  }, timelineRef.value);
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
    title: '网站编年史',
    description: '记录翎巡个人主页从 Demo 到上线和持续优化的开发里程碑。',
    type: 'website',
  });
  loadTimeline();
});

onUnmounted(() => {
  timelineAnimationContext?.revert();
  timelineAnimationContext = undefined;
});

watch(activeType, async () => {
  await nextTick();
  animateTimeline();
  ScrollTrigger.refresh();
});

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

function getEventDateTime(input: string): string {
  const parsed = new Date(input.includes(' ') ? input.replace(' ', 'T') : input);
  return Number.isNaN(parsed.getTime()) ? input : parsed.toISOString();
}
</script>

<template>
  <div class="timeline-view">
    <PageDecorations />
    <SiteTopBar />
    <div class="timeline-view__header">
      <div class="timeline-view__hero">
        <div class="timeline-view__icon">
          <AppIcon name="history" :size="48" />
        </div>
        <h1 class="timeline-view__title">网站编年史</h1>
        <p class="timeline-view__subtitle">把每次上线、修复和体验打磨，整理成一条可回看的成长轨迹。</p>
        <dl class="timeline-view__stats">
          <div>
            <dt>{{ events.length }}</dt>
            <dd>记录节点</dd>
          </div>
          <div>
            <dt>{{ milestoneCount }}</dt>
            <dd>发布里程碑</dd>
          </div>
          <div>
            <dt>{{ typeCount }}</dt>
            <dd>事件类型</dd>
          </div>
        </dl>
        <div class="timeline-view__filters" aria-label="时间线筛选">
          <button
            v-for="option in filterOptions"
            :key="option.value"
            type="button"
            class="timeline-filter"
            :class="{ 'timeline-filter--active': activeType === option.value }"
            @click="activeType = option.value"
          >
            <span>{{ option.label }}</span>
            <small>{{ option.count }}</small>
          </button>
        </div>
      </div>
    </div>

    <p v-if="error" class="timeline-view__error">{{ error }}</p>
    <p v-else-if="loading" class="timeline-view__loading" aria-live="polite">正在加载编年史...</p>

    <div v-else-if="filteredEvents.length" ref="timelineRef" class="timeline-container" aria-label="网站发展时间线">
      <div class="timeline-line"></div>
      
      <div
        v-for="(event, index) in filteredEvents"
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
              <span class="timeline-type" :data-type="event.type">{{ getTypeLabel(event.type) }}</span>
              <time class="timeline-item__date" :datetime="getEventDateTime(event.date)">{{ event.date }}</time>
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
    <div v-else class="timeline-view__empty">
      <AppIcon name="history" :size="32" />
      <p>还没有编年史记录。</p>
    </div>

    <div class="timeline-view__footer">
      <div class="timeline-view__continue">
        <AppIcon name="arrow-down" :size="24" />
        <p>{{ latestEvent ? '新的变化还会继续写进这里' : '未完待续...' }}</p>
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
  padding: var(--spacing-md) var(--spacing-xl) 80px;
  background: linear-gradient(180deg, 
    rgba(var(--color-primary-rgb), 0.03) 0%,
    transparent 50%,
    rgba(var(--color-secondary-rgb), 0.03) 100%);
  overflow-x: hidden;
}

.timeline-view__header {
  max-width: 800px;
  margin: var(--spacing-xl) auto var(--spacing-lg);
  text-align: center;
}

.timeline-view__hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-md);
  padding: var(--spacing-xl) var(--spacing-xl) var(--spacing-lg);
}

.timeline-view__icon {
  width: 64px;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  background:
    radial-gradient(circle at 34% 28%, rgba(255, 255, 255, 0.48), transparent 36%),
    linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  border: 1px solid rgba(255, 255, 255, 0.36);
  border-radius: clamp(18px, 4vw, 24px);
  box-shadow: 0 8px 22px rgba(var(--color-primary-rgb), 0.24);
}

.timeline-view__icon i {
  font-size: 2.5rem;
  color: white;
}

.timeline-view__title {
  font-family: var(--font-family-title);
  margin: 0;
  font-size: clamp(2rem, 5vw, 3.25rem);
  font-weight: 650;
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.timeline-view__subtitle {
  font-family: var(--font-family-subtitle);
  margin: 0;
  max-width: 620px;
  font-size: var(--font-size-lg);
  color: var(--color-text-secondary);
  font-weight: var(--font-weight-medium);
  line-height: var(--line-height-relaxed);
}

.timeline-view__stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--spacing-md);
  width: min(100%, 560px);
  margin: var(--spacing-md) 0 0;
}

.timeline-view__filters {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--spacing-sm);
  margin-top: var(--spacing-md);
  max-width: 720px;
}

.timeline-filter {
  display: inline-flex;
  align-items: center;
  gap: var(--spacing-xs);
  min-height: 36px;
  padding: var(--spacing-xs) var(--spacing-md);
  border: 1px solid rgba(var(--color-primary-rgb), 0.18);
  border-radius: clamp(14px, 4vw, 22px);
  background: rgba(255, 255, 255, 0.58);
  color: var(--color-text-secondary);
  font-weight: var(--font-weight-semibold);
  transition: background-color var(--transition-base), border-color var(--transition-base), color var(--transition-base);
}

.timeline-type {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 var(--spacing-sm);
  border: 1px solid rgba(var(--color-primary-rgb), 0.18);
  border-radius: clamp(10px, 3vw, 16px);
  background: rgba(var(--color-primary-rgb), 0.12);
  color: var(--color-primary-dark);
  font-family: var(--font-family-subtitle);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
}

.timeline-type[data-type="launch"],
.timeline-type[data-type="milestone"] {
  background: rgba(var(--color-secondary-rgb), 0.14);
  border-color: rgba(var(--color-secondary-rgb), 0.26);
  color: var(--color-secondary-dark);
}

.timeline-type[data-type="feature"] {
  background: rgba(var(--color-mint-rgb), 0.18);
  border-color: rgba(var(--color-mint-rgb), 0.30);
  color: #33718b;
}

.timeline-type[data-type="fix"] {
  background: rgba(220, 38, 38, 0.10);
  border-color: rgba(220, 38, 38, 0.20);
  color: #b91c1c;
}

.timeline-filter small {
  color: var(--color-text-tertiary);
  font-size: var(--font-size-xs);
}

.timeline-filter:hover,
.timeline-filter--active {
  background: rgba(var(--color-primary-rgb), 0.14);
  border-color: rgba(var(--color-primary-rgb), 0.34);
  color: var(--color-primary-dark);
}

.timeline-view__stats div {
  padding: var(--spacing-md) var(--spacing-lg);
  background: rgba(255, 255, 255, 0.54);
  border: 1px solid rgba(var(--color-primary-rgb), 0.18);
  border-radius: var(--radius-lg);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
  backdrop-filter: blur(16px) saturate(140%);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
}

.timeline-view__stats dt {
  margin: 0;
  font-size: var(--font-size-2xl);
  line-height: 1;
  font-weight: var(--font-weight-extrabold);
  color: var(--color-primary);
}

.timeline-view__stats dd {
  margin: var(--spacing-xs) 0 0;
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  font-weight: var(--font-weight-semibold);
}

.timeline-view__loading,
.timeline-view__error,
.timeline-view__empty {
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

.timeline-view__empty {
  display: grid;
  justify-items: center;
  gap: var(--spacing-md);
}

.timeline-view__empty p {
  margin: 0;
}

.timeline-container {
  width: 100%;
  max-width: var(--container-xl);
  margin: 0 auto;
  position: relative;
  padding: var(--spacing-lg) 0;
  overflow: visible;
}

.timeline-line {
  position: absolute;
  left: 50%;
  top: calc(var(--spacing-xl) + 30px);
  bottom: calc(var(--spacing-xl) + 30px);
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
  margin-bottom: var(--spacing-xl);
}

.timeline-item:last-child {
  margin-bottom: 0;
}

.timeline-item__dot {
  position: relative;
  grid-column: 2;
  width: 60px;
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  background:
    radial-gradient(circle at 34% 26%, rgba(255, 255, 255, 0.50), transparent 34%),
    linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  border: 4px solid var(--color-surface);
  border-radius: 50%;
  z-index: 2;
  box-shadow: 0 4px 14px rgba(var(--color-primary-rgb), 0.30);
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
  transform: scale(1.06);
  box-shadow: 0 6px 18px rgba(var(--color-primary-rgb), 0.45);
}

.timeline-item__card {
  grid-column: 1;
  min-width: 0;
  transition: all var(--transition-normal);
}

.timeline-item--right .timeline-item__card {
  grid-column: 3;
}

.timeline-item__card:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-xl);
}

.timeline-item__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--spacing-md);
  padding: var(--spacing-xl) var(--spacing-2xl);
  background: var(--color-surface-2);
  border-radius: var(--radius-lg) var(--radius-lg) 0 0;
}

.timeline-item__date {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-tertiary);
  font-family: 'SF Mono', monospace;
  white-space: nowrap;
}

.timeline-item__title {
  font-family: var(--font-family-subtitle);
  margin: 0;
  padding: 0 var(--spacing-2xl);
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-text);
  text-align: left;
}

.timeline-item__description {
  font-family: var(--font-family-body);
  margin: 0;
  padding: 0 var(--spacing-2xl) var(--spacing-xl);
  font-size: var(--font-size-base);
  line-height: var(--line-height-relaxed);
  color: var(--color-text-secondary);
  text-align: left;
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
    padding: var(--spacing-lg) var(--spacing-md) 80px;
  }

  .timeline-view__header {
    margin: var(--spacing-md) auto var(--spacing-lg);
  }

  .timeline-view__hero {
    gap: var(--spacing-md);
    padding: var(--spacing-lg) var(--spacing-sm);
  }

  .timeline-view__icon {
    width: 56px;
    height: 56px;
  }

  .timeline-view__title {
    font-size: var(--font-size-3xl);
  }

  .timeline-view__subtitle {
    font-size: var(--font-size-base);
  }

  .timeline-view__stats {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--spacing-sm);
  }

  .timeline-view__filters {
    justify-content: center;
    overflow-x: visible;
    width: 100%;
    padding-bottom: 0;
    flex-wrap: wrap;
    gap: var(--spacing-xs);
  }

  .timeline-filter {
    min-height: 36px;
    padding-inline: var(--spacing-sm);
    border-radius: clamp(16px, 5.8vw, 24px);
  }

  .timeline-view__stats div {
    padding: var(--spacing-sm);
    border-radius: var(--radius-md);
  }

  .timeline-view__stats dt {
    font-size: var(--font-size-xl);
  }

  .timeline-view__stats dd {
    font-size: 0.68rem;
    line-height: 1.2;
  }

  .timeline-container {
    padding: var(--spacing-md) 0 0;
  }

  .timeline-line {
    left: 22px;
    top: calc(var(--spacing-md) + 24px);
    bottom: 24px;
    width: 3px;
  }

  .timeline-item {
    grid-template-columns: 44px minmax(0, 1fr);
    gap: var(--spacing-md);
    width: 100%;
    margin-bottom: var(--spacing-xl);
  }

  .timeline-item__dot {
    grid-column: 1;
    width: 44px;
    height: 44px;
    border-width: 3px;
  }

  .timeline-item__card {
    grid-column: 2 !important;
  }

  .timeline-item__dot i {
    font-size: 1.2rem;
  }

  .timeline-item__header {
    align-items: flex-start;
    flex-direction: column;
    gap: var(--spacing-sm);
    padding: var(--spacing-md);
  }

  .timeline-item__title {
    padding: 0 var(--spacing-md);
    font-size: var(--font-size-lg);
  }

  .timeline-item__description {
    padding: 0 var(--spacing-md) var(--spacing-md);
    font-size: var(--font-size-sm);
  }

  .timeline-view__footer {
    margin-top: var(--spacing-2xl);
  }

  .timeline-view__continue {
    padding: var(--spacing-xl) var(--spacing-md);
    animation: none;
  }

  .timeline-view__ai-credit {
    font-size: 0.75rem;
  }
}

/* 深色主题适配 */
[data-theme="dark"] .timeline-view,
.dark-theme .timeline-view {
  background: linear-gradient(180deg, 
    rgba(var(--color-primary-rgb), 0.05) 0%,
    transparent 50%,
    rgba(var(--color-secondary-rgb), 0.05) 100%);
}

[data-theme="dark"] .timeline-view__stats div,
.dark-theme .timeline-view__stats div,
[data-theme="dark"] .timeline-filter,
.dark-theme .timeline-filter,
[data-theme="dark"] .timeline-view__loading,
.dark-theme .timeline-view__loading,
[data-theme="dark"] .timeline-view__error,
.dark-theme .timeline-view__error,
[data-theme="dark"] .timeline-view__empty,
.dark-theme .timeline-view__empty {
  background: rgba(36, 31, 26, 0.72);
  border-color: rgba(var(--color-primary-rgb), 0.18);
  box-shadow: 0 12px 34px rgba(0, 0, 0, 0.32);
}

[data-theme="dark"] .timeline-item__header,
.dark-theme .timeline-item__header {
  background: rgba(36, 31, 26, 0.82);
  border-bottom: 1px solid rgba(var(--color-primary-rgb), 0.14);
}

[data-theme="dark"] .timeline-item__dot,
.dark-theme .timeline-item__dot {
  border-color: rgba(20, 25, 30, 0.9);
}

[data-theme="dark"] .timeline-type,
.dark-theme .timeline-type {
  background: rgba(255, 179, 105, 0.14);
  border-color: rgba(255, 179, 105, 0.26);
  color: #ffd0a3;
}

[data-theme="dark"] .timeline-type[data-type="launch"],
[data-theme="dark"] .timeline-type[data-type="milestone"],
.dark-theme .timeline-type[data-type="launch"],
.dark-theme .timeline-type[data-type="milestone"] {
  background: rgba(255, 179, 167, 0.15);
  border-color: rgba(255, 179, 167, 0.26);
  color: #ffc8be;
}

[data-theme="dark"] .timeline-type[data-type="feature"],
.dark-theme .timeline-type[data-type="feature"] {
  background: rgba(179, 229, 252, 0.12);
  border-color: rgba(179, 229, 252, 0.22);
  color: #dff4ff;
}

[data-theme="dark"] .timeline-type[data-type="fix"],
.dark-theme .timeline-type[data-type="fix"] {
  background: rgba(255, 138, 128, 0.14);
  border-color: rgba(255, 138, 128, 0.28);
  color: #ffcbc5;
}

[data-theme="dark"] .timeline-line,
.dark-theme .timeline-line {
  box-shadow: 0 0 20px rgba(var(--color-primary-rgb), 0.22);
}
</style>
