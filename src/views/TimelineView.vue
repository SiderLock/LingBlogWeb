<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import ClassicTimelineBoard, { type ReleaseGroup } from '../components/chronicle/ClassicTimelineBoard.vue';
import ReleaseDetail from '../components/chronicle/ReleaseDetail.vue';
import { useAppStore } from '../stores/app';
import { setPageMeta } from '../services/seo';
import { ensureFreshTimelineDocument, useTimelineDocument, useTimelineStatus } from '../composables/useTimelineDocument';
import LoadNotice from '../components/common/LoadNotice.vue';
import { primeRouteScroll } from '../router';
import type { TimelineEvent } from '../types/models';
import { useMotionLifecycle } from '../composables/useMotionLifecycle';
import { useTopbarStore } from '../stores/topbar';
import { commitTypeColor, commitTypeLabel } from '../utils/chronicle';

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();
const motionLifecycle = useMotionLifecycle();
motionLifecycle.start();

// 编年史文档由运行时接口提供；失败与空档分开呈现。
const timelineDocument = useTimelineDocument();
const { loading: timelineLoading, error: timelineError } = useTimelineStatus();
const timelineReady = computed(() => !timelineLoading.value && !timelineError.value);
const pageCopy = computed(() => appStore.resolvedPageCopy.chronicle);

// === 版本分组：一卡 = 一个 release，组内提交按时间升序 ===
interface ReleaseGroupWithEvents extends ReleaseGroup {
  events: TimelineEvent[];
}

function semverKey(version: string | null): number {
  if (!version) return -1;
  const [major = 0, minor = 0, patch = 0] = version.replace(/^v/, '').split('.').map(Number);
  return major * 1000000 + minor * 1000 + patch;
}

const releaseGroups = computed<ReleaseGroupWithEvents[]>(() => {
  const releases = Array.isArray(timelineDocument.value.releases) ? timelineDocument.value.releases : [];
  const releaseMeta = new Map(releases.map(release => [release.id, release]));
  const buckets = new Map<string, TimelineEvent[]>();
  const loose: TimelineEvent[] = [];

  (timelineDocument.value.entries ?? []).forEach(entry => {
    const event = normalizeEntry(entry);
    if (!event) return;
    const rid = event.releaseId;
    if (!rid) {
      loose.push(event);
      return;
    }
    const bucket = buckets.get(rid) ?? [];
    bucket.push(event);
    buckets.set(rid, bucket);
  });

  const groups: ReleaseGroupWithEvents[] = [];
  // 一卡 = 一个 release。版本卡来自两路并集：
  // a) entries 按 releaseId 归桶（有提交记录的版本）；
  // b) meta.releases 里手工写入/刚发布但还没有挂入任何 commit 的版本——
  //    过去这类「纯 meta 版本」被静默丢弃，用户写进 timeline.json 的新版本
  //    在前端凭空消失，这里必须补齐为 0 commits 的空组。
  const releaseIds = new Set<string>([...releaseMeta.keys(), ...buckets.keys()]);
  releaseIds.forEach(releaseId => {
    const meta = releaseMeta.get(releaseId);
    const ordered = [...(buckets.get(releaseId) ?? [])].sort((a, b) => a.date.localeCompare(b.date));
    const latest = ordered[ordered.length - 1];
    const typeCounts = new Map<TimelineEvent['type'], number>();
    ordered.forEach(event => typeCounts.set(event.type, (typeCounts.get(event.type) ?? 0) + 1));
    groups.push({
      id: releaseId,
      version: releaseId,
      kind: meta?.kind ?? 'patch',
      title: meta?.title || ordered[0]?.title || releaseId,
      summary: meta?.summary || '',
      date: meta?.date || latest?.date || '',
      commitCount: ordered.length,
      typeCounts: [...typeCounts.entries()]
        .sort(([, left], [, right]) => right - left)
        .map(([type, count]) => ({ type, label: commitTypeLabel(type), color: commitTypeColor(type), count })),
      events: ordered,
    });
  });

  if (loose.length > 0) {
    const ordered = [...loose].sort((a, b) => a.date.localeCompare(b.date));
    const looseTypeCounts = new Map<TimelineEvent['type'], number>();
    ordered.forEach(event => looseTypeCounts.set(event.type, (looseTypeCounts.get(event.type) ?? 0) + 1));
    groups.push({
      id: 'unreleased',
      version: null,
      kind: 'unreleased',
      title: '未发布改动',
      summary: '尚未归入版本的记录。',
      date: ordered[ordered.length - 1]?.date ?? '',
      commitCount: ordered.length,
      typeCounts: [...looseTypeCounts.entries()]
        .sort(([, left], [, right]) => right - left)
        .map(([type, count]) => ({ type, label: commitTypeLabel(type), color: commitTypeColor(type), count })),
      events: ordered,
    });
  }

  // 未发布改动语义上是最新工作，置顶；其余按版本号倒序。
  return groups.sort((left, right) => {
    if (left.version === null && right.version === null) return 0;
    if (left.version === null) return -1;
    if (right.version === null) return 1;
    return semverKey(right.version) - semverKey(left.version);
  });
});

