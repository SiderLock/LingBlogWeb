<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import timelineData from '../../data/timeline.json';
import ArchiveCover from '../components/chronicle/ArchiveCover.vue';
import ScoreTimeline from '../components/chronicle/ScoreTimeline.vue';
import TimelineEventDetail from '../components/chronicle/TimelineEventDetail.vue';
import { useAppStore } from '../stores/app';
import { setPageMeta } from '../services/seo';
import { getMonthWindow, groupTimelineByMonth } from '../utils/timeline';
import { normalizeTimelineDocument } from '../utils/timelineDocument.ts';
import {
  parseTimelineRestoration,
  readTimelineEventQuery,
  resolveTimelineEntryState,
  serializeTimelineRestoration,
  shiftTimelineMonth,
  TIMELINE_STATE_STORAGE_KEY,
  type TimelineRestorationState,
  type TimelineStage,
} from '../utils/timelineView';
import type { TimelineEvent } from '../types/models';
import { useMotionLifecycle } from '../composables/useMotionLifecycle';

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();
const motionLifecycle = useMotionLifecycle();
motionLifecycle.start();

const timelineDocument = normalizeTimelineDocument(timelineData);
const months = computed(() => groupTimelineByMonth(timelineDocument));
const events = computed(() => months.value.flatMap(month => month.events));
const latestEvent = computed(() => events.value[0] ?? null);
const years = computed(() => Array.from(new Set(months.value.map(month => month.year))));
const pageCopy = computed(() => appStore.resolvedPageCopy.chronicle);

const stage = ref<TimelineStage>('cover');
const activeMonthKey = ref(months.value[0]?.key ?? '');
const selectedId = ref<string | null>(null);
const statusMessage = ref('');
const viewportWidth = ref(typeof window === 'undefined' ? 1440 : window.innerWidth);
const reducedMotion = computed(() => motionLifecycle.reducedMotion.value);
const cardLifting = ref(false);
const restoredFocusId = ref<string | undefined>();
const sourceRestoration = ref<TimelineRestorationState | null>(null);
let transitionTimer: ReturnType<typeof setTimeout> | undefined;
let disposed = false;

const visibleMonths = computed(() => getMonthWindow(months.value, activeMonthKey.value, viewportWidth.value));
const activeMonth = computed(() => months.value.find(month => month.key === activeMonthKey.value) ?? months.value[0] ?? null);
const selectedEvent = computed(() => selectedId.value ? events.value.find(event => event.id === selectedId.value) ?? null : null);
const selectedEventMonth = computed(() => selectedEvent.value ? months.value.find(month => month.events.some(event => event.id === selectedEvent.value?.id)) ?? activeMonth.value : activeMonth.value);
const selectedEventIndex = computed(() => selectedEvent.value ? events.value.findIndex(event => event.id === selectedEvent.value?.id) : -1);
const previousEvent = computed(() => selectedEventIndex.value >= 0 ? events.value[selectedEventIndex.value + 1] ?? null : null);
const nextEvent = computed(() => selectedEventIndex.value > 0 ? events.value[selectedEventIndex.value - 1] ?? null : null);

function queryEventValue() { return readTimelineEventQuery(route.query.event); }

function clearEventQuery() {
  const query = { ...route.query };
  delete query.event;
  void router.replace({ name: 'Timeline', query });
}

function writeRestoration(state: TimelineRestorationState) {
  if (typeof window === 'undefined' || !state.monthKey) return;
  try {
    window.sessionStorage.setItem(TIMELINE_STATE_STORAGE_KEY, serializeTimelineRestoration(state));
  } catch {
    // Private browsing and disabled storage should not prevent the chronicle from opening.
  }
}

function persistRestoration(focusId?: string) {
  if (typeof window === 'undefined' || !activeMonthKey.value) return;
  writeRestoration({
    monthKey: activeMonthKey.value,
    focusId: focusId ?? (document.activeElement instanceof HTMLElement ? document.activeElement.id : undefined),
    scrollY: window.scrollY,
  });
}

function restoreState() {
  if (typeof window === 'undefined') return;
  try {
    const stored = parseTimelineRestoration(window.sessionStorage.getItem(TIMELINE_STATE_STORAGE_KEY));
    if (!stored || queryEventValue()) return;
    if (months.value.some(month => month.key === stored.monthKey)) {
      activeMonthKey.value = stored.monthKey;
      stage.value = 'score';
      restoredFocusId.value = stored.focusId;
    }
  } catch {
    // Ignore storage access errors.
  }
}

