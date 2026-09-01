<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import type { ResolvedPageCopy } from '../../utils/pageCopy';
import { groupTimelineByMonth } from '../../utils/timeline';
import { useTimelineDocument } from '../../composables/useTimelineDocument';
import ArchiveCover from '../chronicle/ArchiveCover.vue';

const props = defineProps<{
  copy: ResolvedPageCopy['chronicle'];
}>();

const emit = defineEmits<{
  open: [];
}>();

// 编年史文档：构建期快照即时渲染，/api/timeline 运行时刷新后热替换。
const timelineDocument = useTimelineDocument();

const isFlipped = ref(false);
let flipTimer: number | undefined;

function handleFlipOpen(event: Event) {
  const target = event.target as HTMLElement;
  // 翻转背面的「启动时光机」按钮由 handleBackOpen 处理，避免这里把它翻回去。
  if (target.closest('.archive-cover__open')) return;
  isFlipped.value = !isFlipped.value;
}

function handleBackOpen() {
  emit('open');
}

onBeforeUnmount(() => {
  if (flipTimer !== undefined) window.clearTimeout(flipTimer);
});

const months = computed(() => groupTimelineByMonth(timelineDocument.value));
const scoreMonths = computed(() => [...months.value].slice(0, 5).reverse());
const maxScoreCount = computed(() => Math.max(1, ...scoreMonths.value.map((month) => month.eventCount)));
const latestMonth = computed(() => months.value[0] ?? null);
const latestEvents = computed(() => latestMonth.value?.events.slice(0, 8) ?? []);
const totalEvents = computed(() => months.value.reduce((total, month) => total + month.eventCount, 0));
const years = computed(() => Array.from(new Set(months.value.map((month) => month.year))));
const latestEvent = computed(() => latestMonth.value?.events[0] ?? null);

const typeLabels: Record<string, string> = {
  milestone: 'MILESTONE',
  feature: 'FEATURE',
  update: 'UPDATE',
  launch: 'LAUNCH',
  optimization: 'OPTIMIZE',
  fix: 'FIX',
  refactor: 'REFACTOR',
  perf: 'PERF',
};

