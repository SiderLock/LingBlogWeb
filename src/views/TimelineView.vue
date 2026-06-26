<script setup lang="ts">
import { onMounted, computed } from 'vue';
import { setPageMeta } from '../services/seo';
import AppIcon from '../components/common/AppIcon.vue';
import GithubHeatmap from '../components/home/GithubHeatmap.vue';
import SiteTopBar from '../components/layout/SiteTopBar.vue';
import timelineData from '../../data/timeline.json';

type TimelineSourceItem = {
  id: string;
  date: string;
  title: string;
  description: string;
};

type RawEvent = {
  id: number;
  date: string;
  title: string;
  description: string;
};

// 将 timeline.json 统一转换成页面使用的 rawEvents 格式
const rawEvents: RawEvent[] = (timelineData as TimelineSourceItem[]).map(item => ({
  id: Number(item.id),
  date: item.date.trim(),
  title: item.title,
  description: item.description,
}));

onMounted(() => {
  setPageMeta({
    title: '网站编年史',
    description: '翎巡的个人网站编年史与版本里程碑',
    type: 'website',
  });
  window.scrollTo(0, 0); // 确保转场后在最顶部
});

// --- 核心算法：自动将普通数据转化为 Git-Branch 数据结构 ---

// 1. 生成伪随机的 6 位 Commit Hash (保证同一条数据 hash 永远一样)
function generateHash(str: string) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = Math.imul(31, hash) + str.charCodeAt(i) | 0;
  }
  return Math.abs(hash).toString(16).substring(0, 6).padStart(6, '0');
}

// 2. 智能打标签：根据标题和描述自动分类 Branch
function getCommitType(text: string) {
  const t = text.toLowerCase();
  if (t.includes('修复') || t.includes('bug') || t.includes('解决')) 
    return { branch: 'hotfix', type: 'Fix', color: '#ff5f57', bg: 'rgba(255,95,87,0.1)' };
  if (t.includes('重构') || t.includes('优化') || t.includes('重做')) 
    return { branch: 'refactor', type: 'Refactor', color: '#febc2e', bg: 'rgba(254,188,46,0.1)' };
  if (t.includes('设计') || t.includes('ui') || t.includes('视觉') || t.includes('胶囊')) 
    return { branch: 'design', type: 'Design', color: '#c45eff', bg: 'rgba(196,94,255,0.1)' };
  return { branch: 'main', type: 'Feat', color: '#28c840', bg: 'rgba(40,200,64,0.1)' };
}

// 3. 按年份分组装配数据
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
  
  // 首先按日期降序排列
  const sorted = [...rawEvents].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  sorted.forEach(item => {
    const year = item.date.split('-')[0];
    if (!groups[year]) groups[year] = [];
    
    const gitInfo = getCommitType(item.title + item.description);
    
    groups[year].push({
      ...item,
      hash: generateHash(item.title + item.date),
      displayDate: item.date.substring(5).replace('-', '.'), // 转换成 06.24 格式
      gitInfo
    });
  });

  // 返回按年份倒序的数组
  return Object.keys(groups).sort((a, b) => Number(b) - Number(a)).map<TimelineGroup>(year => ({
    year,
    commits: groups[year]
  }));
});
</script>

<template>
  <div class="timeline-view" view-transition-name="timeline-space-expansion">
    <SiteTopBar />
    <div class="timeline-view__container">
      
      <header class="timeline-header">
        <h1 class="glitch-title">Life & Code Commits_</h1>
        <p class="subtitle">记录这个空间的每一次迭代与进化</p>
      </header>

      <div class="heatmap-section">
        <GithubHeatmap />
      </div>

      <div class="git-timeline-wrapper">
        <div v-for="group in groupedTimeline" :key="group.year" class="year-group">
          
          <h2 class="year-label">{{ group.year }}</h2>

          <div class="commit-list">
            <div v-for="commit in group.commits" :key="commit.id" class="commit-item">
              
              <div class="git-axis">
                <div class="branch-line"></div>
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

    </div>
  </div>
</template>

<style scoped>
.timeline-view {
  min-height: 100vh;
  background: var(--bg-base); /* 强制对齐主页日照金山底色，防转场穿帮 */
  padding: 100px 24px 80px;
}

.timeline-view__container {
  max-width: 860px;
  margin: 0 auto;
}

/* === 头部与热力图区域 === */
.timeline-header {
  margin-bottom: 40px;
}

.glitch-title {
  font-family: 'JetBrains Mono', monospace;
  font-size: clamp(2.5rem, 5vw, 3.5rem);
  font-weight: 900;
  color: var(--text-main);
  margin: 0 0 12px;
  letter-spacing: -1px;
}

.subtitle {
  color: var(--text-muted);
  font-size: 1.1rem;
  margin: 0;
}

.heatmap-section {
  margin-bottom: 60px;
}

/* === Git-Branch 编年史主体 === */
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
  color: var(--text-dim); /* 极低透明度的巨大年份字 */
  margin: 0 0 24px;
  font-family: 'JetBrains Mono', monospace;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  padding-bottom: 10px;
}

.commit-list {
  display: flex;
  flex-direction: column;
}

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

.branch-line {
  position: absolute;
  top: 24px;
  bottom: -24px;
  width: 2px;
  background: rgba(255, 255, 255, 0.06);
}
.commit-item:last-child .branch-line { display: none; } /* 最后一项去线 */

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
  transition: all 0.4s var(--ease-jelly, cubic-bezier(0.34, 1.56, 0.64, 1));
}

.node-inner {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  opacity: 0;
  transition: opacity 0.3s ease;
}

.commit-item:hover .commit-node {
  transform: scale(1.4);
  box-shadow: 0 0 15px rgba(255, 255, 255, 0.2);
}
.commit-item:hover .node-inner { opacity: 1; }

/* --- 右侧毛玻璃日志卡片 --- */
.glass-card {
  flex: 1;
  padding: 24px;
  border-radius: 16px;
  background: var(--bg-glass);
  border: 1px solid var(--border-glass);
  transition: all 0.4s var(--ease-jelly, cubic-bezier(0.34, 1.56, 0.64, 1));
}

.commit-item:hover .glass-card {
  background: rgba(255, 255, 255, 0.04);
  border-color: rgba(245, 158, 66, 0.15); /* 日照金山反光 */
  transform: translateX(6px); /* 悬浮右移推背感 */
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
.commit-date { color: rgba(255, 255, 255, 0.4); margin-left: auto; } /* 靠右对齐 */

.commit-title { font-size: 1.25rem; font-weight: 700; margin: 0 0 8px; color: var(--text-main); }
.commit-desc { margin: 0; color: var(--text-muted); line-height: 1.6; font-size: 0.95rem; }

/* 移动端响应式 */
@media (max-width: 768px) {
  .timeline-view { padding: 80px 16px 40px; }
  .commit-item { gap: 12px; }
  .git-axis { display: none; } /* 移动端隐藏轴线留出空间 */
  .commit-date { margin-left: 0; }
  .commit-meta { flex-wrap: wrap; }
}
</style>