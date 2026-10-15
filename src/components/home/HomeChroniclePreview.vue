<script setup lang="ts">
import { computed, ref } from 'vue';
import AppIcon from '../common/AppIcon.vue';
import type { ResolvedPageCopy } from '../../utils/pageCopy';
import { groupTimelineByMonth } from '../../utils/timeline';
import { commitTypeColor, commitTypeLabel } from '../../utils/chronicle';
import type { TimelineEvent } from '../../types/models';
import { useTimelineDocument, useTimelineStatus, ensureFreshTimelineDocument } from '../../composables/useTimelineDocument';
import LoadNotice from '../common/LoadNotice.vue';

const props = defineProps<{
  copy: ResolvedPageCopy['chronicle'];
}>();

const emit = defineEmits<{
  open: [];
}>();

// 与总览页共享运行时文档和失败状态。
const timelineDocument = useTimelineDocument();
const { loading: timelineLoading, error: timelineError } = useTimelineStatus();

// 翻面角度累积制：点哪半边，哪半边被「推走」（右半 → +180，左半 → -180），
// 连续同向点击会像真实卡片一样持续旋转。奇数个半圈 = 背面朝上。
const flipAngle = ref(0);
const isFlipped = computed(() => Math.abs(flipAngle.value / 180) % 2 === 1);
const entryStringEl = ref<HTMLElement | null>(null);

function handleFlipOpen(event: Event) {
  const target = event.target as HTMLElement;
  // 背面的「进入编年史」按钮自带跳转，不需要再把卡片翻回去。
  if (target.closest('.home-chronicle__back-open')) return;
  const clickX = (event as MouseEvent).clientX;
  if (typeof clickX === 'number' && Number.isFinite(clickX)) {
    const el = event.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    flipAngle.value += clickX - (rect.left + rect.width / 2) >= 0 ? 180 : -180;
    pluckEntryString();
    return;
  }
  // 键盘（Enter/Space）没有坐标，默认向右翻
  flipAngle.value += 180;
  pluckEntryString();
}

/** 翻面时拨一下背面的档案弦：与 Splash / 中枢的琴弦母题同源。 */
function pluckEntryString() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const line = entryStringEl.value;
  if (!line || typeof line.animate !== 'function') return;
  try {
    line.animate(
      [
        { transform: 'scaleX(1) translateY(0)' },
        { transform: 'scaleX(1.04) translateY(-2px)', offset: 0.35 },
        { transform: 'scaleX(1) translateY(0)' },
      ],
      { duration: 520, easing: 'cubic-bezier(.2, .9, .2, 1)' },
    );
  } catch { /* 浏览器不支持或已卸载 */ }
}

function handleBackOpen() {
  emit('open');
}

// 年份抽屉：点击芯片展开该年条目，再点同一枚收起
const selectedYear = ref<number | null>(null);

function toggleYear(year: number) {
  selectedYear.value = selectedYear.value === year ? null : year;
}

const drawerEvents = computed(() => {
  if (selectedYear.value === null) return [];
  return months.value
    .filter((month) => month.year === selectedYear.value)
    .flatMap((month) => month.events)
    .slice(0, 5);
});

const drawerTotal = computed(() => {
  if (selectedYear.value === null) return 0;
  return months.value
    .filter((month) => month.year === selectedYear.value)
    .reduce((total, month) => total + month.eventCount, 0);
});

const drawerHidden = computed(() => Math.max(0, drawerTotal.value - drawerEvents.value.length));

const months = computed(() => groupTimelineByMonth(timelineDocument.value));
const scoreMonths = computed(() => [...months.value].slice(0, 5).reverse());
const maxScoreCount = computed(() => Math.max(1, ...scoreMonths.value.map((month) => month.eventCount)));
const latestMonth = computed(() => months.value[0] ?? null);
// 最近提交跨月连续展示，避免新月份刚有一条记录时整张终端留白。
const latestEvents = computed(() => months.value.flatMap(month => month.events).slice(0, 8));
const totalEvents = computed(() => months.value.reduce((total, month) => total + month.eventCount, 0));
const years = computed(() => Array.from(new Set(months.value.map((month) => month.year))));
const latestEvent = computed(() => latestMonth.value?.events[0] ?? null);
// normalize 保证 releases 最新在前，正面用它锚定 HEAD 所在的版本
const latestRelease = computed(() => timelineDocument.value.releases[0] ?? null);
const oldestYear = computed(() => years.value[years.value.length - 1] ?? null);
const releasesCount = computed(() => timelineDocument.value.releases.length);
// 背面档案索引：最近的几个版本抽屉
const recentReleases = computed(() => timelineDocument.value.releases.slice(0, 3));

