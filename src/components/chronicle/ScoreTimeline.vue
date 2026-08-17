<script setup lang="ts">
import { computed, ref } from 'vue';
import AppIcon from '../common/AppIcon.vue';
import type { TimelineEvent } from '../../types/models';
import type { TimelineMonth } from '../../utils/timeline';
import { splitTimelineHighlight, type TimelineStage } from '../../utils/timelineView';
import TimelineEventCard from './TimelineEventCard.vue';

const props = defineProps<{
  months: readonly TimelineMonth[];
  visibleMonths: readonly TimelineMonth[];
  activeMonthKey: string;
  reducedMotion: boolean;
  copyTitle: string;
  copyHighlight: string;
  stage: Exclude<TimelineStage, 'cover' | 'detail'>;
  liftingEventId: string | null;
  staffCompressing: boolean;
}>();

const emit = defineEmits<{
  'select-month': [key: string];
  'select-event': [event: TimelineEvent];
  'shift-month': [direction: -1 | 1];
  back: [];
}>();

const pointerStartX = ref<number | null>(null);
const years = computed(() => Array.from(new Set(props.months.map(month => month.year))));
const titleSegments = computed(() => splitTimelineHighlight(props.copyTitle, props.copyHighlight));
const typeColors: Record<TimelineEvent['type'], string> = {
  milestone: '#c98944', feature: '#6d8f87', update: '#8c7c9f', launch: '#b56f5f', optimization: '#b78a48', fix: '#b66b67', refactor: '#8d788f', perf: '#608c8a',
};
const typeColor = (type: TimelineEvent['type']) => typeColors[type];
const density = (month: TimelineMonth) => Math.min(100, Math.round((month.eventCount / Math.max(5, props.months.reduce((max, item) => Math.max(max, item.eventCount), 0))) * 100));

function handleWheel(event: WheelEvent) {
  if (Math.abs(event.deltaY) < 10 && Math.abs(event.deltaX) < 10) return;
  emit('shift-month', event.deltaY > 0 || event.deltaX > 0 ? 1 : -1);
}

function handlePointerDown(event: PointerEvent) { pointerStartX.value = event.clientX; }
function handlePointerUp(event: PointerEvent) {
  if (pointerStartX.value === null) return;
  const delta = event.clientX - pointerStartX.value;
  pointerStartX.value = null;
  if (Math.abs(delta) < 32) return;
  emit('shift-month', delta < 0 ? 1 : -1);
}
function selectYear(year: number) {
  const month = props.months.find(item => item.year === year);
  if (month) emit('select-month', month.key);
}
function monthStyle(month: TimelineMonth) {
  return { '--month-density': `${density(month)}%` };
}
</script>

