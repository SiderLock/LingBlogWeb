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

  // --- 原生滚动揭示 + 连续线生长 + 首屏交错 ---
  nextTick(() => {
    const motionTargets = document.querySelectorAll<HTMLElement>('.year-label, .commit-node, .glass-card, .year-continuous-line');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      motionTargets.forEach(element => {
        element.style.opacity = '1';
        element.style.transform = 'none';
      });
      return;
    }

    // 1. 年份标题：从左侧滑入
    const yearLabels = document.querySelectorAll('.year-label');
    if (yearLabels.length) {
      const stop = inView(yearLabels, (element) => {
        animate(element,
          { opacity: [0, 1], x: [-30, 0] },
          { duration: 0.6, ease: [0.16, 1, 0.3, 1] }
        );
      }, { margin: '-50px' });
      cleanups.push(stop);
    }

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

    // 3. Commit 卡片：首屏交错入场 + 非首屏批量 inView 入场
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
    if (belowFoldItems.length) {
      const stop = inView(belowFoldItems, (element) => {
        const node = element.querySelector<HTMLElement>('.commit-node');
        const card = element.querySelector<HTMLElement>('.glass-card');
        if (node) animate(node, { opacity: [0, 1], scale: [0.5, 1] }, { type: spring, stiffness: 300, damping: 20 });
        if (card) animate(card, { opacity: [0, 1], x: [40, 0] }, { duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.1 });
      }, { margin: '-80px' });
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
      
      <header class="timeline-header surface-sheen">
        <div class="timeline-kicker">
          <AppIcon name="git-branch" :size="15" />
          <span>repository / changelog</span>
        </div>
        <h1 class="glitch-title">Life & Code Commits_</h1>
        <p class="subtitle">记录这个空间的每一次迭代与进化</p>
        <div class="header-stats" role="list" aria-label="提交分类统计">
          <span class="stat-item" role="listitem">
            <span class="stat-value">{{ stats.total }}</span>
            <span class="stat-label">commits</span>
          </span>
          <span v-for="(count, type) in stats.types" :key="type" class="stat-item" role="listitem">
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
          
          <h2 class="year-label">
            <span>{{ group.year }}</span>
            <span class="year-count">{{ group.commits.length }} commits</span>
          </h2>

          <div class="commit-list">
            <div class="year-continuous-line"></div>
            <div
              v-for="commit in group.commits"
              :key="commit.id"
              class="commit-item"
              :style="{ '--commit-color': commit.gitInfo.color, '--commit-bg': commit.gitInfo.bg }"
            >
              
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
  --timeline-surface: var(--surface-card-bg);
  --timeline-surface-strong: var(--surface-card-bg-strong);
  --timeline-border: var(--surface-card-border);
  --timeline-line: rgba(83, 63, 48, 0.13);
  --timeline-secondary: rgba(29, 29, 31, 0.68);
  --timeline-tertiary: rgba(29, 29, 31, 0.48);
  position: relative;
  min-height: 100vh;
  overflow: clip;
  padding: 112px 24px 80px;
  color: var(--text-main);
  background:
    radial-gradient(circle at 12% 7%, rgba(245, 158, 66, 0.12), transparent 30rem),
    radial-gradient(circle at 88% 32%, rgba(206, 147, 216, 0.08), transparent 34rem),
    var(--bg-base);
  view-transition-name: timeline-space-expansion;
}

:global([data-theme="dark"] .timeline-view) {
  --timeline-surface: var(--surface-card-bg);
  --timeline-surface-strong: var(--surface-card-bg-strong);
  --timeline-border: var(--surface-card-border);
  --timeline-line: rgba(255, 238, 223, 0.12);
  --timeline-secondary: rgba(255, 255, 255, 0.7);
  --timeline-tertiary: rgba(255, 255, 255, 0.48);
}

.timeline-view::before {
  content: '';
  position: fixed;
  inset: 0;
  pointer-events: none;
  opacity: 0.18;
  background-image:
    linear-gradient(var(--timeline-line) 1px, transparent 1px),
    linear-gradient(90deg, var(--timeline-line) 1px, transparent 1px);
  background-size: 72px 72px;
  mask-image: linear-gradient(to bottom, black, transparent 78%);
}

.timeline-view__container {
  position: relative;
  z-index: 1;
  width: min(100%, 960px);
  margin: 0 auto;
}

.timeline-header {
  margin-bottom: 28px;
  padding: clamp(24px, 4vw, 38px);
  border: 1px solid var(--timeline-border);
  border-radius: 28px;
  background:
    radial-gradient(circle at 88% 12%, rgba(245, 158, 66, 0.16), transparent 36%),
    var(--timeline-surface);
  -webkit-backdrop-filter: blur(22px) saturate(145%);
  backdrop-filter: blur(22px) saturate(145%);
  box-shadow:
    var(--surface-card-shadow);
}

.timeline-kicker {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 16px;
  color: #f59e42;
  font: 700 0.75rem/1 'JetBrains Mono', monospace;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.glitch-title {
  margin: 0 0 10px;
  color: var(--text-main);
  font-family: 'JetBrains Mono', monospace;
  font-size: clamp(2.1rem, 5vw, 3.65rem);
  font-weight: 900;
  line-height: 1.04;
  letter-spacing: -0.055em;
  text-wrap: balance;
}

.subtitle {
  margin: 0 0 24px;
  color: var(--timeline-secondary);
  font-size: 1.04rem;
}

.header-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
  font-family: 'JetBrains Mono', monospace;
}

.stat-item {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  min-height: 34px;
  padding: 7px 11px;
  border: 1px solid var(--timeline-border);
  border-radius: 11px;
  background: var(--timeline-surface-strong);
}

.stat-item:first-child {
  border-color: rgba(245, 158, 66, 0.28);
  background: rgba(245, 158, 66, 0.1);
}

.stat-value {
  color: var(--text-main);
  font-size: 1.08rem;
  font-weight: 800;
}

.stat-label {
  color: var(--timeline-tertiary);
  font-size: 0.68rem;
  text-transform: uppercase;
}

.heatmap-section {
  margin-bottom: 56px;
}

.heatmap-section :deep(.heatmap-glass-card) {
  box-sizing: border-box;
  border-color: var(--timeline-border);
  border-radius: 24px;
  background: var(--timeline-surface);
  box-shadow: var(--surface-card-shadow);
}

.heatmap-section :deep(.heatmap-header),
.heatmap-section :deep(.heatmap-footer) {
  border-color: var(--timeline-border);
}

.year-label,
.commit-node,
.glass-card,
.year-continuous-line {
  opacity: 0;
  will-change: transform, opacity;
}

.git-timeline-wrapper {
  display: flex;
  flex-direction: column;
}

.year-group {
  margin-bottom: 52px;
}

.year-label {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 20px;
  margin: 0 0 22px;
  padding: 0 2px 12px;
  border-bottom: 1px solid var(--timeline-line);
  color: var(--timeline-tertiary);
  font: 900 2.7rem/1 'JetBrains Mono', monospace;
  letter-spacing: -0.05em;
}

.year-count {
  color: var(--timeline-tertiary);
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.commit-list {
  position: relative;
  display: flex;
  flex-direction: column;
}

.year-continuous-line {
  position: absolute;
  z-index: 0;
  top: 0;
  bottom: 0;
  left: 12px;
  width: 2px;
  background: linear-gradient(to bottom, rgba(245, 158, 66, 0.5), var(--timeline-line) 14%, var(--timeline-line) 88%, transparent);
  transform-origin: top;
}

.commit-item {
  position: relative;
  display: flex;
  gap: 22px;
  margin-bottom: 20px;
}

.git-axis {
  position: relative;
  display: flex;
  flex: 0 0 26px;
  flex-direction: column;
  align-items: center;
  width: 26px;
}

.commit-node {
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  margin-top: 9px;
  border: 2px solid;
  border-radius: 50%;
  background: var(--bg-base);
  box-shadow: 0 0 0 5px var(--bg-base);
  transition:
    box-shadow 0.25s ease,
    scale 0.25s var(--ease-jelly, cubic-bezier(0.34, 1.56, 0.64, 1));
}

.node-inner {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  opacity: 0;
  transition: opacity 0.2s ease;
}

.commit-item:hover .commit-node,
.commit-item:focus-within .commit-node {
  scale: 1.22;
  box-shadow:
    0 0 0 5px var(--bg-base),
    0 0 18px var(--commit-bg);
}

.commit-item:hover .node-inner,
.commit-item:focus-within .node-inner {
  opacity: 1;
}

.glass-card {
  position: relative;
  flex: 1;
  overflow: hidden;
  padding: 22px 24px;
  border: 1px solid var(--timeline-border);
  border-radius: 19px;
  background:
    linear-gradient(135deg, var(--commit-bg), transparent 34%),
    var(--timeline-surface);
  /* 124 条记录不再各自创建模糊层，保留玻璃色泽但显著减轻滚动合成压力。 */
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.18),
    0 10px 28px rgba(40, 28, 22, 0.07);
  transition:
    border-color 0.25s ease,
    box-shadow 0.3s ease,
    translate 0.3s var(--ease-jelly, cubic-bezier(0.34, 1.56, 0.64, 1));
}

.glass-card::before {
  content: '';
  position: absolute;
  top: 18px;
  bottom: 18px;
  left: 0;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--commit-color);
  opacity: 0.54;
}

