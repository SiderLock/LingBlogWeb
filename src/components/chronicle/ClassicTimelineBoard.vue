<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../common/AppIcon.vue';
import PoemLead from '../common/PoemLead.vue';
import GithubHeatmap from '../home/GithubHeatmap.vue';
import { chronicleYearPrelude } from '../../utils/chroniclePoetry';
import type { TimelineEvent } from '../../types/models';
import {
  CHRONICLE_INITIAL_WINDOW,
  CHRONICLE_WINDOW_STEP,
  chronicleKindLabel,
  commitTypeColor,
  commitTypeLabel,
  EMPTY_CHRONICLE_FILTER,
  filterReleases,
  groupReleasesByYear,
  growReleaseWindow,
  releaseTypeFacets,
  type ChronicleFilter,
} from '../../utils/chronicle';

export interface ReleaseGroup {
  id: string;
  version: string | null;
  kind: string;
  title: string;
  summary: string;
  date: string;
  commitCount: number;
  typeCounts: { type: TimelineEvent['type']; label: string; color: string; count: number }[];
  events: TimelineEvent[];
}

const props = defineProps<{
  groups: ReleaseGroup[];
  title: string;
  liftingGroupId?: string | null;
  /** meta.currentReleaseId：官方 HEAD 语义，比「数组第一位」稳 */
  currentReleaseId?: string | null;
}>();

const emit = defineEmits<{
  select: [group: ReleaseGroup];
  back: [];
}>();

function versionLabel(group: ReleaseGroup): string {
  return group.version ?? '未发布';
}

function isHead(group: ReleaseGroup): boolean {
  if (props.currentReleaseId) return group.id === props.currentReleaseId;
  return group.id === props.groups[0]?.id;
}

/** 年份组的发布节奏：major 实心 / minor 中块 / patch 短点，一眼读出「这一年几个大版本」 */
function kindRhythm(releases: ReleaseGroup[]): { key: string; kind: string; weight: number }[] {
  return releases.slice(0, 12).map((release, index) => ({
    key: `${release.id}-${index}`,
    kind: release.kind,
    weight: release.kind === 'major' ? 1 : release.kind === 'minor' ? 0.62 : 0.34,
  }));
}

function formatDate(date: string): string {
  return date.slice(5).replace('-', '.');
}

const allEvents = computed(() => props.groups.flatMap(group => group.events));

/* === 筛选 + 渐进展示 ===
   140+ 个版本卡一次性进 DOM：首屏解析、布局与滚动显现级联全部变重，
   用户也几乎不可能一路滚到底。这里做两件事：
   1) 先渲染最近的一小段，其余按需"载入更早版本"；
   2) 提供关键字 + 提交类型筛选，让"找某个版本/某类改动"不必靠滚动。
   筛选条件变化时窗口回到初始值，避免"筛完只剩 3 条却还显示载入更多"。 */
const filter = ref<ChronicleFilter>({ ...EMPTY_CHRONICLE_FILTER, types: [] });
const visibleCount = ref(CHRONICLE_INITIAL_WINDOW);
const route = useRoute();
const router = useRouter();
let querySyncSuspended = false;

function readFilterFromQuery(): ChronicleFilter {
  const q = typeof route.query.q === 'string' ? route.query.q : '';
  const rawType = Array.isArray(route.query.type) ? route.query.type[0] : route.query.type;
  const types = typeof rawType === 'string' && rawType
    ? rawType.split(',').filter(Boolean) as TimelineEvent['type'][]
    : [];
  return { query: q, types, kinds: [] };
}

// 首次进入 / 浏览器前进后退：从 URL 恢复筛选（与博客列表同一契约）
filter.value = readFilterFromQuery();

watch(
  () => route.query,
  (query, prev) => {
    if (route.name !== 'Timeline') return;
    if (query.q === prev?.q && query.type === prev?.type) return;
    const next = readFilterFromQuery();
    if (
      next.query === filter.value.query
      && next.types.join(',') === filter.value.types.join(',')
    ) return;
    querySyncSuspended = true;
    filter.value = next;
    void nextTick(() => { querySyncSuspended = false; });
  },
);

/**
 * 筛选写回 URL：从版本详情返回、分享链接都能复现「筛到哪儿」。
 * replace 而非 push——筛选不是页面跳转。
 */
watch(filter, () => {
  if (querySyncSuspended) return;
  visibleCount.value = CHRONICLE_INITIAL_WINDOW;
  const query: Record<string, string> = { ...route.query } as Record<string, string>;
  if (filter.value.query.trim()) query.q = filter.value.query.trim();
  else delete query.q;
  if (filter.value.types.length) query.type = filter.value.types.join(',');
  else delete query.type;
  const currentQ = typeof route.query.q === 'string' ? route.query.q : '';
  const currentType = typeof route.query.type === 'string' ? route.query.type : '';
  if ((query.q ?? '') === currentQ && (query.type ?? '') === currentType) return;
  void router.replace({ name: 'Timeline', query });
}, { deep: true });

