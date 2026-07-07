<script setup lang="ts">
import { onMounted, onUnmounted, computed, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import { setPageMeta } from '../services/seo';
import AppIcon from '../components/common/AppIcon.vue';
import GithubHeatmap from '../components/home/GithubHeatmap.vue';
import SiteTopBar from '../components/layout/SiteTopBar.vue';
import timelineData from '../../data/timeline.json';
import { inView, animate, scroll, spring, stagger } from 'motion';

type TimelineSourceItem = {
  id: string;
  date: string;
  title: string;
  description: string;
  type?: string;
  icon?: string;
};

type RawEvent = {
  id: number;
  date: string;
  title: string;
  description: string;
  type?: string;
  icon?: string;
};

const router = useRouter();

const rawEvents: RawEvent[] = (timelineData as TimelineSourceItem[]).map(item => ({
  id: Number(item.id),
  date: item.date.trim(),
  title: item.title,
  description: item.description,
  type: item.type,
  icon: item.icon,
}));

// WAAPI 引擎：视口触发动画的 cleanup 函数集合
let cleanups: (() => void)[] = [];

onMounted(() => {
  setPageMeta({
    title: '网站编年史',
    description: '翎巡的个人网站编年史与版本里程碑',
    type: 'website',
  });
  window.scrollTo(0, 0);

  // --- 原生滚动揭示 + 引力聚焦 + 连续线生长 + 首屏交错 ---
  nextTick(() => {
    // 1. 年份标题：从左侧滑入
    document.querySelectorAll('.year-label').forEach(el => {
      const stop = inView(el, (element) => {
        animate(element,
          { opacity: [0, 1], x: [-30, 0] },
          { duration: 0.6, ease: [0.16, 1, 0.3, 1] }
        );
      }, { margin: '-50px' });
      cleanups.push(stop);
    });

    // 2. 连续线生长：每条 .year-continuous-line 随滚动从上往下"画"出来
    document.querySelectorAll('.year-continuous-line').forEach(line => {
      const group = line.closest('.year-group');
      if (!group) return;
      const stop = scroll(
        animate(line, { opacity: [0, 1], scaleY: [0, 1] }),
        { target: group as Element, offset: ['start center', 'end center'] },
      );
      cleanups.push(stop);
    });

    // 3. Commit 卡片：首屏交错入场 + 非首屏 inView 入场 + 引力聚焦
    const allItems = Array.from(document.querySelectorAll('.commit-item'));
    const firstScreenItems = allItems.filter(item => {
      const rect = item.getBoundingClientRect();
      return rect.top < window.innerHeight;
    });
    const belowFoldItems = allItems.filter(item => !firstScreenItems.includes(item));

    // 3a. 首屏卡片：stagger 交错入场
    if (firstScreenItems.length) {
      const nodes = firstScreenItems
        .map(item => item.querySelector<HTMLElement>('.commit-node'))
        .filter((el): el is HTMLElement => el !== null);
      const cards = firstScreenItems
        .map(item => item.querySelector<HTMLElement>('.glass-card'))
        .filter((el): el is HTMLElement => el !== null);

      if (nodes.length) {
        animate(nodes, { opacity: [0, 1], scale: [0.5, 1] },
          { type: spring, stiffness: 300, damping: 20, delay: stagger(0.08) });
      }
      if (cards.length) {
        animate(cards, { opacity: [0, 1], x: [40, 0] },
          { duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: stagger(0.08, { startDelay: 0.1 }) });
      }
    }

    // 3b. 非首屏卡片：inView 触发入场
    belowFoldItems.forEach(item => {
      const stop = inView(item, (element) => {
        const node = element.querySelector<HTMLElement>('.commit-node');
        const card = element.querySelector<HTMLElement>('.glass-card');
        if (node) animate(node, { opacity: [0, 1], scale: [0.5, 1] }, { type: spring, stiffness: 300, damping: 20 });
        if (card) animate(card, { opacity: [0, 1], x: [40, 0] }, { duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.1 });
      }, { margin: '-80px' });
      cleanups.push(stop);
    });

    // 3c. 引力聚焦：所有卡片的透明度随滚动位置变化（中央高亮，边缘暗淡）
    allItems.forEach(item => {
      const stop = scroll(
        animate(item, { opacity: [0.35, 1, 0.35] }),
        { target: item as Element, offset: ['end 15%', 'center center', 'start 85%'] },
      );
      cleanups.push(stop);
    });

    // 4. 头部 & 热力图滚动视差消散
    const headerEl = document.querySelector<HTMLElement>('.timeline-header');
    const heatmapEl = document.querySelector<HTMLElement>('.heatmap-section');

    if (headerEl) {
      const stop = scroll(animate(headerEl, { opacity: [1, 0], y: [0, 80] }), { offset: ['0px', '300px'] });
      cleanups.push(stop);
    }
    if (heatmapEl) {
      const stop = scroll(animate(heatmapEl, { opacity: [1, 0], scale: [1, 0.95] }), { offset: ['0px', '400px'] });
      cleanups.push(stop);
    }
  });
});

onUnmounted(() => {
  cleanups.forEach(stop => stop());
  cleanups = [];
});

function handleBack() {
  router.push('/');
}

// --- 核心算法 ---

function generateHash(str: string) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = Math.imul(31, hash) + str.charCodeAt(i) | 0;
  }
  return Math.abs(hash).toString(16).substring(0, 6).padStart(6, '0');
}

