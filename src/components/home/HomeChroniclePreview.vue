<script setup lang="ts">
import { computed } from 'vue';
import timelineData from '../../../data/timeline.json';
import type { ResolvedPageCopy } from '../../utils/pageCopy';
import { groupTimelineByMonth } from '../../utils/timeline';
import { normalizeTimelineDocument } from '../../utils/timelineDocument';

defineProps<{
  copy: ResolvedPageCopy['chronicle'];
}>();

const emit = defineEmits<{
  open: [];
}>();

const months = groupTimelineByMonth(normalizeTimelineDocument(timelineData));
const scoreMonths = computed(() => [...months].slice(0, 5).reverse());
const latestMonth = computed(() => months[0] ?? null);
const latestEvents = computed(() => latestMonth.value?.events.slice(0, 2) ?? []);
const totalEvents = computed(() => months.reduce((total, month) => total + month.eventCount, 0));

const typeLabels: Record<string, string> = {
  milestone: '里程碑',
  feature: '功能',
  update: '更新',
  launch: '发布',
  optimization: '优化',
  fix: '修复',
  refactor: '重构',
  perf: '性能',
};

function formatMonth(month: (typeof months)[number]): string {
  return `${month.year}.${String(month.month).padStart(2, '0')}`;
}
</script>

<template>
  <div class="home-chronicle">
    <div class="home-chronicle__header">
      <div>
        <span class="home-chronicle__eyebrow">{{ copy.coverEyebrow }} / 05</span>
        <h2>{{ copy.scoreTitle }}</h2>
        <p>{{ copy.coverIntro }}</p>
      </div>
      <div class="home-chronicle__stats" aria-label="编年史统计">
        <span><strong>{{ totalEvents }}</strong><small> entries</small></span>
        <span><strong>{{ months.length }}</strong><small> active months</small></span>
      </div>
    </div>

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
          <small>{{ month.eventCount }} commits</small>
        </span>
      </div>
    </div>

    <div class="home-chronicle__footer">
      <div class="home-chronicle__latest">
        <span class="home-chronicle__latest-label">LATEST SIGNAL</span>
        <span v-if="latestEvents.length > 0" class="home-chronicle__latest-items">
          <span v-for="event in latestEvents" :key="event.id">
            <b>{{ typeLabels[event.type] ?? '记录' }}</b> {{ event.title }}
          </span>
        </span>
        <span v-else class="home-chronicle__latest-items">等待下一次记录</span>
      </div>
      <button type="button" class="home-chronicle__open" @click="emit('open')">
        <span>{{ copy.openLabel }}</span>
        <span aria-hidden="true">↗</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.home-chronicle {
  width: 100%;
  box-sizing: border-box;
  padding: clamp(24px, 4vw, 48px) clamp(2px, 2vw, 20px);
  border: 0;
  border-block: 1px solid var(--home-liquid-border, var(--border-glass));
  border-radius: 0;
  color: var(--text-main);
  background: transparent;
  box-shadow: none;
  text-align: left;
}

.home-chronicle__header,
.home-chronicle__footer {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 28px;
}

.home-chronicle__eyebrow,
.home-chronicle__latest-label {
  display: block;
  color: var(--color-primary);
  font: 600 .68rem/1.3 var(--font-family-mono);
  letter-spacing: .14em;
  text-transform: uppercase;
}

.home-chronicle h2 {
  max-width: 14ch;
  margin: 13px 0 10px;
  font: 500 clamp(2.2rem, 5vw, 4.8rem)/.98 var(--font-family-display-serif);
  letter-spacing: -.045em;
}

.home-chronicle__header p {
  max-width: 38ch;
  margin: 0;
  color: var(--text-muted);
  font-size: .92rem;
  line-height: 1.7;
}

.home-chronicle__stats {
  display: flex;
  flex: 0 0 auto;
  gap: 18px;
  padding-bottom: 3px;
  color: var(--text-muted);
  font: .7rem/1.4 var(--font-family-mono);
  text-transform: uppercase;
}

.home-chronicle__stats span { white-space: nowrap; }
.home-chronicle__stats strong { color: var(--text-main); font-size: 1.3rem; }
.home-chronicle__stats small { font-size: .62rem; }

.home-chronicle__score {
  margin: clamp(36px, 7vw, 72px) 0 clamp(28px, 5vw, 48px);
}

.home-chronicle__score-line {
  position: relative;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  align-items: center;
  min-height: 36px;
}

.home-chronicle__score-track {
  position: absolute;
  right: 0;
  left: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--color-primary), var(--home-liquid-border, var(--border-glass)), transparent);
}

.home-chronicle__score-point {
  position: relative;
  z-index: 1;
  justify-self: center;
  width: calc(10px + var(--point-scale) * 13px);
  height: calc(10px + var(--point-scale) * 13px);
  border: 1px solid color-mix(in srgb, var(--color-primary) 58%, var(--border-glass));
  border-radius: 50%;
  background: var(--bg-base);
  box-shadow: 0 0 0 6px var(--bg-base), 0 0 0 7px color-mix(in srgb, var(--color-primary) 14%, transparent);
}

.home-chronicle__score-point.is-latest {
  border-color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 70%, var(--bg-base));
  box-shadow: 0 0 0 6px var(--bg-base), 0 0 22px color-mix(in srgb, var(--color-primary) 42%, transparent);
}

.home-chronicle__score-labels {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 8px;
  margin-top: 14px;
}

.home-chronicle__score-labels span { display: grid; gap: 3px; color: var(--text-muted); text-align: center; }
.home-chronicle__score-labels b { color: var(--text-main); font: 600 .72rem/1.2 var(--font-family-mono); }
.home-chronicle__score-labels small { font-size: .66rem; }

.home-chronicle__footer { align-items: center; padding-top: 18px; border-top: 1px solid var(--home-liquid-border, var(--border-glass)); }
.home-chronicle__latest { display: grid; gap: 7px; min-width: 0; }
.home-chronicle__latest-items { display: grid; gap: 3px; max-width: 58ch; overflow: hidden; color: var(--text-muted); font-size: .78rem; text-overflow: ellipsis; white-space: nowrap; }
.home-chronicle__latest-items b { color: var(--text-main); font-weight: 600; }
.home-chronicle__open { display: inline-flex; align-items: center; gap: 12px; flex: 0 0 auto; min-height: 38px; padding: 4px 0 4px 16px; border: 0; border-left: 1px solid var(--color-primary); color: var(--text-main); background: transparent; cursor: pointer; font: 600 .76rem/1 var(--font-family-mono); transition: gap .32s var(--ease-out-expo), color .2s ease; }
.home-chronicle__open:hover, .home-chronicle__open:focus-visible { gap: 18px; color: var(--color-primary); }
.home-chronicle__open:focus-visible { outline: 2px solid color-mix(in srgb, var(--color-primary) 72%, white); outline-offset: 4px; }

@media (max-width: 768px) {
  .home-chronicle { padding: 18px 0 22px; }
  .home-chronicle__header, .home-chronicle__footer { display: grid; gap: 20px; }
  .home-chronicle__stats { justify-content: flex-start; }
  .home-chronicle h2 { font-size: clamp(2.2rem, 12vw, 3.6rem); }
  .home-chronicle__score { margin-block: 38px 30px; overflow-x: auto; padding: 0 10px 4px; }
  .home-chronicle__score-line, .home-chronicle__score-labels { min-width: 520px; }
  .home-chronicle__footer { align-items: flex-start; }
  .home-chronicle__open { justify-self: start; }
}

@media (prefers-reduced-motion: reduce) {
  .home-chronicle__open { transition: none; }
}
</style>