const facets = computed(() => releaseTypeFacets(props.groups));

const filteredGroups = computed(() => filterReleases(props.groups, filter.value));
const visibleGroups = computed(() => filteredGroups.value.slice(0, visibleCount.value));
const hiddenCount = computed(() => Math.max(0, filteredGroups.value.length - visibleGroups.value.length));
const yearGroups = computed(() => groupReleasesByYear(visibleGroups.value).map(group => ({
  ...group,
  prelude: chronicleYearPrelude(group.year),
})));
const isFiltering = computed(() => (
  filter.value.query.trim().length > 0 || filter.value.types.length > 0
));

function toggleType(type: TimelineEvent['type']) {
  const current = filter.value.types;
  filter.value.types = current.includes(type)
    ? current.filter(candidate => candidate !== type)
    : [...current, type];
}

function clearFilters() {
  filter.value = { ...EMPTY_CHRONICLE_FILTER, types: [] };
}

function loadMore() {
  visibleCount.value = growReleaseWindow(visibleCount.value, filteredGroups.value.length, CHRONICLE_WINDOW_STEP);
}

/* === 滚动显现：卡片进入视口才浮现，同批进入的按 60ms 级联错峰 ===
   编年史文档会从构建期快照被 /api/timeline 热替换，watch 里补扫新增行；
   reduced-motion 与不支持 IO 的环境直接跳过（CSS 层同步兜底全量显示）。 */
const rootRef = ref<HTMLElement | null>(null);
let revealObserver: IntersectionObserver | undefined;
const revealedElements = new WeakSet<Element>();

function observeRevealTargets() {
  if (revealObserver === undefined || !rootRef.value) return;
  rootRef.value.querySelectorAll<HTMLElement>('.classic-timeline__event, .classic-timeline__footer').forEach((element) => {
    if (revealedElements.has(element)) return;
    revealedElements.add(element);
    revealObserver!.observe(element);
  });
}

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!('IntersectionObserver' in window)) return;
  revealObserver = new IntersectionObserver(
    (entries) => {
      let batchIndex = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const element = entry.target as HTMLElement;
        element.style.setProperty('--reveal-delay', `${Math.min(batchIndex * 70, 420)}ms`);
        element.classList.add('is-revealed');
        revealObserver?.unobserve(element);
        batchIndex += 1;
      }
    },
    { rootMargin: '0px 0px -6% 0px', threshold: 0 },
  );
  observeRevealTargets();
});

watch([() => props.groups, visibleGroups], () => { void nextTick(observeRevealTargets); });

onUnmounted(() => {
  revealObserver?.disconnect();
  revealObserver = undefined;
});

const stats = computed(() => {
  const count = new Map<TimelineEvent['type'], number>();
  allEvents.value.forEach(event => count.set(event.type, (count.get(event.type) ?? 0) + 1));
  return [...count.entries()]
    .sort(([, left], [, right]) => right - left)
    .slice(0, 4)
    .map(([type, value]) => ({ label: commitTypeLabel(type), value, color: commitTypeColor(type) }));
});
</script>