const typeDistribution = computed(() => {
  const counts = new Map<string, number>();
  for (const month of months.value) {
    for (const event of month.events) {
      const type = event.type ?? 'update';
      counts.set(type, (counts.get(type) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([type, count]) => ({ type, label: typeLabels[type] ?? type.toUpperCase(), count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
});

function typeColor(type: string): string {
  if (type === 'feature' || type === 'launch') return 'var(--color-primary)';
  if (type === 'optimization' || type === 'perf') return 'var(--color-mint)';
  if (type === 'fix' || type === 'refactor') return 'var(--color-secondary)';
  return 'var(--color-accent)';
}

function formatMonth(month: (typeof months.value)[number]): string {
  return `${month.year}.${String(month.month).padStart(2, '0')}`;
}
</script>

<template>
  <div class="home-chronicle">
    <header class="home-chronicle__masthead">
      <span class="home-chronicle__eyebrow">{{ props.copy.coverEyebrow }}</span>
      <div class="home-chronicle__stats" aria-label="编年史统计">
        <span><strong>{{ totalEvents }}</strong> entries</span>
        <span><strong>{{ months.length }}</strong> active months</span>
      </div>
    </header>

    <div class="home-chronicle__grid">
      <article
        class="home-chronicle__terminal sheen-sweep"
        :class="{ 'is-flipped': isFlipped }"
        role="button"
        tabindex="0"
        aria-label="网站编年史，点击翻面"
        :aria-pressed="isFlipped"
        @click="handleFlipOpen"
        @keydown.enter.prevent="handleFlipOpen"
        @keydown.space.prevent="handleFlipOpen"
      >
        <div class="home-chronicle__flip">
          <div class="home-chronicle__flip-face home-chronicle__flip-face--front">
            <div class="home-chronicle__branch-head">
              <span class="home-chronicle__branch-name">main</span>
              <span class="home-chronicle__branch-meta">{{ latestMonth ? formatMonth(latestMonth) : '—' }} · {{ totalEvents }} commits</span>
              <span class="home-chronicle__live"><i aria-hidden="true"></i>LIVE</span>
            </div>

            <div class="home-chronicle__terminal-copy">
              <span class="home-chronicle__panel-label">GIT CHRONICLE</span>
              <h2>{{ props.copy.scoreTitle }}</h2>
              <p>{{ props.copy.coverIntro }}</p>
            </div>

            <div class="home-chronicle__commits" aria-label="最近提交">
              <div class="home-chronicle__commit-line" aria-hidden="true"></div>
              <div
                v-for="(event, index) in latestEvents"
                :key="event.id"
                class="home-chronicle__commit"
                :class="{ 'is-latest': index === 0 }"
              >
                <span class="home-chronicle__commit-dot" aria-hidden="true"></span>
                <time :datetime="event.date">{{ event.date.slice(5, 10) }}</time>
                <span class="home-chronicle__commit-body">
                  <b>{{ typeLabels[event.type] ?? 'ENTRY' }}</b>
                  {{ event.title }}
                </span>
              </div>
              <p v-if="latestEvents.length === 0" class="home-chronicle__empty">等待下一次记录</p>
            </div>

            <div v-if="typeDistribution.length > 0" class="home-chronicle__type-share" aria-label="提交类型分布">
              <span v-for="item in typeDistribution" :key="item.type" class="home-chronicle__type-item">
                <i aria-hidden="true" :style="{ background: typeColor(item.type) }"></i>
                <span>{{ item.label }}</span>
                <b>{{ item.count }}</b>
              </span>
            </div>

            <span class="home-chronicle__flip-hint" aria-hidden="true">
              <span>点击翻面</span>
              <span>↻</span>
            </span>
          </div>

          <div class="home-chronicle__flip-face home-chronicle__flip-face--back">
            <ArchiveCover
              :copy="props.copy"
              :years="years"
              :event-count="totalEvents"
              :latest-event="latestEvent"
              class="home-chronicle__archive-cover"
              @open="handleBackOpen"
            />
            <span class="home-chronicle__flip-back-hint" aria-hidden="true">点击空白处返回</span>
          </div>
        </div>
      </article>

      <article class="home-chronicle__activity">
        <span class="home-chronicle__panel-label">ACTIVITY / MONTHLY PULSE</span>
        <div v-if="scoreMonths.length > 0" class="home-chronicle__score" aria-label="最近五个活跃月份">
          <div class="home-chronicle__score-line" aria-hidden="true">
            <span class="home-chronicle__score-track"></span>
            <span
              v-for="month in scoreMonths"
              :key="month.key"
              class="home-chronicle__score-point"
              :class="{ 'is-latest': month.key === latestMonth?.key }"
              :style="{ '--point-scale': String(Math.min(1, 0.45 + month.eventCount / 18)) }"
            ></span>
          </div>
          <div class="home-chronicle__score-labels">
            <span v-for="month in scoreMonths" :key="month.key">
              <b>{{ formatMonth(month) }}</b>
              <small>{{ month.eventCount }}</small>
            </span>
          </div>
        </div>
        <div v-if="scoreMonths.length > 0" class="home-chronicle__bars" aria-hidden="true">
          <span
            v-for="month in scoreMonths"
            :key="`bar-${month.key}`"
            :style="{ '--bar-height': `${Math.max(18, Math.round((month.eventCount / maxScoreCount) * 100))}%` }"
          ></span>
        </div>
        <p v-else class="home-chronicle__empty">等待更多记录</p>
      </article>

      <article class="home-chronicle__latest">
        <span class="home-chronicle__panel-label">LATEST ENTRY</span>
        <strong>{{ latestEvent?.title || '尚无记录' }}</strong>
        <p class="home-chronicle__latest-desc">{{ latestEvent?.description || '暂无描述' }}</p>
        <time :datetime="latestEvent?.date || ''">{{ latestEvent?.date || '等待第一条记录' }}</time>
      </article>
    </div>
  </div>
</template>

<style scoped>
.home-chronicle {
  container-type: inline-size;
  width: 100%;
  color: var(--text-main);
}

.home-chronicle__masthead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  min-height: 30px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--home-liquid-border, var(--border-glass));
}

.home-chronicle__eyebrow,
.home-chronicle__panel-label {
  color: var(--color-primary);
  font: 700 .72rem/1.3 var(--font-family-mono);
  letter-spacing: .13em;
  text-transform: uppercase;
}

.home-chronicle__stats {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 14px;
  color: var(--text-muted);
  font: .72rem/1.3 var(--font-family-mono);
  text-transform: uppercase;
}

.home-chronicle__stats strong {
  color: var(--text-main);
  font-size: 1rem;
}

.home-chronicle__grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(240px, .85fr);
  grid-template-rows: minmax(0, 1fr) minmax(120px, .72fr);
  gap: 14px;
  min-height: min(460px, calc(100dvh - 250px));
  margin-top: 18px;
}

.home-chronicle__terminal,
.home-chronicle__activity,
.home-chronicle__latest {
  min-width: 0;
  border: 1px solid var(--home-liquid-border, var(--border-glass));
  border-radius: 18px;
  background: linear-gradient(145deg, color-mix(in srgb, var(--surface-card-bg) 88%, var(--color-primary) 12%), color-mix(in srgb, var(--surface-card-bg) 92%, transparent));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .22), 0 18px 42px rgba(50, 33, 25, .06);
}

.home-chronicle__terminal {
  grid-row: 1 / 3;
  position: relative;
  display: flex;
  padding: 0;
  overflow: hidden;
  cursor: pointer;
  perspective: 1200px;
  transition: transform .3s var(--ease-standard), box-shadow .3s var(--ease-standard), border-color .3s var(--ease-standard);
}

/* 终端质感：右上角一点主色辉光 + 极淡横向扫描线，压在卡片渐变之上、内容之下 */
.home-chronicle__terminal::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background:
    radial-gradient(circle at 86% -6%, color-mix(in srgb, var(--color-primary) 10%, transparent), transparent 42%),
    repeating-linear-gradient(180deg, transparent 0 3px, color-mix(in srgb, var(--text-main) 3.5%, transparent) 3px 4px);
}

@media (hover: hover) {
  .home-chronicle__terminal:hover {
    transform: translateY(-3px);
    border-color: color-mix(in srgb, var(--color-primary) 34%, var(--home-liquid-border, var(--border-glass)));
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, .26), 0 6px 18px rgba(50, 33, 25, .05), 0 26px 58px rgba(50, 33, 25, .11);
  }
}

