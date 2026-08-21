<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from '../common/AppIcon.vue';
import GithubHeatmap from '../home/GithubHeatmap.vue';
import type { TimelineEvent } from '../../types/models';

const props = defineProps<{
  events: readonly TimelineEvent[];
  title: string;
  intro: string;
  liftingEventId?: string | null;
}>();

const emit = defineEmits<{
  select: [event: TimelineEvent];
  back: [];
}>();

type CommitMeta = {
  branch: string;
  label: string;
  color: string;
  background: string;
};

const commitMeta: Record<TimelineEvent['type'], CommitMeta> = {
  milestone: { branch: 'milestone', label: 'Milestone', color: '#f59e42', background: 'rgba(245, 158, 66, .12)' },
  feature: { branch: 'feature', label: 'Feature', color: '#28c840', background: 'rgba(40, 200, 64, .11)' },
  update: { branch: 'main', label: 'Update', color: '#58a6ff', background: 'rgba(88, 166, 255, .11)' },
  launch: { branch: 'release', label: 'Launch', color: '#c45eff', background: 'rgba(196, 94, 255, .11)' },
  optimization: { branch: 'refactor', label: 'Optimize', color: '#febc2e', background: 'rgba(254, 188, 46, .12)' },
  fix: { branch: 'hotfix', label: 'Fix', color: '#ff5f57', background: 'rgba(255, 95, 87, .11)' },
  refactor: { branch: 'refactor', label: 'Refactor', color: '#febc2e', background: 'rgba(254, 188, 46, .12)' },
  perf: { branch: 'perf', label: 'Perf', color: '#20c9a6', background: 'rgba(32, 201, 166, .11)' },
};

function generateHash(event: TimelineEvent): string {
  let hash = 0;
  const source = `${event.id}:${event.title}:${event.date}`;
  for (let index = 0; index < source.length; index += 1) {
    hash = Math.imul(31, hash) + source.charCodeAt(index) | 0;
  }
  return Math.abs(hash).toString(16).slice(0, 7).padStart(7, '0');
}

function formatDate(date: string): string {
  return date.slice(5).replace('-', '.');
}

const groupedTimeline = computed(() => {
  const groups = new Map<string, TimelineEvent[]>();
  props.events.forEach(event => {
    const year = event.date.slice(0, 4);
    const items = groups.get(year) ?? [];
    items.push(event);
    groups.set(year, items);
  });
  return [...groups.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([year, events]) => ({ year, events }));
});

const stats = computed(() => {
  const count = new Map<TimelineEvent['type'], number>();
  props.events.forEach(event => count.set(event.type, (count.get(event.type) ?? 0) + 1));
  return [...count.entries()]
    .sort(([, left], [, right]) => right - left)
    .slice(0, 4)
    .map(([type, value]) => ({ label: commitMeta[type].label, value, color: commitMeta[type].color }));
});
</script>