<template>
  <section ref="rootRef" class="classic-timeline" aria-labelledby="classic-timeline-title">
    <header class="classic-timeline__header surface-sheen">
      <div class="classic-timeline__kicker">
        <AppIcon name="git-branch" :size="14" />
        <span>REPOSITORY / CHANGELOG</span>
      </div>
      <div class="classic-timeline__heading-row">
        <div>
          <h1 id="classic-timeline-title">{{ title }}</h1>
        </div>
        <button
          type="button"
          class="classic-timeline__back"
          data-cursor-label="返回"
          @click="emit('back')"
        >
          ← 返回入口
        </button>
      </div>
      <div class="classic-timeline__stats" role="list" aria-label="提交分类统计">
        <span class="classic-timeline__stat" role="listitem"><strong>{{ allEvents.length }}</strong><small> commits</small></span>
        <span v-for="stat in stats" :key="stat.label" class="classic-timeline__stat" role="listitem">
          <i class="classic-timeline__stat-dot" :style="{ background: stat.color }" aria-hidden="true"></i>
          <strong>{{ stat.value }}</strong><small>{{ stat.label }}</small>
        </span>
      </div>
    </header>

    <div class="classic-timeline__heatmap">
      <GithubHeatmap />
    </div>

    <div v-if="groups.length > 0" class="classic-timeline__toolbar" role="search">
      <label class="classic-timeline__search">
        <span aria-hidden="true">$</span>
        <input
          v-model="filter.query"
          type="search"
          placeholder="grep 版本号 / 标题 / 摘要"
          aria-label="筛选版本"
        />
      </label>
      <div v-if="facets.length" class="classic-timeline__facets" role="group" aria-label="按提交类型筛选">
        <button
          v-for="facet in facets"
          :key="facet.type"
          type="button"
          class="classic-timeline__facet"
          :class="{ 'is-active': filter.types.includes(facet.type) }"
          :aria-pressed="filter.types.includes(facet.type)"
          :style="{ '--facet-color': facet.color }"
          @click="toggleType(facet.type)"
        >
          <i aria-hidden="true"></i>{{ facet.label }}<small>{{ facet.count }}</small>
        </button>
      </div>
      <p class="classic-timeline__result" role="status" aria-live="polite">
        <template v-if="isFiltering">
          {{ filteredGroups.length }} / {{ groups.length }} 个版本
          <button type="button" class="classic-timeline__reset" @click="clearFilters">清除</button>
        </template>
        <template v-else>
          {{ groups.length }} 个版本 · {{ allEvents.length }} commits
        </template>
      </p>
    </div>

    <div v-if="yearGroups.length > 0" class="classic-timeline__groups">
      <section v-for="yearGroup in yearGroups" :key="yearGroup.year" class="classic-timeline__year">
        <h2 class="classic-timeline__year-heading">
          <span class="classic-timeline__year-label">{{ yearGroup.label }}</span>
          <span class="classic-timeline__year-meta">
            {{ yearGroup.releases.length }} 版本 · {{ yearGroup.commitCount }} commits
          </span>
          <span class="classic-timeline__year-rhythm" aria-hidden="true">
            <i
              v-for="tick in kindRhythm(yearGroup.releases)"
              :key="tick.key"
              :data-kind="tick.kind"
              :style="{ opacity: tick.weight }"
            ></i>
          </span>
        </h2>
        <div v-if="yearGroup.prelude" class="classic-timeline__year-prelude">
          <p class="classic-timeline__year-inscription">{{ yearGroup.prelude.inscription }}</p>
          <PoemLead
            class="classic-timeline__year-poem"
            :text="yearGroup.prelude.poem"
            :highlight="yearGroup.prelude.highlight"
            variant="chronicle"
          />
        </div>
        <div class="classic-timeline__release-list">
          <span class="classic-timeline__year-line" aria-hidden="true"></span>
          <article
            v-for="group in yearGroup.releases"
            :key="group.id"
            class="classic-timeline__event"
            :class="{ 'classic-timeline__event--lifting': liftingGroupId === group.id }"
          >
            <div class="classic-timeline__axis" aria-hidden="true">
              <span class="classic-timeline__node"><span></span></span>
            </div>
            <button
              type="button"
              class="classic-timeline__card glass-card"
              :class="[
                `classic-timeline__card--${group.kind}`,
                {
                  'classic-timeline__card--latest': isHead(group),
                },
              ]"
              :data-version="group.version ?? ''"
              data-cursor-label="打开"
              :aria-label="`查看版本详情：${versionLabel(group)}`"
              @click="emit('select', group)"
            >
              <span class="classic-timeline__meta">
                <span v-if="isHead(group)" class="classic-timeline__head-badge">HEAD</span>
                <span class="classic-timeline__version">{{ versionLabel(group) }}</span>
                <span class="classic-timeline__kind">{{ chronicleKindLabel(group.kind) }}</span>
                <time :datetime="group.date">{{ formatDate(group.date) }}</time>
                <span class="classic-timeline__commits">{{ group.commitCount }} commits</span>
              </span>
              <span class="classic-timeline__title">{{ group.title }}</span>
              <span class="classic-timeline__summary">{{ group.summary }}</span>
              <span class="classic-timeline__typebar" aria-hidden="true">
                <i
                  v-for="t in group.typeCounts"
                  :key="t.type"
                  :title="`${t.label} × ${t.count}`"
                  :style="{ background: t.color }"
                ></i>
              </span>
              <span class="classic-timeline__open" aria-hidden="true">↗</span>
            </button>
          </article>
        </div>
      </section>

      <button
        v-if="hiddenCount > 0"
        type="button"
        class="classic-timeline__more"
        @click="loadMore"
      >
        <span aria-hidden="true">↓</span>
        载入更早版本
        <small>还有 {{ hiddenCount }} 个</small>
      </button>
    </div>

    <div v-else-if="groups.length > 0" class="classic-timeline__empty">
      <p>没有匹配的版本记录。</p>
      <button type="button" class="classic-timeline__reset classic-timeline__reset--block" @click="clearFilters">清除筛选</button>
    </div>

    <div v-else class="classic-timeline__empty empty-living"><p><span class="empty-living__dot" aria-hidden="true"></span>暂无公开编年史记录。</p><span class="empty-living__line" aria-hidden="true"></span></div>

    <footer class="classic-timeline__footer">
      <span class="classic-timeline__cursor">$</span>
      <span>end of history -- {{ allEvents.length }} commits logged</span>
    </footer>
  </section>