/* 站内按压惯例：独立 scale 属性，不与悬停 translateY 打架 */
.home-chronicle__terminal:active {
  scale: .988;
}

/* 翻到背面时阴影更沉：像卡片被拿在手里换了面 */
.home-chronicle__terminal.is-flipped {
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .22), 0 12px 30px rgba(50, 33, 25, .08), 0 30px 70px rgba(50, 33, 25, .12);
}

.home-chronicle__terminal:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--color-primary) 72%, white);
  outline-offset: 3px;
}

.home-chronicle__flip {
  position: relative;
  flex: 1;
  width: 100%;
  height: 100%;
  min-height: 100%;
  transform-style: preserve-3d;
  /* 弹簧曲线：翻面越过 180° 再回落，像真实卡片的惯性落定 */
  transition: transform 0.62s var(--ease-spring);
}

.home-chronicle__terminal.is-flipped .home-chronicle__flip {
  transform: rotateY(180deg);
}

.home-chronicle__flip-face {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  padding: 20px;
  overflow: hidden;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
}

.home-chronicle__flip-face--back {
  transform: rotateY(180deg);
  padding: 0;
  overflow: auto;
  background: transparent;
}

.home-chronicle__flip-hint {
  margin-top: auto;
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 12px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 38%, var(--home-liquid-border, var(--border-glass)));
  border-radius: 999px;
  color: var(--text-muted);
  background: color-mix(in srgb, var(--surface-card-bg) 72%, transparent);
  font: 600 .68rem/1 var(--font-family-mono);
  letter-spacing: .08em;
  opacity: .82;
  transition: opacity .22s var(--ease-standard), transform .22s var(--ease-standard), border-color .22s var(--ease-standard);
}