function clearTransitionTimer() {
  if (transitionTimer !== undefined) {
    clearTimeout(transitionTimer);
    transitionTimer = undefined;
  }
}

function settlePausedStage() {
  clearTransitionTimer();
  cardLifting.value = false;
  if (stage.value === 'opening') stage.value = 'score';
  if (stage.value === 'closing') stage.value = 'cover';
}

function openScore() {
  statusMessage.value = '';
  if (reducedMotion.value) {
    stage.value = 'score';
    persistRestoration();
    return;
  }
  stage.value = 'opening';
  clearTransitionTimer();
  transitionTimer = setTimeout(() => {
    stage.value = 'score';
    persistRestoration();
    transitionTimer = undefined;
  }, 620);
}

function closeScore() {
  clearTransitionTimer();
  cardLifting.value = false;
  selectedId.value = null;
  statusMessage.value = '';
  persistRestoration();
  if (queryEventValue()) clearEventQuery();
  if (reducedMotion.value || stage.value === 'cover') {
    stage.value = 'cover';
    return;
  }
  stage.value = 'closing';
  transitionTimer = setTimeout(() => {
    stage.value = 'cover';
    transitionTimer = undefined;
  }, 620);
}

function selectMonth(key: string) {
  if (!months.value.some(month => month.key === key)) return;
  activeMonthKey.value = key;
  statusMessage.value = '';
  persistRestoration();
}

function shiftMonth(direction: -1 | 1) { selectMonth(shiftTimelineMonth(months.value, activeMonthKey.value, direction)); }

function selectEvent(event: TimelineEvent) {
  sourceRestoration.value = {
    monthKey: activeMonthKey.value,
    focusId: `timeline-card-${event.id}`,
    scrollY: typeof window === 'undefined' ? 0 : window.scrollY,
  };
  writeRestoration(sourceRestoration.value);
  activeMonthKey.value = months.value.find(month => month.events.some(candidate => candidate.id === event.id))?.key ?? activeMonthKey.value;
  selectedId.value = event.id;
  cardLifting.value = true;
  clearTransitionTimer();
  transitionTimer = setTimeout(() => {
    cardLifting.value = false;
    void router.push({ name: 'Timeline', query: { event: event.id } });
    transitionTimer = undefined;
  }, reducedMotion.value ? 0 : 180);
}

function showEvent(event: TimelineEvent) {
  activeMonthKey.value = months.value.find(month => month.events.some(candidate => candidate.id === event.id))?.key ?? activeMonthKey.value;
  selectedId.value = event.id;
  void router.push({ name: 'Timeline', query: { event: event.id } });
}

function selectDetailMonth(key: string) {
  if (!months.value.some(month => month.key === key)) return;
  activeMonthKey.value = key;
  selectedId.value = null;
  cardLifting.value = false;
  stage.value = 'score';
  statusMessage.value = '';
  persistRestoration();
  if (queryEventValue()) clearEventQuery();
}

function getSourceRestoration() {
  if (sourceRestoration.value) return sourceRestoration.value;
  if (typeof window === 'undefined') return null;
  try {
    return parseTimelineRestoration(window.sessionStorage.getItem(TIMELINE_STATE_STORAGE_KEY));
  } catch {
    return null;
  }
}

function returnToMonth() {
  clearTransitionTimer();
  const source = getSourceRestoration();
  if (source && months.value.some(month => month.key === source.monthKey)) {
    activeMonthKey.value = source.monthKey;
  }
  selectedId.value = null;
  cardLifting.value = false;
  stage.value = 'score';
  statusMessage.value = '';
  if (source) writeRestoration(source);
  if (queryEventValue()) clearEventQuery();
  void nextTick(() => {
    if (disposed) return;
    if (typeof window !== 'undefined' && source) window.scrollTo({ top: source.scrollY, behavior: 'auto' });
    if (source?.focusId) document.getElementById(source.focusId)?.focus();
  });
}