</template>

<style scoped>
.classic-timeline {
  --timeline-surface: var(--surface-card-bg);
  --timeline-border: var(--surface-card-border);
  --timeline-line: color-mix(in srgb, var(--text-main) 13%, transparent);
  width: min(1120px, 100%);
  margin: 0 auto;
  padding: 14px 0 64px;
  color: var(--text-main);
}

.classic-timeline__header {
  margin-bottom: 40px;
  padding: 8px 2px 26px;
  border-bottom: 1px solid var(--timeline-line);
  background: transparent;
  box-shadow: none;
  animation: board-rise .55s var(--ease-out-expo) both;
}

/* 入场编排：头部与热力图先落位，卡片交给滚动显现级联 */
@keyframes board-rise {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: none; }
}

.classic-timeline__kicker { display: inline-flex; align-items: center; gap: 8px; color: var(--color-primary); font: 600 .72rem/1 var(--font-family-mono); letter-spacing: .12em; text-transform: uppercase; }
.classic-timeline__heading-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 28px; margin-top: 17px; }
.classic-timeline h1 { margin: 0 0 10px; font: 500 clamp(2.3rem, 6vw, 5.4rem)/.96 var(--font-family-display-serif); letter-spacing: -.06em; }
.classic-timeline__heading-row p { max-width: 42ch; margin: 0; color: var(--text-muted); font-size: .94rem; line-height: 1.7; }
.classic-timeline__back { display: inline-flex; align-items: center; gap: 8px; flex: 0 0 auto; min-height: 36px; padding: 5px 0 5px 14px; border: 0; border-left: 1px solid var(--color-primary); color: var(--text-muted); background: transparent; cursor: pointer; font: 600 .72rem/1 var(--font-family-mono); }
.classic-timeline__back:hover, .classic-timeline__back:focus-visible { color: var(--color-primary); }
.classic-timeline__back:focus-visible { outline: 2px solid color-mix(in srgb, var(--color-primary) 72%, white); outline-offset: 3px; }
.classic-timeline__stats { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 28px; font-family: var(--font-family-mono); }
.classic-timeline__stat { display: inline-flex; align-items: baseline; gap: 6px; padding-left: 16px; color: var(--text-muted); }
.classic-timeline__stat + .classic-timeline__stat { border-left: 1px solid var(--timeline-line); }
.classic-timeline__stat-dot { align-self: center; width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
.classic-timeline__stat strong { font-size: 1rem; }
.classic-timeline__stat small { color: var(--text-muted); font-size: .64rem; text-transform: uppercase; }

.classic-timeline__heatmap { margin-bottom: 40px; animation: board-rise .55s var(--ease-out-expo) .09s both; }
.classic-timeline__heatmap :deep(.heatmap-glass-card) { border-color: var(--timeline-border); border-radius: 20px; background: var(--timeline-surface); box-shadow: var(--surface-card-shadow); }
.classic-timeline__heatmap :deep(.heatmap-header), .classic-timeline__heatmap :deep(.heatmap-footer) { border-color: var(--timeline-border); }

/* === 筛选工具条 === */
.classic-timeline__toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px 16px;
  margin-bottom: 26px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--timeline-line);
  animation: board-rise .55s var(--ease-out-expo) .14s both;
}
.classic-timeline__search { display: inline-flex; align-items: center; gap: 9px; flex: 1 1 280px; min-width: 0; padding: 9px 13px; border: 1px solid var(--timeline-border); border-radius: 11px; background: color-mix(in srgb, var(--timeline-surface) 72%, transparent); transition: border-color .22s ease, box-shadow .22s ease; }
.classic-timeline__search:focus-within { border-color: color-mix(in srgb, var(--color-primary) 60%, var(--timeline-border)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 14%, transparent); }
.classic-timeline__search span { color: var(--color-mint); font: 700 .84rem/1 var(--font-family-mono); }
.classic-timeline__search input { flex: 1; min-width: 0; border: 0; background: transparent; color: var(--text-main); font: .84rem/1.4 var(--font-family-mono); outline: none; }
.classic-timeline__search input::placeholder { color: var(--text-muted); opacity: .8; }