function normalizeEntry(entry: unknown): TimelineEvent | null {
  if (typeof entry !== 'object' || entry === null) return null;
  const record = entry as Record<string, unknown>;
  const git = record.git as Record<string, unknown> | undefined;
  const content = record.content as Record<string, unknown> | undefined;
  const presentation = record.presentation as Record<string, unknown> | undefined;
  if (!git || !content || !presentation) return null;
  const date = typeof git.date === 'string' ? git.date : '';
  if (!date) return null;
  const type = typeof git.type === 'string' ? git.type as TimelineEvent['type'] : 'update';
  // 归档长文与亮点：只有非空才带上，避免给每条记录塞空字符串/空数组
  const detail = typeof content.detail === 'string' ? content.detail.trim() : '';
  const highlights = Array.isArray(content.highlights)
    ? content.highlights.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
    : [];
  return {
    id: String(record.id ?? sha6(date + String(record.id ?? ''))),
    date,
    title: typeof content.title === 'string' && content.title ? content.title : String(git.subject ?? ''),
    description: typeof content.summary === 'string' && content.summary ? content.summary : String(git.subject ?? ''),
    type,
    icon: typeof presentation.icon === 'string' ? presentation.icon : 'history',
    releaseId: typeof presentation.releaseId === 'string' ? presentation.releaseId : null,
    gitSha: typeof git.sha === 'string' ? git.sha : null,
    ...(detail ? { detail } : {}),
    ...(highlights.length ? { highlights } : {}),
  };
}

function sha6(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = Math.imul(31, hash) + seed.charCodeAt(i) | 0;
  return Math.abs(hash).toString(16).slice(0, 6);
}

const stage = ref<'score' | 'detail'>('score');
const selectedReleaseId = ref<string | null>(null);
const statusMessage = ref('');
const reducedMotion = computed(() => motionLifecycle.reducedMotion.value);
const cardLifting = ref(false);
let transitionTimer: ReturnType<typeof setTimeout> | undefined;
let disposed = false;

function clearTransitionTimer() {
  if (transitionTimer !== undefined) {
    clearTimeout(transitionTimer);
    transitionTimer = undefined;
  }
}

const selectedGroup = computed(() => selectedReleaseId.value
  ? releaseGroups.value.find(group => group.id === selectedReleaseId.value) ?? null
  : null);
const selectedIndex = computed(() => selectedReleaseId.value
  ? releaseGroups.value.findIndex(group => group.id === selectedReleaseId.value)
  : -1);
const previousGroup = computed(() => selectedIndex.value >= 0 ? releaseGroups.value[selectedIndex.value + 1] ?? null : null);
const nextGroup = computed(() => selectedIndex.value > 0 ? releaseGroups.value[selectedIndex.value - 1] ?? null : null);
const topbarStore = useTopbarStore();
watch([stage, selectedGroup, timelineReady, () => route.query.release], () => {
  const group = stage.value === 'detail' ? selectedGroup.value : null;
  const pending = Boolean(route.query.release) && !timelineReady.value;
  topbarStore.setDetail({
    path: '/timeline',
    identity: group ? 'release:' + group.id : 'timeline',
    label: group ? group.version ?? '未发布改动' : pending ? '版本加载中' : '版本记录',
    marker: group || pending ? '详情' : '总览',
    ready: timelineReady.value,
  });
}, { immediate: true });