function syncQuery() {
  const resolved = resolveTimelineEntryState(months.value, route.query.event, activeMonthKey.value);
  if (resolved.invalidEventId) {
    selectedId.value = null;
    statusMessage.value = '该记录不存在或已移动';
    if (stage.value === 'detail') stage.value = 'score';
    clearEventQuery();
    return;
  }
  if (resolved.event) {
    clearTransitionTimer();
    activeMonthKey.value = resolved.monthKey;
    selectedId.value = resolved.event.id;
    stage.value = 'detail';
    statusMessage.value = '';
    void nextTick(() => {
      if (!disposed) document.getElementById('timeline-detail-title')?.focus();
    });
    return;
  }
  selectedId.value = null;
  if (stage.value === 'detail') returnToMonth();
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && stage.value === 'cover' && !(event.target instanceof HTMLInputElement)) {
    openScore();
    return;
  }
  if (event.key !== 'Escape') return;
  if (stage.value === 'detail') returnToMonth();
  else if (stage.value === 'opening' || stage.value === 'score') closeScore();
}

function handleViewport() { viewportWidth.value = window.innerWidth; }

watch(() => route.query.event, syncQuery, { immediate: true });
watch(
  [motionLifecycle.documentVisible, reducedMotion],
  ([visible, reduced]) => {
    if (!visible || reduced) settlePausedStage();
  },
);

onMounted(() => {
  setPageMeta({ title: '网站编年史', description: '翎巡的个人网站编年史与版本记录', type: 'website' });
  restoreState();
  window.addEventListener('resize', handleViewport, { passive: true });
  window.addEventListener('keydown', handleKeydown);
  try {
    const stored = parseTimelineRestoration(window.sessionStorage.getItem(TIMELINE_STATE_STORAGE_KEY));
    if (stored?.scrollY && !queryEventValue()) void nextTick(() => window.scrollTo({ top: stored.scrollY, behavior: 'auto' }));
    if (restoredFocusId.value) void nextTick(() => document.getElementById(restoredFocusId.value ?? '')?.focus());
  } catch {
    // Ignore storage access errors.
  }
});

onUnmounted(() => {
  disposed = true;
  const source = stage.value === 'detail' ? getSourceRestoration() : null;
  if (source) writeRestoration(source);
  else persistRestoration();
  clearTransitionTimer();
  window.removeEventListener('resize', handleViewport);
  window.removeEventListener('keydown', handleKeydown);
  motionLifecycle.stop();
});
</script>

<template>
  <main class="timeline-view" :class="{ 'timeline-view--card-lifting': cardLifting, 'timeline-view--empty': !months.length }" :data-stage="stage">
    <div class="timeline-view__wash" aria-hidden="true"></div>
    <div class="timeline-view__container">
      <span class="timeline-view__kinetic-string" aria-hidden="true"></span>
      <ArchiveCover
        v-show="stage === 'cover' || stage === 'opening' || stage === 'closing'"
        :copy="pageCopy"
        :years="years"
        :event-count="events.length"
        :latest-event="latestEvent"
        @open="openScore"
      />

      <ScoreTimeline
        v-if="stage === 'opening' || stage === 'score' || stage === 'closing'"
        :months="months"
        :visible-months="visibleMonths"
        :active-month-key="activeMonthKey"
        :reduced-motion="reducedMotion"
        :copy-title="pageCopy.scoreTitle"
        :copy-highlight="pageCopy.scoreHighlightText"
        :stage="stage"
        :lifting-event-id="cardLifting ? selectedId : null"
        :staff-compressing="cardLifting"
        @select-month="selectMonth"
        @select-event="selectEvent"
        @shift-month="shiftMonth"
        @back="closeScore"
      />

      <TimelineEventDetail
        v-if="stage === 'detail' && selectedEvent && selectedEventMonth"
        :event="selectedEvent"
        :month="selectedEventMonth"
        :months="months"
        :active-month-key="activeMonthKey"
        :previous="previousEvent"
        :next="nextEvent"
        @back="returnToMonth"
        @select="showEvent"
        @select-month="selectDetailMonth"
      />

      <p v-if="statusMessage" class="timeline-view__status" role="status" aria-live="polite">{{ statusMessage }}</p>
    </div>
  </main>
</template>