/* 悬停时 ↻ 翻半圈：把「翻面」这件事预先演示给指尖 */
.home-chronicle__flip-hint span:last-child {
  display: inline-block;
  transition: transform .5s var(--ease-spring);
}

@media (hover: hover) {
  .home-chronicle__terminal:hover .home-chronicle__flip-hint span:last-child {
    transform: rotate(-180deg);
  }
}

.home-chronicle__terminal:hover .home-chronicle__flip-hint,
.home-chronicle__terminal:focus-visible .home-chronicle__flip-hint {
  opacity: 1;
  border-color: color-mix(in srgb, var(--color-primary) 62%, var(--home-liquid-border, var(--border-glass)));
  transform: translateY(-1px);
}

.home-chronicle__flip-back-hint {
  position: absolute;
  top: 12px;
  right: 14px;
  padding: 5px 10px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 30%, var(--home-liquid-border, var(--border-glass)));
  border-radius: 999px;
  color: var(--text-muted);
  background: color-mix(in srgb, var(--surface-card-bg) 78%, transparent);
  font: 600 .62rem/1 var(--font-family-mono);
  letter-spacing: .06em;
  pointer-events: none;
}

/* 将 Timeline 入口封面 ArchiveCover 压缩进翻转背面 */
.home-chronicle__archive-cover {
  width: 100%;
  height: 100%;
  min-height: 0;
  margin: 0;
  padding: 20px;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  gap: 18px;
  grid-template-columns: minmax(90px, .22fr) minmax(0, 1fr) minmax(120px, .3fr);
}

.home-chronicle__archive-cover :deep(.archive-cover__aside) {
  gap: 10px;
  font-size: .6rem;
}

.home-chronicle__archive-cover :deep(.archive-cover__rule) {
  height: 64px;
}

.home-chronicle__archive-cover :deep(.archive-cover__body) {
  align-self: center;
  max-width: 520px;
}

.home-chronicle__archive-cover :deep(.archive-cover__entry-string) {
  margin-bottom: 14px;
}

.home-chronicle__archive-cover :deep(.archive-cover__eyebrow) {
  margin-bottom: 10px;
  font-size: .66rem;
}

.home-chronicle__archive-cover :deep(.archive-cover h1) {
  font-size: clamp(2rem, 4.5vw, 3.4rem);
}

.home-chronicle__archive-cover :deep(.archive-cover__intro) {
  margin-top: 14px;
  font-size: .82rem;
  line-height: 1.6;
}

.home-chronicle__archive-cover :deep(.archive-cover__stats) {
  margin: 18px 0 14px;
  gap: 18px;
}

.home-chronicle__archive-cover :deep(.archive-cover__stat strong) {
  font-size: 1.1rem;
}

.home-chronicle__archive-cover :deep(.archive-cover__stat span) {
  font-size: .6rem;
}

.home-chronicle__archive-cover :deep(.archive-cover__open) {
  min-height: 40px;
  padding: 5px 6px 5px 14px;
  font-size: .78rem;
}

.home-chronicle__archive-cover :deep(.archive-cover__open-icon) {
  width: 28px;
  height: 28px;
}

.home-chronicle__archive-cover :deep(.archive-cover__open-icon svg) {
  width: 15px;
  height: 15px;
}

.home-chronicle__archive-cover :deep(.archive-cover__hint) {
  margin-top: 10px;
  font-size: .66rem;
}

.home-chronicle__archive-cover :deep(.archive-cover__recent) {
  gap: 5px;
}

.home-chronicle__archive-cover :deep(.archive-cover__recent-label) {
  font-size: .58rem;
}

.home-chronicle__archive-cover :deep(.archive-cover__recent strong) {
  font-size: .9rem;
}

.home-chronicle__archive-cover :deep(.archive-cover__recent span:last-child) {
  font-size: .66rem;
}

.home-chronicle__branch-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-bottom: 13px;
  border-bottom: 1px solid var(--home-liquid-border, var(--border-glass));
  color: var(--text-muted);
  font: 600 .7rem/1 var(--font-family-mono);
}

.home-chronicle__branch-name {
  color: var(--color-primary);
  font-weight: 700;
}

.home-chronicle__branch-meta {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-muted);
}