function queryReleaseValue() {
  const candidate = Array.isArray(route.query.release) ? route.query.release[0] : route.query.release;
  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : null;
}

function clearReleaseQuery() {
  const query = { ...route.query };
  delete query.release;
  return router.replace({ name: 'Timeline', query });
}

function persistScroll() {
  try {
    window.sessionStorage.setItem('chronicle:release-scroll', String(window.scrollY));
  } catch { /* 忽略 */ }
}

/**
 * 待恢复的滚动位置。
 *
 * 版本卡是渐进渲染的（首屏 12 张，完整数据还会由 /api/timeline 热替换），
 * 恢复时刻文档高度往往还没长到目标位置——此时 scrollTo 会被浏览器静默夹到
 * 当时的 max scroll，表现为"返回列表只滚回一半甚至归零"。
 *
 * 因此把目标位置挂起，按一组时间点重试，直到文档真的够高；
 * 最后一次无论够不够高都落到当下可达的位置。用户一旦有滚动意图就立即放弃，
 * 绝不用一个过期位置去覆盖用户的手动滚动。
 */
const SCROLL_RESTORE_RETRY_MS = [0, 120, 320, 700, 1200, 2000, 3000];
let pendingScrollRestore: number | null = null;
let restoreTimers: ReturnType<typeof setTimeout>[] = [];

function clearRestoreTimers() {
  restoreTimers.forEach(timer => clearTimeout(timer));
  restoreTimers = [];
}

function applyScrollRestore(force: boolean) {
  const target = pendingScrollRestore;
  if (target === null || disposed) return;
  const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  if (!force && max < target) return;
  pendingScrollRestore = null;
  clearRestoreTimers();
  window.scrollTo({ top: Math.min(target, max), behavior: 'auto' });
}

function scheduleScrollRestore(top: number) {
  clearRestoreTimers();
  pendingScrollRestore = Math.max(0, Math.round(top) || 0);
  SCROLL_RESTORE_RETRY_MS.forEach((delay, index) => {
    const isLastAttempt = index === SCROLL_RESTORE_RETRY_MS.length - 1;
    restoreTimers.push(setTimeout(() => applyScrollRestore(isLastAttempt), delay));
  });
  void nextTick(() => applyScrollRestore(false));
}

/** 用户一动滚轮/手指/方向键，就把待恢复位置作废。 */
function abandonScrollRestore() {
  if (pendingScrollRestore === null) return;
  pendingScrollRestore = null;
  clearRestoreTimers();
}