<style scoped>
.timeline-view { position: relative; min-height: 100vh; overflow: clip; padding: clamp(86px, 10vw, 124px) 24px 80px; color: var(--text-main); background: transparent; }
.timeline-view__wash { position: fixed; z-index: -1; inset: 0; pointer-events: none; opacity: .7; background: radial-gradient(circle at 14% 12%, color-mix(in srgb, var(--accent) 12%, transparent), transparent 28rem), radial-gradient(circle at 86% 40%, color-mix(in srgb, #aa86a9 10%, transparent), transparent 32rem); }
.timeline-view__container { position: relative; z-index: 1; width: 100%; }
.timeline-view__kinetic-string { position: absolute; z-index: 3; top: clamp(236px, 33vh, 340px); left: 8%; right: 8%; display: block; height: 2px; pointer-events: none; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--accent) 64%, var(--surface-card-border)) 12%, color-mix(in srgb, var(--accent) 36%, var(--surface-card-border)) 88%, transparent); box-shadow: 0 0 16px color-mix(in srgb, var(--accent) 24%, transparent); opacity: 0; transform-origin: left center; transition: top .62s var(--ease-out-expo), opacity .25s var(--ease-standard), transform .62s var(--ease-out-expo); }
.timeline-view[data-stage='cover'] .timeline-view__kinetic-string { opacity: .12; transform: scaleX(.34); }
.timeline-view[data-stage='opening'] .timeline-view__kinetic-string { top: clamp(286px, 43vh, 460px); opacity: .9; transform: scaleX(1); }
.timeline-view[data-stage='score'] .timeline-view__kinetic-string { top: clamp(286px, 43vh, 460px); opacity: .78; transform: scaleX(1); }
.timeline-view[data-stage='closing'] .timeline-view__kinetic-string { top: clamp(286px, 43vh, 460px); opacity: .9; transform: scaleX(1); }
.timeline-view[data-stage='detail'] .timeline-view__kinetic-string { top: 250px; opacity: .25; transform: scaleX(.5); }
.timeline-view--empty .timeline-view__kinetic-string { display: none; }
.timeline-view--card-lifting .timeline-event-card { pointer-events: none; }
.timeline-view[data-stage='opening'] .archive-cover { animation: archive-retract .62s var(--ease-out-expo) both; }
.timeline-view[data-stage='opening'] .score-timeline { animation: score-enter .62s var(--ease-out-expo) both; }
.timeline-view[data-stage='closing'] .archive-cover { animation: archive-return .62s var(--ease-out-expo) both; }
.timeline-view[data-stage='closing'] .score-timeline { animation: score-retract .62s var(--ease-out-expo) both; }
.timeline-view[data-stage='detail'] .timeline-event-detail { animation: detail-enter .42s var(--ease-out-expo) both; }
.timeline-view__status { width: min(680px, 100%); margin: 22px auto; padding: 12px 16px; border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--surface-card-border)); border-radius: 12px; color: var(--text-muted); background: var(--surface-card-bg); text-align: center; font-size: .8rem; }
@keyframes archive-retract { 0% { opacity: 1; transform: none; } 45% { opacity: .45; transform: translateY(-5px) scale(.994); } 100% { opacity: 0; transform: translateY(-18px) scale(.985); } }
@keyframes score-enter { 0% { opacity: 0; transform: translateY(24px); } 45% { opacity: .8; transform: translateY(5px); } 100% { opacity: 1; transform: none; } }
@keyframes archive-return { 0% { opacity: 0; transform: translateY(-18px) scale(.985); } 55% { opacity: .55; transform: translateY(-4px) scale(.995); } 100% { opacity: 1; transform: none; } }
@keyframes score-retract { 0% { opacity: 1; transform: none; } 45% { opacity: .8; transform: translateY(5px); } 100% { opacity: 0; transform: translateY(24px); } }
@keyframes detail-enter { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
@media (max-width: 768px) { .timeline-view { padding: 72px 14px 60px; } }
@media (prefers-reduced-motion: reduce) { .timeline-view__kinetic-string { transition: none; transform: none; } .timeline-view[data-stage='opening'] .archive-cover, .timeline-view[data-stage='opening'] .score-timeline, .timeline-view[data-stage='closing'] .archive-cover, .timeline-view[data-stage='closing'] .score-timeline, .timeline-view[data-stage='detail'] .timeline-event-detail { animation: none; } }
</style>
