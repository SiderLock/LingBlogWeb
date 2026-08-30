<script setup lang="ts">
import type { TimelineEvent } from '../../types/models';
import type { ReleaseGroup } from './ClassicTimelineBoard.vue';

type CommitMeta = { label: string; color: string; background: string };

const commitMeta: Record<TimelineEvent['type'], CommitMeta> = {
  milestone: { label: 'Milestone', color: '#f59e42', background: 'rgba(245, 158, 66, .12)' },
  feature: { label: 'Feature', color: '#28c840', background: 'rgba(40, 200, 64, .11)' },
  update: { label: 'Update', color: '#58a6ff', background: 'rgba(88, 166, 255, .11)' },
  launch: { label: 'Launch', color: '#c45eff', background: 'rgba(196, 94, 255, .11)' },
  optimization: { label: 'Optimize', color: '#febc2e', background: 'rgba(254, 188, 46, .12)' },
  fix: { label: 'Fix', color: '#ff5f57', background: 'rgba(255, 95, 87, .11)' },
  refactor: { label: 'Refactor', color: '#febc2e', background: 'rgba(254, 188, 46, .12)' },
  perf: { label: 'Perf', color: '#20c9a6', background: 'rgba(32, 201, 166, .11)' },
};

const props = defineProps<{
  group: ReleaseGroup;
  previous: ReleaseGroup | null;
  next: ReleaseGroup | null;
}>();

const emit = defineEmits<{
  back: [];
  navigate: [group: ReleaseGroup];
}>();

function shortSha(sha: string | null): string {
  return sha ? sha.slice(0, 7) : '——';
}

function formatDate(date: string): string {
  return date.replaceAll('-', '.');
}

function typeLabel(type: TimelineEvent['type']): string {
  return commitMeta[type]?.label ?? type.toUpperCase();
}
</script>

<template>
  <section class="release-detail" aria-labelledby="release-detail-title">
    <button type="button" class="release-detail__back" @click="emit('back')">
      <span aria-hidden="true">←</span> 返回版本列表
    </button>

    <header class="release-detail__header">
      <div class="release-detail__badges">
        <span class="release-detail__version">{{ group.version ?? '未发布' }}</span>
        <span class="release-detail__kind">{{ group.kind.toUpperCase() }}</span>
        <time class="release-detail__date" :datetime="group.date">{{ formatDate(group.date) }}</time>
        <span class="release-detail__count">{{ group.commitCount }} commits</span>
      </div>
      <h1 id="release-detail-title" class="release-detail__title">{{ group.title }}</h1>
      <p v-if="group.summary" class="release-detail__summary">{{ group.summary }}</p>
    </header>

    <div class="release-detail__commits">
      <h2 class="release-detail__commits-label">
        <span aria-hidden="true">$</span>
        git log {{ group.version ?? 'HEAD' }} --oneline
      </h2>
      <ol v-if="group.events.length" class="release-detail__commit-list">
        <li v-for="event in group.events" :key="event.id" class="release-detail__commit">
          <span class="release-detail__commit-type" :data-type="event.type">{{ typeLabel(event.type) }}</span>
          <div class="release-detail__commit-main">
            <p class="release-detail__commit-subject">{{ event.title }}</p>
            <p v-if="event.description && event.description !== event.title" class="release-detail__commit-desc">{{ event.description }}</p>
          </div>
          <span class="release-detail__commit-sha">{{ shortSha(event.gitSha ?? null) }}</span>
        </li>
      </ol>
      <p v-else class="release-detail__commit-empty">
        该版本的提交记录尚未同步进编年史，等待下一次 Git 归档后展示。
      </p>
    </div>

    <nav class="release-detail__nav" aria-label="版本导航">
      <button
        type="button"
        class="release-detail__nav-btn"
        :disabled="!previous"
        @click="previous && emit('navigate', previous)"
      >
        <span aria-hidden="true">←</span>
        <span v-if="previous" class="release-detail__nav-label"><small>较旧版本</small>{{ previous.version ?? '未发布' }}</span>
        <span v-else class="release-detail__nav-label"><small>已是早期版本</small></span>
      </button>
      <button
        type="button"
        class="release-detail__nav-btn release-detail__nav-btn--next"
        :disabled="!next"
        @click="next && emit('navigate', next)"
      >
        <span v-if="next" class="release-detail__nav-label"><small>较新版本</small>{{ next.version ?? '未发布' }}</span>
        <span v-else class="release-detail__nav-label"><small>已是最新版本</small></span>
        <span aria-hidden="true">→</span>
      </button>
    </nav>
  </section>
