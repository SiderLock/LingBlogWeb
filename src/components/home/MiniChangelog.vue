<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';

const router = useRouter();

interface TimelineEntry {
  id: string;
  date: string;
  title: string;
  description: string;
  type?: string;
}

// 从 timeline.json 读取最新 3 条（通过 fetch 动态加载）
const changelogs = ref<{ date: string; text: string }[]>([
  { date: '加载中...', text: '' },
]);

onMounted(async () => {
  try {
    const res = await fetch('/data/timeline.json');
    const data: TimelineEntry[] = await res.json();
    changelogs.value = data.slice(0, 3).map(entry => {
      const d = new Date(entry.date);
      const dateStr = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
      const text = entry.title.replace(/^v[\d.]+\s*-\s*/, '');
      return { date: dateStr, text };
    });
  } catch {
    changelogs.value = [{ date: '——', text: '加载失败' }];
  }
});

function launchTimeline() {
  if (!document.startViewTransition) {
    router.push('/timeline');
    return;
  }
  document.startViewTransition(async () => {
    router.push('/timeline');
    await router.isReady();
  });
}
</script>

<template>
  <div class="mini-changelog" view-transition-name="timeline-space-expansion">
    <!-- 高光呼吸线 -->
    <div class="mini-changelog__accent-line"></div>

    <!-- Mac 终端控制台头部 -->
    <div class="mini-changelog__header">
      <div class="mini-changelog__dots">
        <span class="dot dot--red"></span>
        <span class="dot dot--yellow"></span>
        <span class="dot dot--green"></span>
      </div>
      <span class="mini-changelog__path">~ / 翎巡 / home / update_history</span>
      <div class="mini-changelog__live">
        <span class="live-dot"></span>
        <span class="live-text">LIVE</span>
      </div>
    </div>

    <!-- 阶梯式错落入场日志 -->
    <div class="mini-changelog__entries">
      <div
        v-for="(log, i) in changelogs"
        :key="i"
        class="log-entry"
        :style="{ animationDelay: `${(i + 1) * 80}ms` }"
      >
        <span class="log-entry__date">{{ log.date }}</span>
        <span class="log-entry__text">{{ log.text }}</span>
      </div>
    </div>

    <!-- 启动时光机按钮 -->
    <button class="mini-changelog__btn" @click="launchTimeline">
      启动时光机
    </button>
  </div>
</template>

<style scoped>
.mini-changelog {
  /* 终极毛玻璃参数 */
  background: rgba(10, 10, 10, 0.4);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
  border-radius: 16px;
  padding: 24px;
  max-width: 520px;
  width: 100%;
  position: relative;
  overflow: hidden;
}

/* 高光呼吸线 */
.mini-changelog__accent-line {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 80px;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(255, 180, 50, 0.6), transparent);
}

/* Mac 终端控制台头部 */
.mini-changelog__header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 16px;
  margin-bottom: 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.mini-changelog__dots {
  display: flex;
  gap: 6px;
}

.dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}

.dot--red { background: #ff5f57; }
.dot--yellow { background: #febc2e; }
.dot--green { background: #28c840; }

.mini-changelog__path {
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.5);
  flex: 1;
}

.mini-changelog__live {
  display: flex;
  align-items: center;
  gap: 4px;
}

.live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #f59e42;
  animation: live-pulse 2s ease-in-out infinite;
}

@keyframes live-pulse {
  0%, 100% { opacity: 1; box-shadow: 0 0 8px rgba(245, 158, 66, 0.6); }
  50% { opacity: 0.4; box-shadow: 0 0 4px rgba(245, 158, 66, 0.3); }
}

.live-text {
  font-size: 11px;
  color: rgba(245, 158, 66, 0.8);
  font-weight: 600;
  letter-spacing: 0.05em;
}

/* 日志条目 */
.mini-changelog__entries {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.log-entry {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  opacity: 0;
  transform: translateY(20px);
  animation: log-slide-in 0.5s var(--ease-jelly) forwards;
  transition: all 0.3s var(--ease-jelly);
}

/* 聚光灯效果：悬浮时其他条目变暗 */
.mini-changelog__entries:hover .log-entry:not(:hover) {
  opacity: 0.3 !important;
  transform: scale(0.98);
  filter: blur(1px);
}

@keyframes log-slide-in {
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.log-entry__date {
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  color: rgba(255, 180, 50, 0.7);
  white-space: nowrap;
  padding-top: 1px;
}

.log-entry__text {
  font-size: 14px;
  color: rgba(255, 255, 255, 0.7);
  line-height: 1.5;
}

/* 启动时光机按钮 */
.mini-changelog__btn {
  margin-top: 20px;
  padding: 10px 24px;
  background: rgba(245, 158, 66, 0.15);
  border: 1px solid rgba(245, 158, 66, 0.3);
  border-radius: 8px;
  color: rgba(255, 180, 50, 0.9);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.3s var(--ease-jelly);
}

.mini-changelog__btn:hover {
  background: rgba(245, 158, 66, 0.25);
  border-color: rgba(245, 158, 66, 0.5);
  transform: scale(1.02);
}

.mini-changelog__btn:active {
  transform: scale(0.98);
}

/* View Transitions API 全局样式 */
:global(::view-transition-old(timeline-space-expansion)),
:global(::view-transition-new(timeline-space-expansion)) {
  animation-duration: 0.8s;
  animation-timing-function: cubic-bezier(0.34, 1.56, 0.64, 1);
}
</style>