<template>
  <section class="score-timeline" :class="{ 'score-timeline--reduced-motion': reducedMotion, 'score-timeline--opening': stage === 'opening', 'score-timeline--settled': stage === 'score', 'score-timeline--closing': stage === 'closing', 'score-timeline--compressing': staffCompressing }" aria-labelledby="score-timeline-title">
    <header class="score-timeline__header">
      <div>
        <p class="score-timeline__eyebrow">CHRONICLE / MONTHLY SCORE</p>
        <h1 id="score-timeline-title"><template v-for="(segment, index) in titleSegments" :key="`${segment.text}-${index}`"><em v-if="segment.highlighted">{{ segment.text }}</em><span v-else>{{ segment.text }}</span></template></h1>
      </div>
      <button type="button" class="score-timeline__close" aria-label="收弦并返回编年史封面" @click="emit('back')"><AppIcon name="x" :size="17" /> <span>收弦</span></button>
    </header>

    <div v-if="months.length" class="score-timeline__toolbar">
      <div class="score-timeline__years" aria-label="年份索引">
        <span>INDEX</span>
        <button v-for="year in years" :key="year" type="button" :class="{ 'is-active': visibleMonths.some(month => month.year === year) }" @click="selectYear(year)">{{ year }}</button>
      </div>
      <div class="score-timeline__controls">
        <button type="button" aria-label="较旧月份" :disabled="activeMonthKey === months.at(-1)?.key" @click="emit('shift-month', 1)"><AppIcon name="arrow-left" :size="16" /></button>
        <span aria-live="polite">{{ activeMonthKey || '—' }}</span>
        <button type="button" aria-label="较新月份" :disabled="activeMonthKey === months[0]?.key" @click="emit('shift-month', -1)"><AppIcon name="arrow-right" :size="16" /></button>
      </div>
    </div>

    <div v-if="months.length" class="score-timeline__stage" @wheel="handleWheel" @pointerdown="handlePointerDown" @pointerup="handlePointerUp" @pointercancel="() => { pointerStartX = null; }">
      <div class="score-timeline__strings" aria-hidden="true">
        <span v-for="index in 5" :key="index" class="score-timeline__string" :class="{ 'score-timeline__string--central': index === 1 }" :style="{ '--string-delay': `${(index - 1) * 55}ms` }"></span>
      </div>
      <div class="score-timeline__months">
        <article v-for="month in visibleMonths" :key="month.key" class="score-month" :class="{ 'is-active': month.key === activeMonthKey }" :style="monthStyle(month)">
          <button type="button" class="score-month__heading" :aria-current="month.key === activeMonthKey ? 'date' : undefined" @click="emit('select-month', month.key)">
            <span class="score-month__date">{{ month.label }}</span>
            <span class="score-month__count">{{ month.eventCount }} 条记录</span>
          </button>
          <div class="score-month__density" aria-hidden="true"><span></span></div>
          <div v-if="month.quietIntervals.length" class="score-month__rest" aria-label="安静休止区间">
            <span class="score-month__rest-line" aria-hidden="true"></span>
            <span>安静了 {{ month.quietDays }} 天</span>
          </div>
          <div class="score-month__events">
            <TimelineEventCard v-for="(event, index) in month.events" :key="event.id" :event="event" :index="index" :is-lifting="liftingEventId === event.id" :is-compressing="staffCompressing" @select="emit('select-event', $event)" />
          </div>
          <div class="score-month__types" aria-label="事件类型密度">
            <i v-for="(count, type) in month.typeDensity" :key="type" v-show="count" :style="{ backgroundColor: typeColor(type as TimelineEvent['type']), width: `${Math.max(5, (count / month.eventCount) * 100)}%` }"></i>
          </div>
        </article>
      </div>
    </div>
    <div v-else class="score-timeline__empty" role="status">
      <AppIcon name="archive" :size="23" aria-hidden="true" />
      <strong>琴谱仍是一片安静</strong>
      <span>还没有可供展开的月份记录。</span>
      <button type="button" @click="emit('back')">返回档案封面</button>
    </div>
    <p class="score-timeline__hint"><kbd>←</kbd><kbd>→</kbd> 浏览月份 · 拖动琴弦 · 点击卡片展开记录</p>
  </section>
</template>