</template>

<style scoped>
.release-detail { position: relative; z-index: 1; width: min(880px, 100%); margin: 0 auto; color: var(--text-main); }

.release-detail__back {
  display: inline-flex; align-items: center; gap: 8px;
  margin-bottom: 26px; padding: 6px 0;
  border: 0; background: transparent; cursor: pointer;
  color: var(--text-muted); font: 600 .78rem/1 var(--font-family-mono);
  transition: color .2s ease;
}
.release-detail__back:hover, .release-detail__back:focus-visible { color: var(--color-primary); }

.release-detail__header { margin-bottom: 34px; }
.release-detail__badges { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 16px; font-family: var(--font-family-mono); }
.release-detail__version { padding: 5px 14px; border: 1px solid color-mix(in srgb, var(--color-primary) 45%, transparent); border-radius: 999px; background: color-mix(in srgb, var(--color-primary) 10%, transparent); color: var(--color-primary); font-size: .92rem; font-weight: 700; letter-spacing: .02em; }
.release-detail__kind { font-size: .66rem; font-weight: 700; letter-spacing: .12em; color: var(--text-muted); }
.release-detail__date, .release-detail__count { font-size: .74rem; color: var(--text-muted); }
.release-detail__title { margin: 0 0 14px; font: 600 clamp(1.5rem, 3.4vw, 2.5rem)/1.2 var(--font-family-display-serif); letter-spacing: -.02em; }
.release-detail__summary { max-width: 68ch; margin: 0; color: var(--text-muted); font-size: .94rem; line-height: 1.75; }