.home-chronicle__live {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--color-mint);
}

.home-chronicle__live i {
  position: relative;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--color-mint);
  box-shadow: 0 0 8px color-mix(in srgb, var(--color-mint) 70%, transparent);
}

/* LIVE 心跳：外扩光环用 transform/opacity 驱动 */
.home-chronicle__live i::after {
  content: '';
  position: absolute;
  inset: -1px;
  border-radius: 50%;
  border: 1px solid var(--color-mint);
  animation: chronicle-live-ring 2.4s var(--ease-standard) infinite;
}

@keyframes chronicle-live-ring {
  0% { transform: scale(1); opacity: .8; }
  70%, 100% { transform: scale(2.4); opacity: 0; }
}

.home-chronicle__terminal-copy { margin-top: 18px; }
.home-chronicle__terminal-copy h2 {
  max-width: 12ch;
  margin: 9px 0 8px;
  font: 500 clamp(1.55rem, 5cqw, 2.65rem)/.98 var(--font-family-display-serif);
  letter-spacing: -.055em;
}
.home-chronicle__terminal-copy p { max-width: 34ch; margin: 0; color: var(--text-muted); font-size: .85rem; line-height: 1.65; }

.home-chronicle__commits {
  position: relative;
  display: grid;
  gap: 9px;
  margin-top: 18px;
  padding-left: 18px;
}

.home-chronicle__commit-line {
  position: absolute;
  left: 5px;
  top: 6px;
  bottom: 6px;
  width: 1px;
  background: color-mix(in srgb, var(--color-primary) 42%, var(--home-liquid-border, var(--border-glass)));
}

.home-chronicle__commit {
  position: relative;
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr);
  gap: 10px;
  border-radius: 8px;
  color: var(--text-muted);
  font-size: .82rem;
  line-height: 1.5;
  transition: background-color .22s var(--ease-standard);
}

.home-chronicle__commit-dot {
  position: absolute;
  left: -18px;
  top: 5px;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 2px solid var(--surface-card-bg);
  background: var(--color-primary);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--color-primary) 55%, transparent), 0 0 12px color-mix(in srgb, var(--color-primary) 32%, transparent);
}

.home-chronicle__commit time { color: color-mix(in srgb, var(--color-primary) 72%, var(--text-muted)); font: 600 .74rem/1.3 var(--font-family-mono); }

@media (hover: hover) {
  .home-chronicle__commit:hover {
    background: color-mix(in srgb, var(--color-primary) 6%, transparent);
  }

  .home-chronicle__commit:hover .home-chronicle__commit-body {
    color: var(--text-main);
  }
}

/* 最新一条提亮：正文浮到主色阶、点更亮，视线先落在最近的一次记录上 */
.home-chronicle__commit.is-latest .home-chronicle__commit-body {
  color: var(--text-main);
}

.home-chronicle__commit.is-latest .home-chronicle__commit-dot {
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--color-primary) 62%, transparent), 0 0 16px color-mix(in srgb, var(--color-primary) 46%, transparent);
}

.home-chronicle__commit-body {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color .22s var(--ease-standard);
}
.home-chronicle__commit-body b { margin-right: 5px; color: var(--text-main); font: 600 .72rem/1 var(--font-family-mono); letter-spacing: .04em; }
.home-chronicle__empty { margin: 0; color: var(--text-muted); font-size: .72rem; }

.home-chronicle__type-share {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--home-liquid-border, var(--border-glass));
}

.home-chronicle__type-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--text-muted);
  font: 600 .7rem/1.2 var(--font-family-mono);
  letter-spacing: .04em;
  text-transform: uppercase;
}

.home-chronicle__type-item i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.home-chronicle__type-item b {
  color: var(--text-main);
}