<style scoped>
.score-timeline { width: min(1160px, 100%); margin: 0 auto; padding: clamp(18px, 3vw, 30px) 0 60px; }
.score-timeline__header { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; margin-bottom: 22px; }
.score-timeline__eyebrow { margin: 0 0 11px; color: var(--accent); font-size: .65rem; letter-spacing: .18em; }
.score-timeline h1 { margin: 0; color: var(--text-main); font-family: Georgia, var(--font-family-display-serif), serif; font-size: clamp(2.1rem, 5vw, 4.8rem); font-weight: 500; letter-spacing: -.05em; line-height: .98; }
.score-timeline h1 span, .score-timeline h1 em { font: inherit; }
.score-timeline h1 em { color: var(--accent); font-style: normal; }
.score-timeline__close { display: inline-flex; align-items: center; gap: 7px; min-height: 42px; padding: 0 14px; border: 1px solid var(--surface-card-border); border-radius: 999px; color: var(--text-muted); background: var(--surface-card-bg); cursor: pointer; font: inherit; }
.score-timeline__close:hover, .score-timeline__close:focus-visible { color: var(--text-main); border-color: var(--accent); }
.score-timeline__close:focus-visible, .score-timeline__years button:focus-visible, .score-timeline__controls button:focus-visible, .score-month__heading:focus-visible { outline: 2px solid color-mix(in srgb, var(--accent) 72%, white); outline-offset: 3px; }
.score-timeline__toolbar { display: flex; align-items: center; justify-content: space-between; gap: 20px; margin-bottom: 20px; padding: 10px 0; border-top: 1px solid var(--surface-card-border); border-bottom: 1px solid var(--surface-card-border); }
.score-timeline__years { display: flex; align-items: center; gap: 10px; overflow-x: auto; color: var(--text-muted); font-size: .66rem; white-space: nowrap; }
.score-timeline__years span { margin-right: 5px; color: var(--accent); letter-spacing: .14em; }
.score-timeline__years button { padding: 3px 0; border: 0; border-bottom: 1px solid transparent; color: var(--text-muted); background: transparent; cursor: pointer; font: inherit; }
.score-timeline__years button:hover, .score-timeline__years button.is-active { border-color: var(--accent); color: var(--text-main); }
.score-timeline__controls { display: flex; align-items: center; gap: 12px; color: var(--text-muted); font-family: Georgia, serif; font-size: .78rem; }
.score-timeline__controls button { display: grid; width: 32px; height: 32px; place-items: center; border: 1px solid var(--surface-card-border); border-radius: 50%; color: var(--text-main); background: transparent; cursor: pointer; }
.score-timeline__controls button:hover:not(:disabled) { border-color: var(--accent); color: var(--accent); }
.score-timeline__controls button:disabled { opacity: .35; cursor: not-allowed; }
.score-timeline__stage { position: relative; overflow: hidden; touch-action: pan-y; }
.score-timeline__strings { position: absolute; z-index: 0; inset: 0; display: grid; grid-template-rows: repeat(5, 1fr); padding: 30px 0; pointer-events: none; }
.score-timeline__string { display: block; height: 1px; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--accent) 34%, var(--surface-card-border)) 12%, color-mix(in srgb, var(--accent) 20%, var(--surface-card-border)) 88%, transparent); transform-origin: left; animation: string-in .72s var(--ease-out-expo) both; animation-delay: var(--string-delay); opacity: .42; transition: opacity .38s var(--ease-standard), transform .52s var(--ease-out-expo); }
.score-timeline__string--central { height: 2px; opacity: .82; box-shadow: 0 0 14px color-mix(in srgb, var(--accent) 24%, transparent); }
.score-timeline--opening .score-timeline__string:not(.score-timeline__string--central) { opacity: .1; transform: scaleX(.08); }
.score-timeline--opening .score-timeline__string--central { opacity: 1; transform: scaleX(1.04); }
.score-timeline--settled .score-timeline__string:not(.score-timeline__string--central) { opacity: .42; transform: scaleX(1); }
.score-timeline--closing .score-timeline__string:not(.score-timeline__string--central) { opacity: .1; transform: scaleX(.08); }
.score-timeline--closing .score-timeline__string--central { opacity: .9; transform: scaleX(1.04); }
.score-timeline--compressing .score-timeline__strings { transform: scaleY(.72); transform-origin: center; transition: transform .18s var(--ease-standard); }
.score-timeline__months { position: relative; z-index: 1; display: grid; grid-template-columns: repeat(6, minmax(150px, 1fr)); align-items: start; gap: 14px; }
.score-month { min-width: 0; padding: 16px 11px 12px; border: 1px solid transparent; border-radius: 17px; background: color-mix(in srgb, var(--bg-base) 66%, transparent); transition: border-color .3s var(--ease-standard), background-color .3s var(--ease-standard), transform .3s var(--ease-out-expo); }
.score-month.is-active { border-color: color-mix(in srgb, var(--accent) 44%, var(--surface-card-border)); background: color-mix(in srgb, var(--surface-card-bg) 68%, transparent); transform: translateY(-5px); }
.score-month__heading { display: grid; width: 100%; gap: 6px; padding: 0 3px; border: 0; color: var(--text-main); background: transparent; text-align: left; cursor: pointer; }
.score-month__date { font-family: Georgia, serif; font-size: .95rem; }
.score-month__count { color: var(--text-muted); font-size: .66rem; }
.score-month__density { height: 3px; margin: 15px 3px 13px; overflow: hidden; border-radius: 4px; background: var(--surface-card-border); }
.score-month__density span { display: block; width: var(--month-density); height: 100%; border-radius: inherit; background: var(--accent); transition: width .5s var(--ease-out-expo); }
.score-month__rest { display: flex; align-items: center; gap: 7px; margin: 0 3px 12px; color: var(--text-muted); font-size: .62rem; }
.score-month__rest-line { flex: 1; height: 1px; border-top: 1px dashed var(--surface-card-border); }
.score-month__events { display: grid; gap: 9px; }
.score-month__types { display: flex; gap: 2px; height: 3px; margin: 13px 4px 0; overflow: hidden; border-radius: 5px; background: var(--surface-card-border); opacity: .85; }
.score-month__types i { display: block; min-width: 2px; height: 100%; }
.score-timeline__hint { margin: 20px 0 0; color: var(--text-muted); font-size: .68rem; text-align: center; }
.score-timeline__empty { display: grid; min-height: 290px; place-items: center; align-content: center; gap: 10px; border: 1px dashed var(--surface-card-border); border-radius: 20px; color: var(--text-muted); text-align: center; }
.score-timeline__empty strong { color: var(--text-main); font-family: Georgia, serif; font-size: 1.15rem; font-weight: 500; }
.score-timeline__empty span { font-size: .78rem; }
.score-timeline__empty button { min-height: 40px; margin-top: 8px; padding: 0 15px; border: 1px solid var(--surface-card-border); border-radius: 999px; color: var(--text-main); background: var(--surface-card-bg); cursor: pointer; font: inherit; }
.score-timeline__hint kbd { display: inline-grid; width: 20px; height: 20px; margin: 0 2px; place-items: center; border: 1px solid var(--surface-card-border); border-radius: 4px; font-family: var(--font-family-ui); }
@keyframes string-in { from { opacity: 0; transform: scaleX(.2); } to { opacity: .42; transform: scaleX(1); } }
@media (max-width: 1279px) {
  /* 窄平板保留五个月份，但把可视窗口交给横向滚动，避免月份列被裁切。 */
  .score-timeline__stage {
    overflow-x: auto;
    margin-inline: -8px;
    padding-inline: 8px;
    scrollbar-width: thin;
  }
  .score-timeline__months {
    width: max-content;
    min-width: 100%;
    grid-template-columns: repeat(5, minmax(132px, 1fr));
  }
}
@media (max-width: 768px) { .score-timeline { padding-top: 4px; } .score-timeline__header { align-items: flex-start; } .score-timeline__close span { display: none; } .score-timeline__close { width: 42px; padding: 0; justify-content: center; } .score-timeline__toolbar { align-items: flex-start; flex-direction: column; gap: 10px; } .score-timeline__controls { align-self: stretch; justify-content: space-between; } .score-timeline__months { grid-template-columns: repeat(3, minmax(170px, 1fr)); width: max-content; } .score-timeline__stage { overflow-x: auto; margin-inline: -8px; padding-inline: 8px; scrollbar-width: none; } .score-timeline__stage::-webkit-scrollbar { display: none; } .score-timeline__strings { width: 100%; min-width: 540px; } }
@media (prefers-reduced-motion: reduce) { .score-timeline__string { animation: none; transition: none; } .score-month, .score-month__density span { transition: none; } .score-timeline--compressing .score-timeline__strings { transform: none; } }
</style>