<template>
  <section class="classic-timeline" aria-labelledby="classic-timeline-title">
    <header class="classic-timeline__header surface-sheen">
      <div class="classic-timeline__kicker">
        <AppIcon name="git-branch" :size="15" />
        <span>repository / changelog</span>
      </div>
      <div class="classic-timeline__heading-row">
        <div>
          <h1 id="classic-timeline-title">{{ title }}</h1>
          <p>{{ intro }}</p>
        </div>
        <button type="button" class="classic-timeline__back" @click="emit('back')">
          <span aria-hidden="true">←</span>
          <span>返回入口</span>
        </button>
      </div>
      <div class="classic-timeline__stats" role="list" aria-label="提交分类统计">
        <span class="classic-timeline__stat" role="listitem"><strong>{{ events.length }}</strong><small> commits</small></span>
        <span v-for="stat in stats" :key="stat.label" class="classic-timeline__stat" role="listitem">
          <i class="classic-timeline__stat-dot" :style="{ background: stat.color }" aria-hidden="true"></i>
          <strong>{{ stat.value }}</strong><small>{{ stat.label }}</small>
        </span>
      </div>
    </header>

    <div class="classic-timeline__heatmap">
      <GithubHeatmap />
    </div>

    <div v-if="groupedTimeline.length > 0" class="classic-timeline__groups">
      <section v-for="group in groupedTimeline" :key="group.year" class="classic-timeline__year-group">
        <h2 class="classic-timeline__year-label">
          <span>{{ group.year }}</span>
          <small>{{ group.events.length }} commits</small>
        </h2>

        <div class="classic-timeline__commit-list">
          <span class="classic-timeline__year-line" aria-hidden="true"></span>
          <article
            v-for="event in group.events"
            :key="event.id"
            class="classic-timeline__event"
            :class="{ 'classic-timeline__event--lifting': liftingEventId === event.id }"
            :style="{ '--commit-color': commitMeta[event.type].color, '--commit-bg': commitMeta[event.type].background }"
          >
            <div class="classic-timeline__axis" aria-hidden="true">
              <span class="classic-timeline__node"><span></span></span>
            </div>
            <button type="button" class="classic-timeline__card glass-card" :aria-label="`查看记录：${event.title}`" @click="emit('select', event)">
              <span class="classic-timeline__meta">
                <span class="classic-timeline__type" :data-type="event.type">{{ commitMeta[event.type].label }}</span>
                <span class="classic-timeline__hash">{{ generateHash(event) }}</span>
                <span class="classic-timeline__branch"><AppIcon name="git-branch" :size="13" />{{ commitMeta[event.type].branch }}</span>
                <span v-if="event.releaseId" class="classic-timeline__version">{{ event.releaseId }}</span>
                <time :datetime="event.date">{{ formatDate(event.date) }}</time>
              </span>
              <span class="classic-timeline__title">{{ event.title }}</span>
              <span class="classic-timeline__description">{{ event.description || '这条记录没有附加说明。' }}</span>
              <span class="classic-timeline__open" aria-hidden="true">↗</span>
            </button>
          </article>
        </div>
      </section>
    </div>

    <p v-else class="classic-timeline__empty">暂无公开编年史记录。</p>

    <footer class="classic-timeline__footer">
      <span class="classic-timeline__cursor">$</span>
      <span>end of history -- {{ events.length }} commits logged</span>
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
}