function getCommitType(text: string) {
  const t = text.toLowerCase();
  if (t.includes('修复') || t.includes('bug') || t.includes('解决') || t.includes('fix')) 
    return { branch: 'hotfix', type: 'Fix', color: '#ff5f57', bg: 'rgba(255,95,87,0.1)' };
  if (t.includes('重构') || t.includes('优化') || t.includes('重做') || t.includes('refactor')) 
    return { branch: 'refactor', type: 'Refactor', color: '#febc2e', bg: 'rgba(254,188,46,0.1)' };
  if (t.includes('设计') || t.includes('ui') || t.includes('视觉') || t.includes('胶囊') || t.includes('design')) 
    return { branch: 'design', type: 'Design', color: '#c45eff', bg: 'rgba(196,94,255,0.1)' };
  if (t.includes('文档') || t.includes('docs') || t.includes('doc')) 
    return { branch: 'docs', type: 'Docs', color: '#58a6ff', bg: 'rgba(88,166,255,0.1)' };
  return { branch: 'main', type: 'Feat', color: '#28c840', bg: 'rgba(40,200,64,0.1)' };
}

type CommitItem = RawEvent & {
  hash: string;
  displayDate: string;
  gitInfo: ReturnType<typeof getCommitType>;
};

type TimelineGroup = {
  year: string;
  commits: CommitItem[];
};

const groupedTimeline = computed(() => {
  const groups: Record<string, CommitItem[]> = {};
  const sorted = [...rawEvents].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  sorted.forEach(item => {
    const year = item.date.split('-')[0];
    if (!groups[year]) groups[year] = [];
    const gitInfo = getCommitType(item.title + item.description);
    groups[year].push({
      ...item,
      hash: generateHash(item.title + item.date),
      displayDate: item.date.substring(5).replace('-', '.'),
      gitInfo
    });
  });

  return Object.keys(groups).sort((a, b) => Number(b) - Number(a)).map<TimelineGroup>(year => ({
    year,
    commits: groups[year]
  }));
});