const typeLabels: Record<string, string> = {
  milestone: commitTypeLabel('milestone'),
  feature: commitTypeLabel('feature'),
  update: commitTypeLabel('update'),
  launch: commitTypeLabel('launch'),
  optimization: commitTypeLabel('optimization'),
  fix: commitTypeLabel('fix'),
  refactor: commitTypeLabel('refactor'),
  perf: commitTypeLabel('perf'),
};

const kindLabels: Record<string, string> = {
  major: 'MAJOR',
  minor: 'MINOR',
  patch: 'PATCH',
  milestone: 'MILESTONE',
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
  return commitTypeColor(type as TimelineEvent['type']);
}

function formatMonth(month: (typeof months.value)[number]): string {
  return `${month.year}.${String(month.month).padStart(2, '0')}`;
}
</script>

<template>
  <LoadNotice v-if="timelineLoading || timelineError" :message="timelineError ?? '正在加载编年史…'" :retry="!!timelineError" :loading="timelineLoading" @retry="ensureFreshTimelineDocument" />
  <div v-else class="home-chronicle">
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
        <div class="home-chronicle__flip" :style="{ transform: `rotateY(${flipAngle}deg)` }">
          <!-- 正面：git 终端。HEAD 锚定最新版本，提交轨道弹性伸缩 -->
          <div class="home-chronicle__flip-face home-chronicle__flip-face--front">
            <div class="home-chronicle__branch-head">
              <span class="home-chronicle__branch-name">main</span>
              <span class="home-chronicle__branch-meta">{{ latestMonth ? formatMonth(latestMonth) : '—' }} · {{ totalEvents }} commits</span>
              <span class="home-chronicle__live"><i aria-hidden="true"></i>LIVE</span>
            </div>

            <div class="home-chronicle__terminal-copy">
              <span class="home-chronicle__panel-label">GIT CHRONICLE</span>
              <h2>{{ props.copy.scoreTitle }}</h2>
            </div>

            <div v-if="latestRelease" class="home-chronicle__head-line">
              <span class="home-chronicle__head-arrow">HEAD →</span>
              <span class="home-chronicle__head-version">{{ latestRelease.version }}</span>
              <span class="home-chronicle__head-kind" :data-kind="latestRelease.kind">{{ kindLabels[latestRelease.kind] ?? latestRelease.kind.toUpperCase() }}</span>
              <span class="home-chronicle__head-title">{{ latestRelease.title || latestRelease.summary || '—' }}</span>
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
              <p v-if="latestEvents.length === 0" class="home-chronicle__empty empty-living"><span class="empty-living__dot" aria-hidden="true"></span>等待下一次记录</p>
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

          <!-- 背面：档案索引卡。正面是终端的冷色，背面换档案的暖色 -->
          <div class="home-chronicle__flip-face home-chronicle__flip-face--back">
            <div class="home-chronicle__branch-head">
              <span class="home-chronicle__branch-name">archive</span>
              <span class="home-chronicle__branch-meta">SINCE {{ oldestYear ?? '—' }} · {{ totalEvents }} ENTRIES</span>
              <span class="home-chronicle__back-return" aria-hidden="true">点击空白处返回</span>
            </div>

            <div class="home-chronicle__back-body">
              <span ref="entryStringEl" class="home-chronicle__entry-string" aria-hidden="true"></span>
              <p class="home-chronicle__panel-label">{{ props.copy.coverEyebrow }}</p>
              <h2 class="home-chronicle__back-title">{{ props.copy.coverTitle }}</h2>

              <div v-if="totalEvents > 0" class="home-chronicle__back-stats" aria-label="编年史统计">
                <div class="home-chronicle__back-stat">
                  <strong>{{ years.length }}</strong>
                  <span>年份</span>
                </div>
                <div class="home-chronicle__back-stat">
                  <strong>{{ totalEvents }}</strong>
                  <span>条记录</span>
                </div>
                <div class="home-chronicle__back-stat">
                  <strong>{{ releasesCount }}</strong>
                  <span>版本</span>
                </div>
              </div>

              <div v-if="years.length > 0" class="home-chronicle__back-years" aria-label="收录年份">
                <button
                  v-for="year in years"
                  :key="year"
                  type="button"
                  :class="{ 'is-current': year === years[0], 'is-selected': year === selectedYear }"
                  :aria-expanded="year === selectedYear"
                  @click.stop="toggleYear(year)"
                >{{ year }}</button>
              </div>

              <!-- 年份抽屉：芯片点开即拉出该年的记录，再点收起 -->
              <Transition name="chronicle-drawer" mode="out-in">
                <div v-if="selectedYear !== null" :key="selectedYear" class="home-chronicle__drawer" :aria-label="`${selectedYear} 年条目`">
                  <header class="home-chronicle__drawer-head">
                    <b>{{ selectedYear }}</b>
                    <span>{{ drawerTotal }} 条记录</span>
                  </header>
                  <div v-for="event in drawerEvents" :key="event.id" class="home-chronicle__drawer-row">
                    <time :datetime="event.date">{{ event.date.slice(5, 10) }}</time>
                    <span>{{ event.title }}</span>
                  </div>
                  <button v-if="drawerHidden > 0" type="button" class="home-chronicle__drawer-more" @click.stop="handleBackOpen">
                    还有 {{ drawerHidden }} 条 · 打开完整编年史 →
                  </button>
                </div>
              </Transition>

              <div v-if="recentReleases.length > 0" class="home-chronicle__back-releases" aria-label="最近版本">
                <span class="home-chronicle__panel-label">RECENT RELEASES</span>
                <div
                  v-for="(release, index) in recentReleases"
                  :key="release.id"
                  class="home-chronicle__back-release"
                  :class="{ 'is-current': index === 0 }"
                >
                  <span class="home-chronicle__back-release-version">{{ release.version }}</span>
                  <span class="home-chronicle__back-release-kind">{{ kindLabels[release.kind] ?? release.kind.toUpperCase() }}</span>
                  <span class="home-chronicle__back-release-title">{{ release.title || release.summary || '—' }}</span>
                </div>
              </div>

              <button v-if="totalEvents > 0" type="button" class="home-chronicle__back-open" @click.stop="handleBackOpen">
                <span>{{ props.copy.openLabel }}</span>
                <span class="home-chronicle__back-open-icon" aria-hidden="true"><AppIcon name="arrow-right" :size="15" /></span>
              </button>
              <div v-else class="home-chronicle__empty empty-living"><p>这里还没有记录。<br />当第一段经历抵达，它会从这根琴弦开始。</p><span class="empty-living__line" aria-hidden="true"></span></div>
            </div>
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
        <p v-else class="home-chronicle__empty empty-living"><span class="empty-living__dot" aria-hidden="true"></span>等待更多记录</p>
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
  grid-template-rows: minmax(0, 1fr) auto;
  gap: var(--spacing-lg);
  min-height: min(460px, calc(100dvh - 250px));
  margin-top: var(--spacing-lg);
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
  /* 弹簧曲线：翻面越过 180° 再回落，像真实卡片的惯性落定；
     角度由脚本累积（方向跟随点击半边），transform 走行内样式 */
  transition: transform 0.62s var(--ease-spring);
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