.classic-timeline__kicker { display: inline-flex; align-items: center; gap: 8px; color: var(--color-primary); font: 600 .72rem/1 var(--font-family-mono); letter-spacing: .12em; text-transform: uppercase; }
.classic-timeline__heading-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 28px; margin-top: 17px; }
.classic-timeline h1 { margin: 0 0 10px; font: 500 clamp(2.3rem, 6vw, 5.4rem)/.96 var(--font-family-display-serif); letter-spacing: -.06em; }
.classic-timeline__heading-row p { max-width: 42ch; margin: 0; color: var(--text-muted); font-size: .94rem; line-height: 1.7; }
.classic-timeline__back { display: inline-flex; align-items: center; gap: 8px; flex: 0 0 auto; min-height: 36px; padding: 5px 0 5px 14px; border: 0; border-left: 1px solid var(--color-primary); color: var(--text-muted); background: transparent; cursor: pointer; font: 600 .72rem/1 var(--font-family-mono); }
.classic-timeline__back:hover, .classic-timeline__back:focus-visible { color: var(--color-primary); }
.classic-timeline__back:focus-visible, .classic-timeline__card:focus-visible { outline: 2px solid color-mix(in srgb, var(--color-primary) 72%, white); outline-offset: 3px; }
.classic-timeline__stats { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 28px; font-family: var(--font-family-mono); }
.classic-timeline__stat { display: inline-flex; align-items: baseline; gap: 6px; padding-left: 16px; color: var(--text-muted); }
.classic-timeline__stat + .classic-timeline__stat { border-left: 1px solid var(--timeline-line); }
.classic-timeline__stat-dot { align-self: center; width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
.classic-timeline__stat strong { font-size: 1rem; }
.classic-timeline__stat small { color: var(--text-muted); font-size: .64rem; text-transform: uppercase; }

.classic-timeline__heatmap { margin-bottom: 56px; }
.classic-timeline__heatmap :deep(.heatmap-glass-card) { border-color: var(--timeline-border); border-radius: 20px; background: var(--timeline-surface); box-shadow: var(--surface-card-shadow); }
.classic-timeline__heatmap :deep(.heatmap-header), .classic-timeline__heatmap :deep(.heatmap-footer) { border-color: var(--timeline-border); }
.classic-timeline__year-group { margin-bottom: 52px; }
.classic-timeline__year-label { display: flex; align-items: baseline; justify-content: space-between; gap: 20px; margin: 0 0 22px; padding: 0 2px 12px; border-bottom: 1px solid var(--timeline-line); color: var(--text-muted); font: 600 clamp(2rem, 4vw, 3.2rem)/1 var(--font-family-mono); letter-spacing: -.06em; }
.classic-timeline__year-label small { color: var(--text-muted); font: 600 .66rem/1 var(--font-family-mono); letter-spacing: .08em; text-transform: uppercase; }
.classic-timeline__commit-list { position: relative; display: flex; flex-direction: column; }
.classic-timeline__year-line { position: absolute; z-index: 0; top: 0; bottom: 0; left: 12px; width: 1px; background: linear-gradient(to bottom, color-mix(in srgb, var(--color-primary) 66%, transparent), var(--timeline-line) 16%, var(--timeline-line) 88%, transparent); }
.classic-timeline__event { position: relative; display: flex; gap: 22px; margin-bottom: 18px; transition: opacity .28s ease, transform .32s var(--ease-out-expo); }
.classic-timeline__event--lifting { opacity: .45; transform: translateY(-6px) scale(.985); }
.classic-timeline__axis { position: relative; display: flex; flex: 0 0 26px; justify-content: center; }
.classic-timeline__node { z-index: 1; display: grid; place-items: center; width: 18px; height: 18px; margin-top: 11px; border: 2px solid var(--commit-color); border-radius: 50%; background: var(--bg-base); box-shadow: 0 0 0 5px var(--bg-base); transition: transform .25s var(--ease-spring), box-shadow .25s ease; }
.classic-timeline__node span { width: 6px; height: 6px; border-radius: 50%; background: var(--commit-color); opacity: 0; transition: opacity .2s ease; }
.classic-timeline__event:hover .classic-timeline__node, .classic-timeline__event:focus-within .classic-timeline__node { transform: scale(1.2); box-shadow: 0 0 0 5px var(--bg-base), 0 0 18px var(--commit-bg); }
.classic-timeline__event:hover .classic-timeline__node span, .classic-timeline__event:focus-within .classic-timeline__node span { opacity: 1; }
.classic-timeline__card { position: relative; flex: 1; min-width: 0; padding: 21px 24px; border: 1px solid var(--timeline-border); border-radius: 17px; color: var(--text-main); background: linear-gradient(135deg, var(--commit-bg), transparent 34%), var(--timeline-surface); box-shadow: inset 0 1px 0 rgba(255,255,255,.16), 0 10px 28px rgba(40,28,22,.06); text-align: left; cursor: pointer; font: inherit; transition: border-color .25s ease, box-shadow .3s ease, transform .3s var(--ease-spring); }
.classic-timeline__card::before { content: ''; position: absolute; top: 18px; bottom: 18px; left: 0; width: 3px; border-radius: 0 3px 3px 0; background: var(--commit-color); opacity: .58; }
.classic-timeline__card:hover { border-color: color-mix(in srgb, var(--commit-color) 72%, var(--timeline-border)); box-shadow: inset 0 1px 0 rgba(255,255,255,.22), 0 18px 42px rgba(38,25,19,.11), 0 0 22px var(--commit-bg); transform: translateX(4px); }
.classic-timeline__meta { display: flex; align-items: center; flex-wrap: wrap; gap: 9px; margin-bottom: 11px; color: var(--text-muted); font: .72rem/1 var(--font-family-mono); }
/* 类型徽章：可读的事件类型（Feature/Fix/Perf…），与节点/左缘条同色相 */
.classic-timeline__type {
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--commit-bg);
  color: var(--commit-color);
  font-weight: 700;
  letter-spacing: .07em;
  text-transform: uppercase;
}
.classic-timeline__hash { color: var(--commit-color); font-weight: 700; }
.classic-timeline__branch { display: inline-flex; align-items: center; gap: 4px; padding: 3px 7px; border: 1px solid var(--commit-color); border-radius: 999px; color: var(--commit-color); font-size: .64rem; }
.classic-timeline__version { display: inline-flex; align-items: center; padding: 3px 8px; border: 1px solid color-mix(in srgb, var(--color-primary) 40%, transparent); border-radius: 999px; color: var(--color-primary); background: color-mix(in srgb, var(--color-primary) 8%, transparent); font-size: .64rem; font-weight: 700; letter-spacing: .02em; }
.classic-timeline__meta time { margin-left: auto; }
.classic-timeline__title { display: block; margin-bottom: 7px; color: var(--text-main); font-size: 1.12rem; font-weight: 700; line-height: 1.38; letter-spacing: -.005em; }
.classic-timeline__description { display: block; max-width: 80ch; color: var(--text-muted); font-size: .85rem; line-height: 1.72; }
.classic-timeline__open { position: absolute; top: 21px; right: 21px; color: var(--commit-color); font-size: 1rem; opacity: .5; transition: transform .25s ease, opacity .25s ease; }
.classic-timeline__card:hover .classic-timeline__open { opacity: 1; transform: translate(3px, -3px); }
.classic-timeline__footer { display: flex; align-items: center; gap: 8px; margin-top: 56px; padding: 20px 4px; border-top: 1px solid var(--timeline-line); color: var(--text-muted); font: .78rem/1.5 var(--font-family-mono); }
.classic-timeline__cursor { color: var(--color-mint); font-weight: 700; }
.classic-timeline__empty { padding: 48px 0; color: var(--text-muted); text-align: center; }