.classic-timeline__facets { display: inline-flex; flex-wrap: wrap; gap: 7px; }
.classic-timeline__facet { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 11px; border: 1px solid var(--timeline-border); border-radius: 999px; background: transparent; color: var(--text-muted); cursor: pointer; font: 600 .72rem/1 var(--font-family-mono); transition: border-color .2s ease, color .2s ease, background-color .2s ease; }
.classic-timeline__facet i { width: 7px; height: 7px; border-radius: 50%; background: var(--facet-color); }
.classic-timeline__facet small { color: var(--text-muted); font-size: .64rem; }
.classic-timeline__facet:hover { color: var(--text-main); border-color: color-mix(in srgb, var(--facet-color) 55%, var(--timeline-border)); }
.classic-timeline__facet.is-active { color: var(--text-main); border-color: var(--facet-color); background: color-mix(in srgb, var(--facet-color) 13%, transparent); }
.classic-timeline__facet:focus-visible,
.classic-timeline__search input:focus-visible,
.classic-timeline__more:focus-visible,
.classic-timeline__reset:focus-visible { outline: 2px solid color-mix(in srgb, var(--color-primary) 72%, white); outline-offset: 2px; }

.classic-timeline__result { display: inline-flex; align-items: center; gap: 8px; margin: 0 0 0 auto; color: var(--text-muted); font: .72rem/1 var(--font-family-mono); }
.classic-timeline__reset { padding: 0; border: 0; border-bottom: 1px solid currentColor; background: transparent; color: var(--color-primary); cursor: pointer; font: inherit; }
.classic-timeline__reset--block { min-height: 32px; padding: 0 14px; border: 1px solid var(--color-primary); border-radius: 999px; }