.home-chronicle__score { margin-top: auto; padding-top: 18px; }
.home-chronicle__score-line { position: relative; display: grid; grid-template-columns: repeat(5, 1fr); align-items: center; min-height: 25px; }
.home-chronicle__score-track { position: absolute; right: 0; left: 0; height: 1px; background: linear-gradient(90deg, transparent, var(--color-primary), var(--home-liquid-border, var(--border-glass)), transparent); }
.home-chronicle__score-point { position: relative; z-index: 1; justify-self: center; width: calc(7px + var(--point-scale) * 7px); height: calc(7px + var(--point-scale) * 7px); border: 1px solid color-mix(in srgb, var(--color-primary) 64%, var(--border-glass)); border-radius: 50%; background: var(--bg-base); box-shadow: 0 0 0 4px var(--surface-card-bg); }
.home-chronicle__score-point.is-latest { border-color: var(--color-primary); background: var(--color-primary); box-shadow: 0 0 0 4px var(--surface-card-bg), 0 0 16px color-mix(in srgb, var(--color-primary) 35%, transparent); }
.home-chronicle__score-labels { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; margin-top: 10px; }
.home-chronicle__score-labels span { display: grid; gap: 2px; color: var(--text-muted); text-align: center; }
.home-chronicle__score-labels b { color: var(--text-main); font: 600 .68rem/1.2 var(--font-family-mono); }
.home-chronicle__score-labels small { font: .68rem/1 var(--font-family-mono); }

.home-chronicle__activity {
  grid-row: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px;
  overflow: hidden;
}

.home-chronicle__activity .home-chronicle__score {
  margin-top: 18px;
  padding-top: 0;
}

.home-chronicle__latest {
  grid-row: 2;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 8px;
  padding: 18px;
  overflow: hidden;
}

.home-chronicle__latest strong {
  color: var(--text-main);
  font: 500 clamp(1rem, 1.6vw, 1.3rem)/1.3 var(--font-family-display-serif);
}

.home-chronicle__latest time {
  color: var(--text-muted);
  font: 600 .72rem/1.2 var(--font-family-mono);
}

.home-chronicle__latest-desc {
  margin: 0;
  color: var(--text-muted);
  font-size: .78rem;
  line-height: 1.55;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.home-chronicle__bars {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  height: 110px;
  margin-top: 12px;
}

.home-chronicle__bars span {
  flex: 1;
  height: var(--bar-height);
  min-height: 18px;
  border-radius: 6px 6px 0 0;
  background: linear-gradient(180deg, color-mix(in srgb, var(--color-primary) 72%, white), color-mix(in srgb, var(--color-primary) 38%, transparent));
  opacity: .8;
}

.home-chronicle__bars span:last-child {
  background: linear-gradient(180deg, var(--color-primary), color-mix(in srgb, var(--color-primary) 48%, transparent));
  opacity: 1;
}

@container (max-width: 460px) {
  .home-chronicle__masthead { align-items: flex-start; flex-direction: column; gap: 8px; }
  .home-chronicle__stats { justify-content: flex-start; }
  .home-chronicle__grid { grid-template-columns: 1fr; grid-template-rows: auto auto; min-height: 0; gap: 12px; }
  /* 手机上收敛为「终端入口 + 最新条目」双卡：ACTIVITY 月度脉冲在窄屏里把
     三卡总高压到一屏之外（实测 ~900px > 686px 可视预算），且其信息在
     /timeline 完整版中更有阅读价值，隐藏比压缩更能保住每张卡的完整性。 */
  .home-chronicle__activity { display: none; }
  /* 终端卡翻面是绝对定位面，高度全靠 min-height 提供：值必须 ≥ 内容实高，
     否则提交列表/类型分布会被无声裁掉（实测 355px 时内容 518px，裁 165px）。
     配合限流提交条数把内容收回 ~450px 内。 */
  .home-chronicle__commit:nth-child(n + 7) { display: none; }
  .home-chronicle__terminal { grid-row: auto; min-height: 452px; }
  .home-chronicle__flip-face { padding: 16px; }
  .home-chronicle__latest { grid-row: auto; min-height: 0; }
  .home-chronicle__latest-desc { -webkit-line-clamp: 2; }
}

@media (min-width: 769px) {
  .home-chronicle__grid {
    min-height: clamp(460px, calc(100dvh - 250px), 620px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-chronicle__flip { transition-duration: 0.01ms; }
  .home-chronicle__live i::after { animation: none; opacity: 0; }
  .home-chronicle__flip-hint span:last-child { transition: none; }
}
</style>