// 统计信息
const stats = computed(() => {
  const total = rawEvents.length;
  const types = rawEvents.reduce((acc, item) => {
    const t = getCommitType(item.title + item.description).type;
    acc[t] = (acc[t] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  return { total, types };
});
</script>

<template>
  <div class="timeline-view">
    <SiteTopBar :show-back="true" @back="handleBack" />
    <div class="timeline-view__container">
      
      <header class="timeline-header">
        <h1 class="glitch-title">Life & Code Commits_</h1>
        <p class="subtitle">记录这个空间的每一次迭代与进化</p>
        <div class="header-stats">
          <span class="stat-item">
            <span class="stat-value">{{ stats.total }}</span>
            <span class="stat-label">commits</span>
          </span>
          <span v-for="(count, type) in stats.types" :key="type" class="stat-item">
            <span class="stat-value">{{ count }}</span>
            <span class="stat-label">{{ type }}</span>
          </span>
        </div>
      </header>

      <div class="heatmap-section">
        <GithubHeatmap />
      </div>

      <div class="git-timeline-wrapper">
        <div v-for="group in groupedTimeline" :key="group.year" class="year-group">
          
          <h2 class="year-label">{{ group.year }}</h2>

          <div class="commit-list">
            <div class="year-continuous-line"></div>
            <div v-for="commit in group.commits" :key="commit.id" class="commit-item">
              
              <div class="git-axis">
                <div class="commit-node" :style="{ borderColor: commit.gitInfo.color }">
                  <div class="node-inner" :style="{ background: commit.gitInfo.color }"></div>
                </div>
              </div>

              <div class="commit-content glass-card">
                <div class="commit-meta">
                  <span class="commit-hash">{{ commit.hash }}</span>
                  <span 
                    class="commit-branch" 
                    :style="{ color: commit.gitInfo.color, background: commit.gitInfo.bg }"
                  >
                    <AppIcon name="git-branch" :size="14"/> {{ commit.gitInfo.branch }}
                  </span>
                  <span class="commit-date">{{ commit.displayDate }}</span>
                </div>
                <h3 class="commit-title">{{ commit.title }}</h3>
                <p class="commit-desc">{{ commit.description }}</p>
              </div>

            </div>
          </div>

        </div>
      </div>

      <!-- 底部终端光标 -->
      <div class="timeline-footer">
        <span class="footer-cursor">$</span>
        <span class="footer-text">end of history -- {{ rawEvents.length }} commits logged</span>
      </div>

    </div>
  </div>
</template>

<style scoped>
.timeline-view {
  min-height: 100vh;
  background: var(--bg-base);
  padding: 100px 24px 80px;
  view-transition-name: timeline-space-expansion;
}

.timeline-view__container {
  max-width: 860px;
  margin: 0 auto;
}

/* === 头部 === */
.timeline-header {
  margin-bottom: 40px;
}

.glitch-title {
  font-family: 'JetBrains Mono', monospace;
  font-size: clamp(2rem, 5vw, 3.5rem);
  font-weight: 900;
  color: var(--text-main);
  margin: 0 0 12px;
  letter-spacing: -1px;
}

.subtitle {
  color: var(--text-muted);
  font-size: 1.1rem;
  margin: 0 0 20px;
}

/* 统计栏 */
.header-stats {
  display: flex;
  gap: 24px;
  font-family: 'JetBrains Mono', monospace;
}

.stat-item {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.stat-value {
  font-size: 1.4rem;
  font-weight: 700;
  color: var(--text-main);
}

.stat-label {
  font-size: 0.75rem;
  color: var(--text-dim);
  text-transform: uppercase;
}

/* === 热力图 === */
.heatmap-section {
  margin-bottom: 60px;
}

/* === 初始隐藏状态：由 motion inView / scroll GPU 驱动入场 === */
.year-label, .commit-node, .glass-card, .year-continuous-line {
  opacity: 0;
  will-change: transform, opacity;
}

/* === Git 时间线 === */
.git-timeline-wrapper {
  display: flex;
  flex-direction: column;
}

.year-group {
  margin-bottom: 48px;
}

.year-label {
  font-size: 2.8rem;
  font-weight: 900;
  color: var(--text-dim);
  margin: 0 0 24px;
  font-family: 'JetBrains Mono', monospace;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  padding-bottom: 10px;
}

.commit-list {
  display: flex;
  flex-direction: column;
  position: relative;
}

/* 连续轴线：贯穿整个年份组，由 scroll() 驱动从上往下生长 */
.year-continuous-line {
  position: absolute;
  left: 11px; /* .git-axis 宽 24px 的中心 - 1px */
  top: 0;
  bottom: 0;
  width: 2px;
  background: rgba(255, 255, 255, 0.06);
  transform-origin: top;
  z-index: 0;
}

/* 入场动画已移除，由 motion inView GPU 驱动 */
.commit-item {
  display: flex;
  gap: 24px;
  position: relative;
  margin-bottom: 24px;
}

/* --- 极客轴线 --- */
.git-axis {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 24px;
  flex-shrink: 0;
}

/* per-item .branch-line 已被 .year-continuous-line 替代 */

.commit-node {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #0d0914;
  border: 2px solid;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2;
  margin-top: 6px;
  /* 排除 transform：WAAPI 独享 transform 矩阵，hover 用独立 scale 属性 */
  transition: box-shadow 0.4s var(--ease-jelly, cubic-bezier(0.34, 1.56, 0.64, 1));
}

.node-inner {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  opacity: 0;
  transition: opacity 0.3s ease;
}

.commit-item:hover .commit-node {
  /* 使用独立 scale 属性，不与 WAAPI 的 transform 冲突 */
  scale: 1.4;
  box-shadow: 0 0 15px rgba(255, 255, 255, 0.2);
}
.commit-item:hover .node-inner { opacity: 1; }

/* --- 右侧毛玻璃卡片 --- */
.glass-card {
  flex: 1;
  padding: 24px;
  border-radius: 16px;
  background: var(--bg-glass);
  border: 1px solid var(--border-glass);
  /* 排除 transform：WAAPI 独享 transform 矩阵，hover 用独立 translate 属性 */
  transition: background-color 0.4s ease, border-color 0.4s ease, box-shadow 0.4s ease, translate 0.4s var(--ease-jelly, cubic-bezier(0.34, 1.56, 0.64, 1));
}

.commit-item:hover .glass-card {
  background: rgba(255, 255, 255, 0.04);
  border-color: rgba(245, 158, 66, 0.15);
  /* 使用独立 translate 属性，不与 WAAPI 的 transform 冲突 */
  translate: 6px 0;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
}

.commit-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.85rem;
}

.commit-hash { color: #f59e42; font-weight: 600; }
.commit-branch { 
  display: flex; align-items: center; gap: 4px; 
  padding: 2px 8px; border-radius: 6px; font-weight: 600;
}
.commit-date { color: rgba(255, 255, 255, 0.4); margin-left: auto; }

.commit-title { font-size: 1.25rem; font-weight: 700; margin: 0 0 8px; color: var(--text-main); }
.commit-desc { margin: 0; color: var(--text-muted); line-height: 1.6; font-size: 0.95rem; }

/* === 底部终端光标 === */
.timeline-footer {
  margin-top: 60px;
  padding: 20px 0;
  border-top: 1px solid rgba(255, 255, 255, 0.05);
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.85rem;
  color: var(--text-dim);
  display: flex;
  align-items: center;
  gap: 8px;
}

.footer-cursor {
  color: #28c840;
  font-weight: 700;
  animation: cursor-blink 1s step-end infinite;
}

@keyframes cursor-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

/* === 移动端响应式 === */
@media (max-width: 768px) {
  .timeline-view { 
    padding: 80px 16px 40px; 
  }

  .glitch-title {
    font-size: 1.8rem;
  }

  .subtitle {
    font-size: 0.95rem;
  }

  .header-stats {
    gap: 16px;
    flex-wrap: wrap;
  }

  .stat-value {
    font-size: 1.1rem;
  }

  .year-label {
    font-size: 2rem;
  }

  .commit-item { 
    gap: 12px; 
    margin-bottom: 16px;
  }

  .git-axis { display: none; }
  .year-continuous-line { display: none; }

  .glass-card {
    padding: 16px;
    border-radius: 12px;
  }

  .commit-date { margin-left: 0; }
  .commit-meta { flex-wrap: wrap; gap: 8px; }
  .commit-title { font-size: 1.1rem; }
  .commit-desc { font-size: 0.85rem; }

  .heatmap-section {
    margin-bottom: 40px;
  }

  .timeline-footer {
    margin-top: 40px;
    font-size: 0.75rem;
  }
}
</style>