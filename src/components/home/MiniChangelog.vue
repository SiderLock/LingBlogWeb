<script setup lang="ts">
import { computed, ref, onMounted } from 'vue';
import { getPublicTimelineEntries, toTimelineEvent } from '../../utils/timelineDocument.ts';
import { useTimelineDocument } from '../../composables/useTimelineDocument';

const isMobile = ref(false);
// 编年史文档：构建期快照即时渲染，/api/timeline 运行时刷新后热替换。
const timelineDocument = useTimelineDocument();

const changelogs = computed<{ date: string; text: string }[]>(() => {
  try {
    const document = timelineDocument.value;
    const limit = isMobile.value ? 3 : 6;
    const publicEntries = getPublicTimelineEntries(document);
    const featuredEntries = publicEntries.filter(entry => entry.presentation.featured);
    const selectedEntries = (featuredEntries.length > 0 ? featuredEntries : publicEntries).slice(0, limit);
    return selectedEntries.map(entry => {
      const event = toTimelineEvent(entry);
      if (!event) return { date: '——', text: '日期待补充' };
      const d = new Date(event.date);
      const dateStr = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
      const releaseTitle = entry.presentation.releaseId
        ? document.releases.find(release => release.id === entry.presentation.releaseId)?.title
        : null;
      const text = releaseTitle ?? event.title;
      return { date: dateStr, text };
    });
  } catch {
    return [{ date: '——', text: '加载失败' }];
  }
});

onMounted(() => {
  isMobile.value = window.matchMedia('(max-width: 768px)').matches;
});
</script>

<template>
  <div class="mini-changelog">
    <!-- 高光呼吸线 -->
    <div class="mini-changelog__accent-line"></div>

    <!-- 扫描线背景 -->
    <div class="mini-changelog__scanline-bg" data-animate></div>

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
        :style="{ animationDelay: `${(i + 1) * 100}ms` }"
      >
        <span class="log-entry__icon">$</span>
        <span class="log-entry__date">{{ log.date }}</span>
        <span class="log-entry__text">{{ log.text }}</span>
      </div>
    </div>

    <!-- 底部光标闪烁行 -->
    <div class="mini-changelog__footer">
      <span class="footer-prompt">>_</span>
      <span class="footer-cursor"></span>
    </div>
  </div>
</template>

<style scoped>
.mini-changelog {
  background: var(--surface-card-bg);
  backdrop-filter: blur(var(--surface-card-blur)) saturate(136%);
  -webkit-backdrop-filter: blur(var(--surface-card-blur)) saturate(136%);
  border: 1px solid var(--surface-card-border);
  box-shadow: var(--surface-card-shadow);
  border-radius: 16px;
  padding: 28px;
  width: 100%;
  height: 100%;
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* 高光呼吸线 */
.mini-changelog__accent-line {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 120px;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(255, 180, 50, 0.8), transparent);
  animation: accent-breathe 3s ease-in-out infinite;
}
@keyframes accent-breathe {
  0%, 100% { width: 80px; opacity: 0.6; }
  50% { width: 160px; opacity: 1; }
}

/* 扫描线背景 */
.mini-changelog__scanline-bg {
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(
    180deg,
    transparent 0px,
    transparent 3px,
    rgba(255, 255, 255, 0.015) 3px,
    rgba(255, 255, 255, 0.015) 4px
  );
  pointer-events: none;
  z-index: 0;
}