.release-detail__commits { margin-bottom: 40px; }
.release-detail__commits-label {
  display: flex; align-items: center; gap: 8px;
  margin: 0 0 14px; padding: 10px 14px;
  border: 1px solid var(--surface-card-border, var(--border-glass));
  border-radius: 10px;
  background: color-mix(in srgb, var(--surface-card-bg, #fff) 55%, transparent);
  color: var(--text-muted);
  font: 600 .74rem/1 var(--font-family-mono);
}
.release-detail__commits-label span:first-child { color: var(--color-mint); font-weight: 700; }

.release-detail__commit-list { list-style: none; margin: 0; padding: 0; position: relative; }
.release-detail__commit-empty {
  margin: 0;
  padding: 14px 16px;
  border: 1px dashed var(--surface-card-border, currentColor);
  border-radius: 10px;
  color: var(--text-muted);
  font-size: .82rem;
  line-height: 1.6;
}
/* 提交明细的迷你时间轴：类型徽章列背后一条竖线，串起版本内的提交 */
.release-detail__commit-list::before {
  content: '';
  position: absolute;
  left: 51px;
  top: 16px;
  bottom: 16px;
  width: 1px;
  background: color-mix(in srgb, var(--text-main) 12%, transparent);
}
.release-detail__commit {
  position: relative;
  display: flex; align-items: flex-start; gap: 14px;
  padding: 13px 14px;
  border-bottom: 1px solid color-mix(in srgb, var(--text-main) 8%, transparent);
  /* 详情页整体已有 detail-enter；提交行按 50ms 错峰补一层轻 cascade，
     前 8 行逐行错峰，更多行统一在 .46s 后出现（git log 滚出的感觉） */
  animation: commit-rise .4s var(--ease-out-expo) both;
}
@keyframes commit-rise {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: none; }
}
.release-detail__commit:nth-child(2) { animation-delay: .11s; }
.release-detail__commit:nth-child(3) { animation-delay: .16s; }
.release-detail__commit:nth-child(4) { animation-delay: .21s; }
.release-detail__commit:nth-child(5) { animation-delay: .26s; }
.release-detail__commit:nth-child(6) { animation-delay: .31s; }
.release-detail__commit:nth-child(7) { animation-delay: .36s; }
.release-detail__commit:nth-child(n+8) { animation-delay: .41s; }
.release-detail__commit:last-child { border-bottom: 0; }

@media (prefers-reduced-motion: reduce) {
  .release-detail__commit { animation: none; }
}

.release-detail__commit-type {
  position: relative;
  z-index: 1;
  flex-shrink: 0;
  min-width: 74px;
  padding: 3px 8px;
  border-radius: 6px;
  text-align: center;
  background-color: var(--surface-card-bg, #fff);
  font: 700 .62rem/1.4 var(--font-family-mono);
  letter-spacing: .07em;
  text-transform: uppercase;
}
.release-detail__commit-type[data-type='feature'] { background: rgba(40, 200, 64, .11); color: #28c840; }
.release-detail__commit-type[data-type='fix'] { background: rgba(255, 95, 87, .11); color: #ff5f57; }
.release-detail__commit-type[data-type='perf'] { background: rgba(32, 201, 166, .11); color: #20c9a6; }
.release-detail__commit-type[data-type='refactor'], .release-detail__commit-type[data-type='optimization'] { background: rgba(254, 188, 46, .12); color: #febc2e; }
.release-detail__commit-type[data-type='update'] { background: rgba(88, 166, 255, .11); color: #58a6ff; }
.release-detail__commit-type[data-type='launch'] { background: rgba(196, 94, 255, .11); color: #c45eff; }
.release-detail__commit-type[data-type='milestone'] { background: rgba(245, 158, 66, .12); color: #f59e42; }

.release-detail__commit-main { flex: 1; min-width: 0; }
.release-detail__commit-subject { margin: 0; font-size: .92rem; font-weight: 600; color: var(--text-main); line-height: 1.5; }
.release-detail__commit-desc { margin: 4px 0 0; color: var(--text-muted); font-size: .8rem; line-height: 1.65; }
.release-detail__commit-sha { flex-shrink: 0; align-self: center; color: var(--text-muted); font: 600 .68rem/1 var(--font-family-mono); letter-spacing: .04em; }

.release-detail__nav { display: flex; justify-content: space-between; gap: 14px; margin-top: 8px; padding-top: 22px; border-top: 1px solid color-mix(in srgb, var(--text-main) 10%, transparent); }
.release-detail__nav-btn {
  display: inline-flex; flex-direction: column; gap: 4px;
  max-width: 46%; padding: 12px 16px;
  border: 1px solid var(--surface-card-border, var(--border-glass));
  border-radius: 12px;
  background: transparent; cursor: pointer;
  color: var(--text-main); text-align: left;
  transition: border-color .22s ease, transform .2s var(--ease-spring);
}
.release-detail__nav-btn--next { margin-left: auto; text-align: right; }
.release-detail__nav-btn:not(:disabled):hover { border-color: color-mix(in srgb, var(--color-primary) 55%, transparent); transform: translateY(-2px); }
.release-detail__nav-btn:disabled { opacity: .38; cursor: default; }
.release-detail__nav-btn:focus-visible { outline: 2px solid color-mix(in srgb, var(--color-primary) 72%, white); outline-offset: 3px; }
.release-detail__nav-label { display: flex; flex-direction: column; gap: 2px; font-size: .86rem; font-weight: 600; }
.release-detail__nav-label small { font: 600 .6rem/1 var(--font-family-mono); letter-spacing: .1em; text-transform: uppercase; color: var(--text-muted); }

@media (max-width: 640px) {
  .release-detail__commit { flex-wrap: wrap; gap: 8px; }
  .release-detail__commit-sha { order: 3; margin-left: 0; }
  .release-detail__nav { flex-direction: column; }
  .release-detail__nav-btn, .release-detail__nav-btn--next { max-width: 100%; width: 100%; }
}
</style>