.glass-card::after {
  content: '';
  position: absolute;
  top: 0;
  right: 20px;
  left: 20px;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--surface-card-highlight), transparent);
  pointer-events: none;
}

.commit-item:hover .glass-card,
.commit-item:focus-within .glass-card {
  translate: 4px 0;
  border-color: color-mix(in srgb, var(--commit-color) 72%, var(--timeline-border));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    0 18px 42px rgba(38, 25, 19, 0.12),
    0 0 22px var(--commit-bg);
}

.commit-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.8rem;
}

.commit-hash {
  color: var(--commit-color);
  font-weight: 800;
}

.commit-branch {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border: 1px solid currentColor;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
}

.commit-date {
  margin-left: auto;
  color: var(--timeline-tertiary);
  font-size: 0.74rem;
  font-weight: 700;
}

.commit-title {
  margin: 0 0 8px;
  color: var(--text-main);
  font-size: 1.16rem;
  font-weight: 750;
  line-height: 1.42;
}

.commit-desc {
  margin: 0;
  color: var(--timeline-secondary);
  font-size: 0.92rem;
  line-height: 1.72;
}

.timeline-footer {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 56px;
  padding: 20px 4px;
  border-top: 1px solid var(--timeline-line);
  color: var(--timeline-tertiary);
  font: 0.82rem/1.5 'JetBrains Mono', monospace;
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

@media (max-width: 768px) {
  .timeline-view {
    padding: 84px 12px 40px;
  }

  .timeline-view::before {
    background-size: 48px 48px;
  }

  .timeline-header {
    margin-bottom: 18px;
    padding: 21px 18px;
    border-radius: 22px;
  }

  .timeline-kicker {
    margin-bottom: 13px;
    font-size: 0.66rem;
  }

  .glitch-title {
    font-size: clamp(1.65rem, 8.2vw, 2.2rem);
    letter-spacing: -0.06em;
  }

  .subtitle {
    margin-bottom: 18px;
    font-size: 0.91rem;
    line-height: 1.6;
  }

  .header-stats {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 7px;
  }

  .stat-item {
    justify-content: center;
    min-width: 0;
    padding: 6px 8px;
  }

  .stat-item:last-child:nth-child(odd) {
    grid-column: 1 / -1;
  }

  .heatmap-section {
    margin-bottom: 38px;
  }

  .heatmap-section :deep(.heatmap-glass-card) {
    padding: 17px;
    border-radius: 20px;
  }

  .heatmap-section :deep(.heatmap-header) {
    align-items: flex-start;
    gap: 12px;
  }

  .heatmap-section :deep(.header-status) {
    font-size: 0.68rem;
  }

  .year-group {
    margin-bottom: 40px;
  }

  .year-label {
    margin-bottom: 16px;
    padding-bottom: 9px;
    font-size: 2rem;
  }

  .year-count {
    font-size: 0.62rem;
  }

  .year-continuous-line {
    left: 7px;
  }

  .commit-item {
    gap: 10px;
    margin-bottom: 14px;
  }

  .git-axis {
    flex-basis: 16px;
    width: 16px;
  }

  .commit-node {
    width: 12px;
    height: 12px;
    margin-top: 12px;
    box-shadow: 0 0 0 3px var(--bg-base);
  }

  .node-inner {
    width: 4px;
    height: 4px;
  }

  .glass-card {
    min-width: 0;
    padding: 16px 15px;
    border-radius: 16px;
  }

  .glass-card::before {
    top: 14px;
    bottom: 14px;
    width: 2px;
  }

  .commit-meta {
    flex-wrap: wrap;
    gap: 7px;
    margin-bottom: 10px;
  }

  .commit-date {
    margin-left: auto;
  }

  .commit-title {
    font-size: 1rem;
  }

  .commit-desc {
    font-size: 0.83rem;
    line-height: 1.67;
  }

  .timeline-footer {
    margin-top: 38px;
    padding-inline: 2px;
    font-size: 0.7rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .year-label,
  .commit-node,
  .glass-card,
  .year-continuous-line {
    opacity: 1;
    transform: none !important;
    transition: none;
  }

  .footer-cursor {
    animation: none;
  }
}
</style>
