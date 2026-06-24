<script setup lang="ts">
import { onMounted } from 'vue';
import { setPageMeta } from '../services/seo';
import timelineData from '../../data/timeline.json';

onMounted(() => {
  setPageMeta({
    title: '网站编年史',
    description: '翎巡的个人网站编年史与版本里程碑',
    type: 'website',
  });
});

interface TimelineEvent {
  id: string;
  date: string;
  title: string;
  description: string;
  type?: string;
  icon?: string;
}

// 按年份分组
const groupedByYear = () => {
  const groups: { year: string; events: TimelineEvent[] }[] = [];
  const map = new Map<string, TimelineEvent[]>();

  for (const event of timelineData as TimelineEvent[]) {
    const year = event.date.substring(0, 4);
    if (!map.has(year)) {
      map.set(year, []);
    }
    map.get(year)!.push(event);
  }

  for (const [year, events] of map) {
    groups.push({ year, events });
  }

  // 年份倒序
  return groups.sort((a, b) => Number(b.year) - Number(a.year));
};

const timelineGroups = groupedByYear();

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  const month = d.toLocaleString('zh-CN', { month: 'short' });
  const day = d.getDate();
  return `${month} ${day}`;
}

function getHash(id: string): string {
  return id.padStart(6, '0');
}

function getTypeColor(type?: string): string {
  switch (type) {
    case 'launch': return '#28c840';
    case 'feature': return '#ffc44d';
    case 'fix': return '#ff5f57';
    case 'optimization': return '#58a6ff';
    case 'milestone': return '#ce93d8';
    default: return 'rgba(255, 255, 255, 0.5)';
  }
}
</script>

<template>
  <div class="timeline-page">
    <header class="timeline-header">
      <h1 class="page-title">Life &amp; Code Commits_</h1>
      <p class="page-desc">记录这个赛博空间的每一次迭代与进化</p>
    </header>

    <div class="git-timeline-container">
      <div v-for="group in timelineGroups" :key="group.year" class="year-group">
        <div class="year-label">{{ group.year }}</div>

        <div class="commit-list">
          <div
            v-for="(event, index) in group.events"
            :key="event.id"
            class="commit-item"
            :style="{ animationDelay: `${index * 60}ms` }"
          >
            <!-- Git 轴线与节点 -->
            <div class="git-axis">
              <div class="branch-line"></div>
              <div class="commit-node">
                <div class="node-inner"></div>
              </div>
            </div>

            <!-- Commit 内容卡片 -->
            <div class="commit-content glass-card">
              <div class="commit-meta">
                <span class="commit-hash">#{{ getHash(event.id) }}</span>
                <span
                  class="commit-type"
                  :style="{ color: getTypeColor(event.type), borderColor: getTypeColor(event.type) }"
                >
                  {{ event.type ?? 'update' }}
                </span>
                <span class="commit-date">{{ formatDate(event.date) }}</span>
              </div>
              <h3 class="commit-title">{{ event.title }}</h3>
              <p class="commit-desc">{{ event.description }}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.timeline-page {
  max-width: 900px;
  margin: 0 auto;
  padding: 120px 24px 60px;
}

.timeline-header {
  margin-bottom: 60px;
}

.page-title {
  font-family: 'JetBrains Mono', monospace;
  font-size: 3rem;
  font-weight: 900;
  color: #fff;
  margin: 0 0 10px;
}

.page-desc {
  color: rgba(255, 255, 255, 0.5);
  font-size: 1.1rem;
  margin: 0;
}

/* Git 时间线核心布局 */
.git-timeline-container {
  display: flex;
  flex-direction: column;
}

.year-label {
  font-size: 2.5rem;
  font-weight: 900;
  color: rgba(255, 255, 255, 0.1);
  margin-bottom: 24px;
  font-family: 'JetBrains Mono', monospace;
}

.commit-list {
  display: flex;
  flex-direction: column;
}

.commit-item {
  display: flex;
  gap: 32px;
  position: relative;
  margin-bottom: 32px;
  opacity: 0;
  animation: commit-slide-in 0.5s var(--ease-jelly) forwards;
}

@keyframes commit-slide-in {
  from {
    opacity: 0;
    transform: translateX(-20px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

.commit-item:hover {
  opacity: 1;
}

/* 轴线与节点 */
.git-axis {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 24px;
  flex-shrink: 0;
}

.branch-line {
  position: absolute;
  top: 24px;
  bottom: -48px;
  width: 2px;
  background: rgba(255, 255, 255, 0.08);
  transition: background 0.3s ease;
}

.commit-item:last-child .branch-line {
  display: none;
}

.commit-node {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #0d0914;
  border: 2px solid rgba(255, 180, 50, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2;
  margin-top: 4px;
  transition: all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.node-inner {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #ffc44d;
  opacity: 0;
  transition: opacity 0.3s ease;
}

/* 悬浮时 Git 节点发光 */
.commit-item:hover .commit-node {
  transform: scale(1.3);
  border-color: #ffc44d;
  box-shadow: 0 0 15px rgba(255, 180, 50, 0.5);
}

.commit-item:hover .node-inner {
  opacity: 1;
}

.commit-item:hover .branch-line {
  background: linear-gradient(to bottom, rgba(255, 180, 50, 0.5), transparent);
}

/* Commit 内容卡片 */
.commit-content {
  flex: 1;
  padding: 24px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.05);
  transition: all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
  cursor: default;
}

.commit-item:hover .commit-content {
  background: rgba(255, 255, 255, 0.04);
  border-color: rgba(255, 180, 50, 0.2);
  transform: translateX(8px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
}

.commit-meta {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 12px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.85rem;
}

.commit-hash {
  color: #ffc44d;
  font-weight: 600;
}

.commit-type {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 4px;
  border: 1px solid;
  font-size: 0.8rem;
  font-weight: 500;
}

.commit-date {
  color: rgba(255, 255, 255, 0.4);
}

.commit-title {
  font-size: 1.3rem;
  margin: 0 0 8px;
  color: #fff;
}

.commit-desc {
  margin: 0;
  color: rgba(255, 255, 255, 0.6);
  line-height: 1.6;
}

/* 移动端适配 */
@media (max-width: 768px) {
  .page-title {
    font-size: 2rem;
  }

  .commit-item {
    flex-direction: column;
    gap: 16px;
  }

  .git-axis {
    display: none;
  }
}
</style>