/* === 年份分组：年份标尺在滚动时吸附在顶栏下方，长列表里有明确的位置感 === */
.classic-timeline__year { position: relative; }
.classic-timeline__year-heading {
  position: sticky;
  top: var(--scene-sticky-offset, 76px);
  z-index: 2;
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin: 0 0 12px;
  padding: 7px 12px 7px 0;
  font-weight: 500;
  /* 吸附时压住卡片：用页面底色做一层渐隐背板，避免文字与卡片互相糊住 */
  background: linear-gradient(180deg, color-mix(in srgb, var(--bg-base, var(--public-page-bg, #fff)) 92%, transparent) 62%, transparent);
  -webkit-backdrop-filter: blur(3px);
  backdrop-filter: blur(3px);
}
.classic-timeline__year-label { font: 700 1.02rem/1 var(--font-family-mono); letter-spacing: .1em; color: var(--color-primary); }
.classic-timeline__year-meta { color: var(--text-muted); font: .68rem/1 var(--font-family-mono); }
.classic-timeline__year-rhythm {
  display: inline-flex;
  align-items: flex-end;
  gap: 3px;
  height: 14px;
  margin-left: auto;
}
.classic-timeline__year-rhythm i {
  display: block;
  width: 3px;
  border-radius: 2px;
  background: var(--color-primary);
}
.classic-timeline__year-rhythm i[data-kind='major'] { height: 14px; width: 5px; }
.classic-timeline__year-rhythm i[data-kind='minor'] { height: 10px; }
.classic-timeline__year-rhythm i[data-kind='patch'] { height: 6px; width: 2px; }
.classic-timeline__year + .classic-timeline__year { margin-top: 48px; }

/* 卷首与版本列表同轴。题诗随正文流动，年份标尺继续独立吸附。 */
.classic-timeline__year-prelude {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  margin: 0 0 26px 44px;
  padding: 14px 0 24px;
  border-bottom: 1px solid var(--timeline-line);
}
.classic-timeline__year-inscription {
  margin: 0;
  color: var(--text-muted);
  font: 500 .8rem/1.6 var(--font-family-display-serif);
  letter-spacing: .12em;
}
.classic-timeline__year-poem {
  justify-self: start;
  min-width: 0;
  font-size: clamp(1.25rem, 2.1vw, 1.8rem);
  letter-spacing: .12em;
  line-height: 1.8;
  text-wrap: balance;
}

.classic-timeline__head-badge {
  padding: 2px 7px;
  border: 1px solid color-mix(in srgb, var(--color-mint) 55%, transparent);
  border-radius: 999px;
  color: var(--color-mint);
  background: color-mix(in srgb, var(--color-mint) 12%, transparent);
  font: 700 .62rem/1.3 var(--font-family-mono);
  letter-spacing: .08em;
}

/* 版本卡列表：一卡 = 一个版本，按时间自新而旧 */
.classic-timeline__release-list { position: relative; display: flex; flex-direction: column; }
.classic-timeline__year-line { position: absolute; z-index: 0; top: 0; bottom: 0; left: 12px; width: 1px; background: linear-gradient(to bottom, color-mix(in srgb, var(--color-primary) 66%, transparent), var(--timeline-line) 16%, var(--timeline-line) 88%, transparent); }
.classic-timeline__event { position: relative; display: flex; gap: 22px; margin-bottom: 18px; transition: opacity .28s var(--ease-standard), transform .32s var(--ease-out-expo); }
/* 滚动显现：进入视口才浮现（IO 加 is-revealed），同批错峰延迟由 --reveal-delay 注入。
   用 animation 而非 transition 驱动，避免与 lifting 的 opacity/transform 过渡互相劫持。 */
.classic-timeline__event:not(.is-revealed),
.classic-timeline__footer:not(.is-revealed) { opacity: 0; transform: translateY(18px); }
.classic-timeline__event.is-revealed,
.classic-timeline__footer.is-revealed { animation: card-reveal .55s var(--ease-out-expo) var(--reveal-delay, 0ms) backwards; }
@keyframes card-reveal {
  /* 分支生长：自左侧弦位滑入，比纯 fade-up 更像沿 git 时间线落位 */
  from { opacity: 0; transform: translate(-14px, 18px); }
  to { opacity: 1; transform: none; }
}
.classic-timeline__event--lifting { opacity: .45; transform: translateY(-6px) scale(.985); }
.classic-timeline__axis { position: relative; display: flex; flex: 0 0 26px; justify-content: center; }
.classic-timeline__node { z-index: 1; display: grid; place-items: center; width: 18px; height: 18px; margin-top: 14px; border: 2px solid var(--commit-color, var(--color-primary)); border-radius: 50%; background: var(--bg-base); box-shadow: 0 0 0 5px var(--bg-base); transition: transform .25s var(--ease-spring), box-shadow .25s var(--ease-standard); }
.classic-timeline__node span { width: 6px; height: 6px; border-radius: 50%; background: var(--commit-color, var(--color-primary)); opacity: 0; transition: opacity .2s ease; }
.classic-timeline__event:hover .classic-timeline__node, .classic-timeline__event:focus-within .classic-timeline__node { transform: scale(1.2); box-shadow: 0 0 0 5px var(--bg-base), 0 0 18px var(--commit-bg, transparent); }
.classic-timeline__event:hover .classic-timeline__node span, .classic-timeline__event:focus-within .classic-timeline__node span { opacity: 1; }

.classic-timeline__card { position: relative; flex: 1; min-width: 0; padding: 20px 24px 18px; border: 1px solid var(--timeline-border); border-radius: var(--radius-card-md); color: var(--text-main); background-color: var(--timeline-surface); background-image: linear-gradient(135deg, var(--commit-bg, transparent), transparent 34%), var(--surface-card-face); box-shadow: var(--surface-card-shadow-list); text-align: left; cursor: pointer; font: inherit; transition: border-color .25s var(--ease-standard), box-shadow .3s var(--ease-standard), transform .3s var(--ease-spring), scale .2s var(--ease-out-expo); }
.classic-timeline__card::before { content: ''; position: absolute; top: 18px; bottom: 18px; left: 0; width: 3px; border-radius: 0 3px 3px 0; background: var(--commit-color, var(--color-primary)); opacity: .58; }
.classic-timeline__card:hover { border-color: color-mix(in srgb, var(--commit-color, var(--color-primary)) 72%, var(--timeline-border)); box-shadow: var(--surface-card-shadow-hover), 0 0 22px var(--commit-bg, transparent); transform: translateX(4px); }
.classic-timeline__card:focus-visible { outline: 2px solid color-mix(in srgb, var(--color-primary) 72%, white); outline-offset: 3px; }
.classic-timeline__meta { display: flex; align-items: center; flex-wrap: wrap; gap: 9px; margin-bottom: 11px; color: var(--text-muted); font: .72rem/1 var(--font-family-mono); }
.classic-timeline__version { padding: 3px 9px; border: 1px solid color-mix(in srgb, var(--color-primary) 40%, transparent); border-radius: 999px; color: var(--color-primary); background: color-mix(in srgb, var(--color-primary) 8%, transparent); font-size: .72rem; font-weight: 700; letter-spacing: .02em; }
.classic-timeline__kind { font-size: .62rem; letter-spacing: .1em; color: var(--text-muted); }
.classic-timeline__commits { color: var(--text-muted); }
.classic-timeline__meta time { margin-left: auto; }
.classic-timeline__title { display: block; margin-bottom: 8px; color: var(--text-main); font-size: 1.14rem; font-weight: 700; line-height: 1.36; letter-spacing: -.005em; }
.classic-timeline__summary { display: block; max-width: 88ch; color: var(--text-muted); font-size: .86rem; line-height: 1.7; }
.classic-timeline__typebar { display: flex; align-items: center; gap: 5px; margin-top: 12px; }
.classic-timeline__typebar i { width: 8px; height: 8px; border-radius: 50%; transition: transform .25s var(--ease-spring); }
/* 悬停时类型点按序弹起——用 transition-delay 的涟漪而不是 JS 逐点调度 */
.classic-timeline__typebar i:nth-child(2) { transition-delay: 40ms; }
.classic-timeline__typebar i:nth-child(3) { transition-delay: 80ms; }
.classic-timeline__typebar i:nth-child(n+4) { transition-delay: 120ms; }
.classic-timeline__card:hover .classic-timeline__typebar i { transform: scale(1.25); }
.classic-timeline__open { position: absolute; top: 20px; right: 21px; color: var(--commit-color, var(--color-primary)); font-size: 1rem; opacity: .5; transition: transform .25s var(--ease-standard), opacity .25s var(--ease-standard); }
.classic-timeline__card:hover .classic-timeline__open { opacity: 1; transform: translate(3px, -3px); }

/* === 层次感：不引入新色相，用明度与体量分层 === */
/* 幽灵版本号：卡片右下的巨型描边数字，呼应首页水印语言。
   悬停时与卡片 translateX(4px) 反向轻移，形成一点视差深度 */
.classic-timeline__card::after {
  content: attr(data-version);
  position: absolute;
  right: 14px;
  bottom: 6px;
  font: 900 3.6rem/1 var(--font-family-mono);
  letter-spacing: -.03em;
  color: transparent;
  -webkit-text-stroke: 1.25px color-mix(in srgb, var(--text-main) 21%, transparent);
  pointer-events: none;
  transition: transform .4s var(--ease-out-expo);
}

.classic-timeline__card:hover::after { transform: translate(-6px, 2px); }

/* kind 表面节奏：MINOR/MAJOR/MILESTONE 版本带极淡主题色渐变底，
   PATCH 保持中性——发布层级在列表里形成疏密韵律 */
.classic-timeline__card--minor,
.classic-timeline__card--major,
.classic-timeline__card--milestone {
  --commit-color: var(--color-primary);
  --commit-bg: color-mix(in srgb, var(--color-primary) 10%, transparent);
  background:
    linear-gradient(135deg, color-mix(in srgb, var(--color-primary) 9%, transparent), transparent 52%),
    linear-gradient(135deg, var(--commit-bg), transparent 34%),
    var(--timeline-surface);
  border-color: color-mix(in srgb, var(--color-primary) 30%, var(--timeline-border));
}

/* 最新版本卡：版本胶囊实心点亮，左缘条全强度——列表的视觉锚 */
.classic-timeline__card--latest .classic-timeline__version {
  background: var(--color-primary);
  color: #fff;
  border-color: var(--color-primary);
}
.classic-timeline__card--latest::before { opacity: 1; }

/* 载入更早版本：虚线 + 与轴线对齐，读起来像是列表的自然续接 */
.classic-timeline__more {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  width: 100%;
  min-height: 46px;
  margin: 18px 0 0 26px;
  padding: 0 18px;
  border: 1px dashed color-mix(in srgb, var(--color-primary) 40%, var(--timeline-border));
  border-radius: 14px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  font: 600 .8rem/1 var(--font-family-mono);
  transition: color .22s ease, border-color .22s ease, background-color .22s ease;
}
.classic-timeline__more small { color: var(--text-muted); font-size: .68rem; }
.classic-timeline__more:hover { color: var(--color-primary); border-color: var(--color-primary); background: color-mix(in srgb, var(--color-primary) 6%, transparent); }

.classic-timeline__footer { display: flex; align-items: center; gap: 8px; margin-top: 56px; padding: 20px 4px; border-top: 1px solid var(--timeline-line); color: var(--text-muted); font: .78rem/1.5 var(--font-family-mono); }
.classic-timeline__cursor { color: var(--color-mint); font-weight: 700; }
.classic-timeline__empty { display: grid; gap: 14px; justify-items: center; padding: 48px 0; color: var(--text-muted); text-align: center; }
.classic-timeline__empty p { margin: 0; }

@media (max-width: 768px) {
  .classic-timeline { padding: 6px 0 40px; }
  /* 移动端显现行程收拢：小屏上 18px 的位移占比更大，12px 更克制 */
  @keyframes card-reveal {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: none; }
  }
  .classic-timeline__header { padding: 8px 0 22px; }
  .classic-timeline__heading-row { display: grid; gap: 20px; }
  .classic-timeline h1 { font-size: clamp(2.2rem, 11vw, 3.3rem); }
  .classic-timeline__back { justify-self: start; }
  .classic-timeline__heatmap { margin-bottom: 30px; }
  .classic-timeline__heatmap :deep(.heatmap-glass-card) { padding: 17px; border-radius: 18px; }

  /* 统计行：小屏折成三排会把首屏顶下去一大截，改为横向滚动条带。
     两端 mask 渐隐，右侧露出一截"还有更多"的暗示。 */
  .classic-timeline__stats {
    flex-wrap: nowrap;
    gap: 12px;
    margin-top: 20px;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
    -webkit-mask-image: var(--edge-fade-x);
    mask-image: var(--edge-fade-x);
  }
  .classic-timeline__stats::-webkit-scrollbar { display: none; }
  .classic-timeline__stat { flex: 0 0 auto; }

  .classic-timeline__toolbar { gap: 10px; }
  .classic-timeline__result { margin-left: 0; }

  /* 类型分面同理：一行里横向滑动，而不是折成三排把工具条撑成半屏 */
  .classic-timeline__facets {
    flex-wrap: nowrap;
    width: 100%;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
    -webkit-mask-image: var(--edge-fade-x);
    mask-image: var(--edge-fade-x);
  }
  .classic-timeline__facets::-webkit-scrollbar { display: none; }
  .classic-timeline__facet { flex: 0 0 auto; min-height: 34px; }

  .classic-timeline__search { flex: 1 1 100%; }
  .classic-timeline__year-heading {
    top: calc(64px + env(safe-area-inset-top, 0px));
    padding-block: 5px;
  }
  .classic-timeline__year-label { font-size: .92rem; }
  .classic-timeline__year-prelude { margin-left: 26px; margin-bottom: 20px; padding: 8px 0 18px; gap: 9px; }
  .classic-timeline__year-inscription { font-size: .75rem; }
  .classic-timeline__year-poem { font-size: 1.15rem; letter-spacing: .06em; }
  .classic-timeline__year + .classic-timeline__year { margin-top: 36px; }
  .classic-timeline__release-list .classic-timeline__year-line { left: 7px; }
  .classic-timeline__event { gap: 10px; margin-bottom: 14px; }
  .classic-timeline__axis { flex-basis: 16px; }
  .classic-timeline__node { width: 12px; height: 12px; margin-top: 14px; box-shadow: 0 0 0 3px var(--bg-base); }
  .classic-timeline__node span { width: 4px; height: 4px; }
  .classic-timeline__card { padding: 15px 15px 14px; border-radius: 15px; }
  .classic-timeline__card::before { top: 14px; bottom: 14px; width: 2px; }
  .classic-timeline__card::after { display: none; }
  .classic-timeline__meta { gap: 7px; margin-bottom: 9px; font-size: .68rem; }
  .classic-timeline__title { padding-right: 20px; font-size: 1rem; }
  .classic-timeline__summary { font-size: .8rem; line-height: 1.65; }
  .classic-timeline__more { margin-left: 16px; min-height: 44px; }
  .classic-timeline__footer { margin-top: 38px; font-size: .68rem; }
  .classic-timeline__reset { min-height: 30px; }
}

/* 按压反馈：独立 scale 属性，不与悬停 translateX 打架；触屏按下同样生效 */
.classic-timeline__card:active {
  scale: var(--press-sink-soft);
  transition-duration: var(--press-in);
  transition-timing-function: var(--ease-standard);
}

/* 触摸设备没有悬停语义：复位悬停位移/发光，避免点按后状态残留。
   键盘 focus-within 的节点点亮不受影响。 */
@media (hover: none) {
  .classic-timeline__event:hover .classic-timeline__node { transform: none; box-shadow: 0 0 0 5px var(--bg-base); }
  .classic-timeline__event:hover .classic-timeline__node span { opacity: 0; }
  .classic-timeline__card:hover { transform: none; border-color: var(--timeline-border); box-shadow: var(--surface-card-shadow); }
  .classic-timeline__card:hover .classic-timeline__open { opacity: .5; transform: none; }
  .classic-timeline__card:hover .classic-timeline__typebar i { transform: none; transition-delay: 0ms; }
  .classic-timeline__card:hover::after { transform: none; }
}

@media (prefers-reduced-motion: reduce) {
  .classic-timeline__event, .classic-timeline__node, .classic-timeline__card, .classic-timeline__open, .classic-timeline__card::after, .classic-timeline__typebar i { transition: none; }
  .classic-timeline__header, .classic-timeline__heatmap, .classic-timeline__toolbar { animation: none; }
  .classic-timeline__year-heading { position: static; }
  /* 显现机制整体旁路：未显现的行直接全量显示 */
  .classic-timeline__event:not(.is-revealed), .classic-timeline__footer:not(.is-revealed) { opacity: 1; transform: none; }
  .classic-timeline__event.is-revealed, .classic-timeline__footer.is-revealed { animation: none; }
}
</style>