@media (max-width: 768px) {
  .classic-timeline { padding: 6px 0 40px; }
  .classic-timeline__header { padding: 8px 0 22px; }
  .classic-timeline__heading-row { display: grid; gap: 20px; }
  .classic-timeline h1 { font-size: clamp(2.2rem, 11vw, 3.3rem); }
  .classic-timeline__back { justify-self: start; }
  .classic-timeline__heatmap { margin-bottom: 38px; }
  .classic-timeline__heatmap :deep(.heatmap-glass-card) { padding: 17px; border-radius: 18px; }
  .classic-timeline__year-group { margin-bottom: 40px; }
  .classic-timeline__year-label { margin-bottom: 16px; padding-bottom: 9px; font-size: 2rem; }
  .classic-timeline__year-label small { font-size: .58rem; }
  .classic-timeline__year-line { left: 7px; }
  .classic-timeline__event { gap: 10px; margin-bottom: 14px; }
  .classic-timeline__axis { flex-basis: 16px; }
  .classic-timeline__node { width: 12px; height: 12px; margin-top: 12px; box-shadow: 0 0 0 3px var(--bg-base); }
  .classic-timeline__node span { width: 4px; height: 4px; }
  .classic-timeline__card { padding: 16px 15px; border-radius: 15px; }
  .classic-timeline__card::before { top: 14px; bottom: 14px; width: 2px; }
  .classic-timeline__meta { gap: 7px; margin-bottom: 9px; }
  .classic-timeline__meta time { margin-left: auto; }
  .classic-timeline__title { padding-right: 20px; font-size: .98rem; }
  .classic-timeline__description { font-size: .8rem; line-height: 1.65; }
  .classic-timeline__footer { margin-top: 38px; font-size: .68rem; }
}

@media (prefers-reduced-motion: reduce) {
  .classic-timeline__event, .classic-timeline__node, .classic-timeline__card, .classic-timeline__open { transition: none; }
}
</style>