/* Mac 终端控制台头部 */
.mini-changelog__header {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 14px;
  padding-bottom: 18px;
  margin-bottom: 8px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.mini-changelog__dots {
  display: flex;
  gap: 7px;
}

.dot {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  transition: transform 0.3s ease;
}
.dot:hover { transform: scale(1.2); }

.dot--red { background: #ff5f57; box-shadow: 0 0 6px rgba(255, 95, 87, 0.3); }
.dot--yellow { background: #febc2e; box-shadow: 0 0 6px rgba(254, 188, 46, 0.3); }
.dot--green { background: #28c840; box-shadow: 0 0 6px rgba(40, 200, 64, 0.3); }

.mini-changelog__path {
  font-family: var(--font-family-mono), 'HarmonyOS Sans SC', sans-serif;
  font-size: 14px;
  color: var(--text-muted);
  flex: 1;
}

.mini-changelog__live {
  display: flex;
  align-items: center;
  gap: 5px;
}

.live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent);
  animation: live-pulse 2s ease-in-out infinite;
}

@keyframes live-pulse {
  0%, 100% { opacity: 1; box-shadow: 0 0 8px color-mix(in srgb, var(--accent) 55%, transparent); }
  50% { opacity: 0.4; box-shadow: 0 0 4px color-mix(in srgb, var(--accent) 28%, transparent); }
}

.live-text {
  font-size: 12px;
  color: var(--accent);
  font-weight: 600;
  letter-spacing: 0.08em;
  font-family: 'JetBrains Mono', monospace;
}

/* 日志条目 */
.mini-changelog__entries {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 14px;
  flex: 1;
  justify-content: center;
  padding: 8px 0;
}

.log-entry {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  opacity: 0;
  transform: translateX(-12px);
  animation: log-slide-in 0.5s var(--ease-jelly) forwards;
  transition:
    opacity 0.28s var(--ease-standard),
    transform 0.32s var(--ease-out-expo),
    background 0.28s var(--ease-standard);
  padding: 4px 8px;
  border-radius: 6px;
}

.log-entry:hover {
  background: rgba(255, 180, 50, 0.06);
  transform: translateX(4px) !important;
}

/* 聚光灯效果：悬浮时其他条目变暗 */
.mini-changelog__entries:hover .log-entry:not(:hover) {
  opacity: 0.56 !important;
  transform: translateX(-2px);
}

@keyframes log-slide-in {
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

.log-entry__icon {
  font-family: 'JetBrains Mono', monospace;
  font-size: 15px;
  color: rgba(92, 255, 92, 0.6);
  font-weight: 700;
  flex-shrink: 0;
  padding-top: 1px;
}

.log-entry__date {
  font-family: 'JetBrains Mono', monospace;
  font-size: 14px;
  color: rgba(255, 180, 50, 0.75);
  white-space: nowrap;
  font-weight: 500;
  flex-shrink: 0;
}

.log-entry__text {
  font-size: 15px;
  color: var(--text-muted);
  line-height: 1.5;
  font-family: var(--font-family-mono), 'HarmonyOS Sans SC', sans-serif;
}

/* 底部光标闪烁行 */
.mini-changelog__footer {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 4px;
  padding-top: 14px;
  margin-top: 4px;
  border-top: 1px solid rgba(255, 255, 255, 0.04);
}

.footer-prompt {
  font-family: 'JetBrains Mono', monospace;
  font-size: 14px;
  color: rgba(92, 255, 92, 0.6);
  font-weight: 700;
}

.footer-cursor {
  width: 8px;
  height: 16px;
  background: rgba(92, 255, 92, 0.7);
  animation: cursor-blink 1s step-end infinite;
  border-radius: 1px;
}

@media (max-width: 768px) {
  .mini-changelog {
    padding: 16px;
    border-radius: 18px;
  }

  .mini-changelog__header {
    gap: 8px;
    padding-bottom: 10px;
    margin-bottom: 4px;
  }

  .mini-changelog__dots {
    gap: 5px;
  }

  .dot {
    width: 10px;
    height: 10px;
  }

  .mini-changelog__path {
    min-width: 0;
    font-size: 11px;
    line-height: 1.35;
  }

  .live-text {
    font-size: 10px;
  }

  .mini-changelog__entries {
    gap: 7px;
    padding: 4px 0;
  }

  .log-entry {
    gap: 7px;
    padding: 3px 4px;
  }

  .log-entry__icon,
  .log-entry__date {
    font-size: 12px;
  }

  .log-entry__text {
    display: -webkit-box;
    overflow: hidden;
    font-size: 12px;
    line-height: 1.35;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .mini-changelog__footer {
    padding-top: 8px;
    margin-top: 0;
  }
}

@media (max-width: 768px) and (max-height: 720px) {
  .log-entry:nth-child(n + 3) {
    display: none;
  }
}

@keyframes cursor-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

/* View Transitions API 全局样式 */
:global(::view-transition-old(timeline-space-expansion)),
:global(::view-transition-new(timeline-space-expansion)) {
  animation-duration: 0.56s;
  animation-timing-function: var(--ease-out-expo);
}
</style>
