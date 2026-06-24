<script setup lang="ts">
import { onMounted } from 'vue';
import { setPageMeta } from '../services/seo';

onMounted(() => {
  setPageMeta({
    title: '网站编年史',
    description: '翎巡的个人网站编年史与版本里程碑',
    type: 'website',
  });
});

const timelineEvents = [
  { id: 1, date: '2026-06-24', title: '首页现代化重构', description: '动态琴弦 + 极光背景 + 微缩日志 + View Transitions' },
  { id: 2, date: '2026-06-23', title: '黑胶唱片轨道切换', description: '左右分栏 + scroll-snap + 颜文字效果' },
  { id: 3, date: '2026-06-18', title: 'Pyisland 动效借鉴', description: '三曲线缓动 + Hero 阶梯入场 + 卡片光泽扫过' },
];

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}
</script>

<template>
  <div class="timeline-view" view-transition-name="timeline-space-expansion">
    <div class="timeline-view__container">
      <h1 class="timeline-view__title">网站编年史</h1>
      <p class="timeline-view__subtitle">记录每一个重要时刻与成长轨迹</p>

      <div class="timeline-view__list">
        <div v-for="event in timelineEvents" :key="event.id" class="timeline-entry">
          <div class="timeline-entry__dot"></div>
          <div class="timeline-entry__content">
            <span class="timeline-entry__date">{{ formatDate(event.date) }}</span>
            <h3 class="timeline-entry__title">{{ event.title }}</h3>
            <p v-if="event.description" class="timeline-entry__desc">{{ event.description }}</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.timeline-view {
  min-height: 100vh;
  background: #0a0a0f;
  padding: 80px 24px;
}

.timeline-view__container {
  max-width: 800px;
  margin: 0 auto;
}

.timeline-view__title {
  font-family: var(--font-family-title);
  font-size: var(--font-size-3xl);
  font-weight: 800;
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  margin: 0 0 8px;
}

.timeline-view__subtitle {
  color: rgba(255, 255, 255, 0.5);
  margin: 0 0 48px;
}

.timeline-view__list {
  position: relative;
  padding-left: 24px;
}

.timeline-view__list::before {
  content: '';
  position: absolute;
  left: 5px;
  top: 0;
  bottom: 0;
  width: 1px;
  background: rgba(255, 180, 50, 0.2);
}

.timeline-entry {
  position: relative;
  padding-bottom: 32px;
}

.timeline-entry__dot {
  position: absolute;
  left: -24px;
  top: 4px;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: var(--color-primary);
  box-shadow: 0 0 12px rgba(245, 158, 66, 0.4);
}

.timeline-entry__date {
  font-family: 'JetBrains Mono', monospace;
  font-size: 13px;
  color: rgba(255, 180, 50, 0.7);
}

.timeline-entry__title {
  font-size: 18px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  margin: 4px 0;
}

.timeline-entry__desc {
  font-size: 14px;
  color: rgba(255, 255, 255, 0.6);
  line-height: 1.6;
  margin: 0;
}
</style>