/* 背面换档案暖色调：与正面的终端冷色成对，翻面像换了一张纸 */
.home-chronicle__flip-face--back {
  transform: rotateY(180deg);
  gap: 14px;
  background:
    radial-gradient(circle at 12% 6%, color-mix(in srgb, var(--accent) 13%, transparent), transparent 40%),
    linear-gradient(160deg, color-mix(in srgb, var(--surface-card-bg) 88%, var(--color-accent) 12%), color-mix(in srgb, var(--surface-card-bg) 93%, transparent));
}

/* 档案纸纹理：斜向细纹，同 /timeline 封面的 grain 语言 */
.home-chronicle__flip-face--back::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: .17;
  background-image: repeating-linear-gradient(112deg, transparent 0 18px, color-mix(in srgb, var(--text-main) 6%, transparent) 19px 20px);
  mix-blend-mode: multiply;
}

.home-chronicle__flip-face--back > * {
  position: relative;
  z-index: 1;
}

.home-chronicle__back-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  scrollbar-width: thin;
}

/* 琴弦线：从 /timeline 封面借来的母题，翻转即「拨弦」 */
.home-chronicle__entry-string {
  display: block;
  width: min(240px, 72%);
  height: 1px;
  margin: 2px 0 14px;
  background: linear-gradient(90deg, var(--accent), color-mix(in srgb, var(--accent) 16%, transparent), transparent);
  box-shadow: 0 0 10px color-mix(in srgb, var(--accent) 22%, transparent);
  transform-origin: left center;
}