function handleRestoreKeydown(event: KeyboardEvent) {
  if (!['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) return;
  abandonScrollRestore();
}

function restoreScroll() {
  // 直接带 ?release= 打开详情页时不该恢复列表的旧滚动位置，
  // 否则用户一进来就停在一个与详情无关的中段
  if (queryReleaseValue()) return;
  try {
    const stored = window.sessionStorage.getItem('chronicle:release-scroll');
    if (stored) scheduleScrollRestore(Number(stored) || 0);
  } catch { /* 忽略 */ }
}

function closeBoard() {
  clearTransitionTimer();
  cardLifting.value = false;
  selectedReleaseId.value = null;
  statusMessage.value = '';
  persistScroll();
  if (queryReleaseValue()) void clearReleaseQuery();
  void router.push('/');
}

function selectRelease(group: ReleaseGroup) {
  sourceState.value = { releaseId: group.id, scrollY: window.scrollY };
  persistScroll();
  selectedReleaseId.value = group.id;
  cardLifting.value = true;
  clearTransitionTimer();
  transitionTimer = setTimeout(() => {
    cardLifting.value = false;
    void router.push({ name: 'Timeline', query: { release: group.id } });
    transitionTimer = undefined;
    // 与 scene-enter-neutral / detail-enter 同步时，lifting 只需一点点「抬起」
    // 提示，拖长会和后续入场叠成慢动作。
  }, reducedMotion.value ? 0 : 110);
}

function navigateToRelease(group: ReleaseGroup) {
  // 换版本只换 releaseId：列表滚动记忆来自进入详情前的位置，
  // 覆写成 0 会让「详情里翻几个版本再返回」弹回列表顶部。
  sourceState.value = {
    releaseId: group.id,
    scrollY: sourceState.value?.scrollY ?? 0,
  };
  selectedReleaseId.value = group.id;
  void router.push({ name: 'Timeline', query: { release: group.id } });
  // 换版本时直接落顶：再叠一层 smooth 滚动会和 detail-enter 的入场动画打架
  void nextTick(() => {
    if (!disposed) window.scrollTo({ top: 0, behavior: 'auto' });
  });
}

async function backToBoard() {
  clearTransitionTimer();
  const source = sourceState.value;
  selectedReleaseId.value = null;
  stage.value = 'score';
  statusMessage.value = '';
  // 先把落点写进路由的滚动记忆，再摘掉 ?release=：
  // 同 path 的 query 变化没有 savedPosition，只有显式登记才能让 scrollBehavior
  // 落在列表原位，否则会被它统一写回 { top: 0 }
  primeRouteScroll('/timeline', source?.scrollY ?? 0);
  if (queryReleaseValue()) await clearReleaseQuery();
  if (disposed) return;
  // 路由的应用时机早于列表渲染完成（版本卡是渐进渲染的），因此再挂一次重试
  scheduleScrollRestore(source?.scrollY ?? 0);
}

const sourceState = ref<{ releaseId: string; scrollY: number } | null>(null);

function syncQuery() {
  if (!timelineReady.value) return;
  const rid = queryReleaseValue();
  if (!rid) {
    if (stage.value === 'detail') backToBoard();
    return;
  }
  const group = releaseGroups.value.find(candidate => candidate.id === rid);
  if (!group) {
    selectedReleaseId.value = null;
    statusMessage.value = '该版本不存在或已移动';
    stage.value = 'score';
    clearReleaseQuery();
    return;
  }
  selectedReleaseId.value = rid;
  stage.value = 'detail';
  statusMessage.value = '';
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return;
  if (stage.value === 'detail') void backToBoard();
  else if (stage.value === 'score') closeBoard();
}

watch([() => route.query.release, timelineReady], syncQuery, { immediate: true });

// 版本列表（含热替换后的完整数据）每次变化都重试一次待恢复的滚动位置
watch(releaseGroups, () => {
  void nextTick(() => applyScrollRestore(false));
});

onMounted(() => {
  setPageMeta({ title: '网站编年史', description: '翎巡的个人网站编年史与版本记录', type: 'website' });
  restoreScroll();
  window.addEventListener('keydown', handleKeydown);
  // 用户自己开始滚动时，待恢复的位置立即作废
  window.addEventListener('wheel', abandonScrollRestore, { passive: true });
  window.addEventListener('touchstart', abandonScrollRestore, { passive: true });
  window.addEventListener('pointerdown', abandonScrollRestore, { passive: true });
  window.addEventListener('keydown', handleRestoreKeydown);
});

onUnmounted(() => {
  topbarStore.clearDetail('/timeline');
  disposed = true;
  pendingScrollRestore = null;
  clearRestoreTimers();
  clearTransitionTimer();
  window.removeEventListener('keydown', handleKeydown);
  window.removeEventListener('wheel', abandonScrollRestore);
  window.removeEventListener('touchstart', abandonScrollRestore);
  window.removeEventListener('pointerdown', abandonScrollRestore);
  window.removeEventListener('keydown', handleRestoreKeydown);
  motionLifecycle.stop();
});
</script>

<template>
  <main class="timeline-view" :class="{ 'timeline-view--card-lifting': cardLifting, 'timeline-view--empty': !releaseGroups.length }" :data-stage="stage">
    <div class="timeline-view__wash" aria-hidden="true"></div>
    <div class="timeline-view__container">
      <span class="timeline-view__kinetic-string" aria-hidden="true"></span>

      <LoadNotice v-if="timelineLoading || timelineError" :message="timelineError ?? '正在加载编年史…'" :retry="!!timelineError" :loading="timelineLoading" @retry="ensureFreshTimelineDocument" />
      <ClassicTimelineBoard
        v-else-if="stage === 'score'"
        :groups="releaseGroups"
        :title="pageCopy.scoreTitle"
        :lifting-group-id="cardLifting ? selectedReleaseId : null"
        :current-release-id="timelineDocument.meta?.currentReleaseId ?? null"
        @select="selectRelease"
        @back="closeBoard"
      />

      <ReleaseDetail
        v-if="stage === 'detail' && selectedGroup"
        :group="selectedGroup"
        :previous="previousGroup"
        :next="nextGroup"
        :position="selectedIndex >= 0 ? selectedIndex + 1 : undefined"
        :total="releaseGroups.length"
        @back="backToBoard"
        @navigate="navigateToRelease"
      />

      <p v-if="statusMessage" class="timeline-view__status" role="status" aria-live="polite">{{ statusMessage }}</p>
    </div>
  </main>
</template>

<style scoped>
.timeline-view { position: relative; min-height: 100vh; overflow: clip; padding: clamp(86px, 10vw, 124px) 24px 80px; color: var(--text-main); background: transparent; }
.timeline-view__wash {
  position: fixed;
  z-index: -1;
  inset: 0;
  pointer-events: none;
  opacity: .85;
  background:
    radial-gradient(circle at 14% 12%, color-mix(in srgb, var(--accent) 12%, transparent), transparent 28rem),
    radial-gradient(circle at 86% 40%, color-mix(in srgb, #aa86a9 10%, transparent), transparent 32rem),
    radial-gradient(circle at 46% 108%, color-mix(in srgb, var(--color-primary) 9%, transparent), transparent 42rem),
    linear-gradient(180deg, transparent 78%, color-mix(in srgb, var(--text-main) 5%, transparent));
}
.timeline-view__container { position: relative; z-index: 1; width: 100%; }
.timeline-view__kinetic-string { position: absolute; z-index: 3; top: clamp(236px, 33vh, 340px); left: 8%; right: 8%; display: block; height: 2px; pointer-events: none; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--accent) 64%, var(--surface-card-border)) 12%, color-mix(in srgb, var(--accent) 36%, var(--surface-card-border)) 88%, transparent); box-shadow: 0 0 16px color-mix(in srgb, var(--accent) 24%, transparent); opacity: 0; transform-origin: left center; transition: top .62s var(--ease-out-expo), opacity .25s var(--ease-standard), transform .62s var(--ease-out-expo); }
.timeline-view[data-stage='score'] .timeline-view__kinetic-string { top: clamp(286px, 43vh, 460px); opacity: .78; transform: scaleX(1); }
.timeline-view[data-stage='detail'] .timeline-view__kinetic-string { top: 250px; opacity: .25; transform: scaleX(.5); }
.timeline-view--empty .timeline-view__kinetic-string { display: none; }
.timeline-view--card-lifting .classic-timeline__card { pointer-events: none; }
.timeline-view[data-stage='detail'] .release-detail { animation: detail-enter .42s var(--ease-out-expo) both; }
.timeline-view__status { width: min(680px, 100%); margin: 22px auto; padding: 12px 16px; border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--surface-card-border)); border-radius: 12px; color: var(--text-muted); background: var(--surface-card-bg); text-align: center; font-size: .8rem; }
@keyframes detail-enter { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
@media (max-width: 768px) { .timeline-view { padding: calc(74px + env(safe-area-inset-top, 0px)) 14px calc(56px + env(safe-area-inset-bottom, 0px)); } .timeline-view__kinetic-string { display: none; } .timeline-view__status { margin: 16px auto; font-size: .76rem; } }
@media (prefers-reduced-motion: reduce) { .timeline-view__kinetic-string { transition: none; transform: none; } .timeline-view[data-stage='detail'] .release-detail { animation: none; } }
</style>