.home-chronicle__back-title {
  max-width: 12ch;
  margin: 8px 0 0;
  font: 500 clamp(1.7rem, 4.6cqw, 2.5rem)/1.02 var(--font-family-display-serif);
  letter-spacing: -.045em;
  color: var(--text-main);
}

.home-chronicle__back-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 26px;
  margin-top: 16px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--home-liquid-border, var(--border-glass));
}

.home-chronicle__back-stat {
  display: grid;
  gap: 3px;
}

.home-chronicle__back-stat strong {
  color: var(--text-main);
  font: 500 1.25rem/1.1 var(--font-family-display-serif);
}

.home-chronicle__back-stat span {
  color: var(--text-muted);
  font: 600 .6rem/1.2 var(--font-family-mono);
  letter-spacing: .1em;
  text-transform: uppercase;
}

.home-chronicle__back-years {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 14px;
}

.home-chronicle__back-years button {
  padding: 4px 10px;
  border: 1px solid var(--home-liquid-border, var(--border-glass));
  border-radius: 999px;
  color: var(--text-muted);
  background: color-mix(in srgb, var(--surface-card-bg) 66%, transparent);
  font: 600 .68rem/1.2 var(--font-family-mono);
  cursor: pointer;
  transition: color .2s var(--ease-standard), background-color .2s var(--ease-standard), border-color .2s var(--ease-standard), transform .2s var(--ease-standard);
}

.home-chronicle__back-years button:hover {
  border-color: color-mix(in srgb, var(--color-primary) 42%, transparent);
  color: var(--text-main);
  transform: translateY(-1px);
}

.home-chronicle__back-years button:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--color-primary) 72%, white);
  outline-offset: 2px;
}

/* 最新年份：描边提示「最近的一格」，不再抢占选中态的实心样式 */
.home-chronicle__back-years button.is-current {
  border-color: color-mix(in srgb, var(--color-primary) 40%, transparent);
  color: var(--text-main);
}

/* 拉开的抽屉：实心主色 */
.home-chronicle__back-years button.is-selected {
  border-color: transparent;
  color: var(--bg-base);
  background: var(--color-primary);
}

/* 年份抽屉：虚线框与正面 HEAD 锚点同一套「选区」语言 */
.home-chronicle__drawer {
  display: grid;
  gap: 8px;
  margin-top: 12px;
  padding: 12px 14px;
  border: 1px dashed color-mix(in srgb, var(--accent) 40%, var(--border-glass));
  border-radius: 12px;
  background: color-mix(in srgb, var(--accent) 6%, transparent);
}

.home-chronicle__drawer-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-family: var(--font-family-mono);
}

.home-chronicle__drawer-head b {
  color: var(--accent);
  font-size: .8rem;
}

.home-chronicle__drawer-head span {
  color: var(--text-muted);
  font: 600 .6rem/1.2 var(--font-family-mono);
  letter-spacing: .1em;
  text-transform: uppercase;
}

.home-chronicle__drawer-row {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr);
  gap: 9px;
  font: 600 .72rem/1.5 var(--font-family-mono);
}

.home-chronicle__drawer-row time {
  color: color-mix(in srgb, var(--accent) 72%, var(--text-muted));
}

.home-chronicle__drawer-row span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-muted);
  transition: color .2s var(--ease-standard);
}

@media (hover: hover) {
  .home-chronicle__drawer-row:hover span {
    color: var(--text-main);
  }
}

.home-chronicle__drawer-more {
  justify-self: start;
  border: 0;
  padding: 0;
  background: none;
  color: var(--accent);
  font: 600 .68rem/1.4 var(--font-family-mono);
  cursor: pointer;
}

.home-chronicle__drawer-more:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.home-chronicle__drawer-more:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--accent) 75%, white);
  outline-offset: 2px;
  border-radius: 4px;
}

.chronicle-drawer-enter-active {
  transition: opacity .2s var(--ease-standard), transform .2s var(--ease-standard);
}

.chronicle-drawer-leave-active {
  transition: opacity .14s var(--ease-standard);
}

.chronicle-drawer-enter-from {
  opacity: 0;
  transform: translateY(-4px);
}

.chronicle-drawer-leave-to {
  opacity: 0;
}

/* 最近版本索引：档案卡的中段主体，翻过来看「最近拉开的三个抽屉」 */
.home-chronicle__back-releases {
  display: grid;
  gap: 9px;
  margin-top: 14px;
  margin-bottom: 14px;
  padding-top: 13px;
  border-top: 1px solid var(--home-liquid-border, var(--border-glass));
}

.home-chronicle__back-release {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  font: 600 .74rem/1.4 var(--font-family-mono);
}

.home-chronicle__back-release-version {
  flex-shrink: 0;
  color: var(--text-muted);
}

.home-chronicle__back-release-kind {
  flex-shrink: 0;
  padding: 1px 6px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 24%, transparent);
  border-radius: 999px;
  font-size: .54rem;
  letter-spacing: .08em;
  color: var(--text-muted);
}

.home-chronicle__back-release-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-muted);
  transition: color .22s var(--ease-standard);
}

@media (hover: hover) {
  .home-chronicle__back-release:hover .home-chronicle__back-release-title {
    color: var(--text-main);
  }
}

/* 最新一版提亮：版本号换暖色、标题浮到主文字阶 */
.home-chronicle__back-release.is-current .home-chronicle__back-release-version {
  color: var(--accent);
}

.home-chronicle__back-release.is-current .home-chronicle__back-release-kind {
  border-color: color-mix(in srgb, var(--accent) 40%, transparent);
  color: var(--accent);
}

.home-chronicle__back-release.is-current .home-chronicle__back-release-title {
  color: var(--text-main);
}

.home-chronicle__back-open {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  align-self: flex-start;
  min-height: 42px;
  margin-top: auto;
  padding: 5px 6px 5px 16px;
  border: 1px solid color-mix(in srgb, var(--accent) 58%, var(--border-glass));
  border-radius: 999px;
  color: var(--text-main);
  background: color-mix(in srgb, var(--accent) 13%, transparent);
  font: 600 .82rem/1.2 var(--font-family-ui, inherit);
  cursor: pointer;
  transition: gap .26s var(--ease-out-expo), background-color .26s var(--ease-standard), transform .26s var(--ease-standard);
}

.home-chronicle__back-open:hover,
.home-chronicle__back-open:focus-visible {
  gap: 17px;
  background: color-mix(in srgb, var(--accent) 22%, transparent);
  transform: translateY(-2px);
}

.home-chronicle__back-open:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--accent) 75%, white);
  outline-offset: 3px;
}

.home-chronicle__back-open-icon {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  color: var(--bg-base);
  background: var(--accent);
}

.home-chronicle__back-return {
  padding: 4px 9px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 30%, var(--home-liquid-border, var(--border-glass)));
  border-radius: 999px;
  color: var(--text-muted);
  font: 600 .6rem/1.2 var(--font-family-mono);
  letter-spacing: .06em;
  white-space: nowrap;
  pointer-events: none;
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

/* 背面 rail 用暖色强调，与正面 main 区分 */
.home-chronicle__flip-face--back .home-chronicle__branch-name {
  color: var(--accent);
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
  letter-spacing: -.025em;
}
.home-chronicle__terminal-copy p {
  max-width: 34ch;
  margin: 0;
  color: var(--text-muted);
  font-size: .85rem;
  line-height: 1.65;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* HEAD 锚点：虚线框是 git 的「选区」语言，视线在这里知道自己在哪个版本 */
.home-chronicle__head-line {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  margin-top: 14px;
  padding: 8px 12px;
  border: 1px dashed color-mix(in srgb, var(--color-primary) 34%, var(--home-liquid-border, var(--border-glass)));
  border-radius: 10px;
  font: 600 .72rem/1.3 var(--font-family-mono);
  color: var(--text-muted);
}

.home-chronicle__head-arrow {
  flex-shrink: 0;
  letter-spacing: .05em;
}

.home-chronicle__head-version {
  flex-shrink: 0;
  color: var(--color-primary);
  font-size: .84rem;
  font-weight: 700;
}

.home-chronicle__head-kind {
  flex-shrink: 0;
  padding: 2px 7px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 30%, transparent);
  border-radius: 999px;
  font-size: .56rem;
  letter-spacing: .1em;
}

/* 大版本/里程碑用暖色点睛 */
.home-chronicle__head-kind[data-kind='major'],
.home-chronicle__head-kind[data-kind='milestone'] {
  border-color: color-mix(in srgb, var(--accent) 46%, transparent);
  color: var(--accent);
}

.home-chronicle__head-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.home-chronicle__commits {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  display: grid;
  gap: 9px;
  align-content: start;
  margin-top: 14px;
  padding-left: 18px;
  /* 底部渐隐：轨道像终端滚动缓冲区，装不下的记录淡出而非硬裁 */
  mask-image: linear-gradient(180deg, #000 76%, transparent 99%);
  -webkit-mask-image: linear-gradient(180deg, #000 76%, transparent 99%);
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
.home-chronicle__empty { margin: 0; color: var(--text-muted); font-size: .72rem; line-height: 1.7; }

.home-chronicle__type-share {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  margin-top: 14px;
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
  justify-content: flex-start;
  gap: var(--spacing-sm);
  padding: var(--spacing-lg);
  overflow: hidden;
}

.home-chronicle__latest strong {
  color: var(--text-main);
  font: 600 clamp(1.15rem, 1.8vw, 1.5rem)/1.4 var(--font-family-display-serif);
  text-wrap: balance;
}

.home-chronicle__latest time {
  color: var(--text-muted);
  font: 600 .72rem/1.2 var(--font-family-mono);
}

.home-chronicle__latest-desc {
  margin: 0;
  color: var(--text-muted);
  font-size: .875rem;
  line-height: 1.7;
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
  /* 提交轨道已弹性伸缩 + 底部渐隐，装不下自然淡出；限流条数仍保留，
     避免无谓的长列表渲染 */
  .home-chronicle__commit:nth-child(n + 7) { display: none; }
  .home-chronicle__terminal { grid-row: auto; min-height: 452px; }
  .home-chronicle__flip-face { padding: 16px; }
  .home-chronicle__terminal-copy p { -webkit-line-clamp: 2; }
  .home-chronicle__latest { grid-row: auto; min-height: 0; }
  .home-chronicle__latest-desc { -webkit-line-clamp: 2; }
  /* 年份芯片原为 23px 高，触屏上点不准；抬高到 36px 仍保持一排可容纳 */
  .home-chronicle__back-years button { min-height: 36px; padding-inline: 12px; }
}

@media (min-width: 769px) {
  .home-chronicle__grid {
    min-height: clamp(460px, 62dvh, 560px);
  }
}

@media (min-width: 769px) {
  .home-chronicle__activity { display: flex; flex-direction: column; padding: var(--spacing-lg); }
  .home-chronicle__bars { flex: 1; min-height: 80px; max-height: 176px; margin-top: var(--spacing-lg); }
  .home-chronicle__latest { gap: var(--spacing-sm); }
  .home-chronicle__terminal-copy h2 { line-height: 1.08; }
}

@media (prefers-reduced-motion: reduce) {
  .home-chronicle__flip { transition-duration: 0.01ms; }
  .home-chronicle__live i::after { animation: none; opacity: 0; }
  .home-chronicle__flip-hint span:last-child { transition: none; }
  .home-chronicle__back-open { transition: none; }
  .chronicle-drawer-enter-active,
  .chronicle-drawer-leave-active { transition: none; }
}
@media (max-width: 768px) and (max-height: 800px) {
  .home-chronicle__terminal { min-height: 400px; }
  .home-chronicle__latest { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; }
  .home-chronicle__latest .home-chronicle__panel-label { grid-column: 1 / -1; }
  .home-chronicle__latest-desc { display: none; }
}
</style>
