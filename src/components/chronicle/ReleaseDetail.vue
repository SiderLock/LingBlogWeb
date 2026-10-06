<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { Check, Link2 } from '@lucide/vue';
import type { TimelineEvent } from '../../types/models';
import type { ReleaseGroup } from './ClassicTimelineBoard.vue';
import { chronicleKindLabel, commitTypeColor, commitTypeLabel } from '../../utils/chronicle';

const props = defineProps<{
  group: ReleaseGroup;
  previous: ReleaseGroup | null;
  next: ReleaseGroup | null;
  /** 当前版本在整条时间线里的序号（从 1 开始）与总数，用于给出"我在哪" */
  position?: number;
  total?: number;
}>();

const emit = defineEmits<{
  back: [];
  navigate: [group: ReleaseGroup];
}>();

const copiedId = ref('');
let copyResetTimer: number | undefined;

function shortSha(sha: string | null): string {
  return sha ? sha.slice(0, 7) : '——';
}

function formatDate(date: string): string {
  return date.replaceAll('-', '.');
}

const typeLabel = commitTypeLabel;

const hasEvents = computed(() => props.group.events.length > 0);

/**
 * 展开的归档长文。按 entry id 记录，跨版本切换时清空——
 * 详情页会在版本之间来回切，保留上一条的展开态只会让人误以为新版本也展开了。
 */
const expandedIds = ref<Set<string>>(new Set());

function isExpanded(id: string): boolean {
  return expandedIds.value.has(id);
}

function toggleDetail(id: string) {
  const next = new Set(expandedIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expandedIds.value = next;
}

/**
 * 摘要之外是否还有可展开的内容。
 * 归档里存在 detail 与 summary 完全相同的历史数据，那种情况下不该给出一个
 * 点开毫无变化的按钮——判据是"去掉空白后仍有增量"，而不是"字段非空"。
 */
function hasExpandableDetail(event: TimelineEvent): boolean {
  const detail = (event.detail ?? '').trim();
  if (!detail) return false;
  return detail !== (event.description ?? '').trim() && detail !== (event.title ?? '').trim();
}

/** 摘要为空但存在 detail 的历史条目：把 detail 当作常驻正文，不给折叠。 */
function isDetailStandalone(event: TimelineEvent): boolean {
  return Boolean(event.detail?.trim()) && !(event.description ?? '').trim() && !hasExpandableDetail(event);
}

function highlightsOf(event: TimelineEvent): string[] {
  return (event.highlights ?? []).filter(item => item.trim() !== '');
}

// 换版本时收起全部展开项：组件在版本之间复用（只有 group prop 变），
// 不清空的话新版本会带着上一个版本的展开态出现。
watch(() => props.group.id, () => {
  if (expandedIds.value.size) expandedIds.value = new Set();
});

/** 提交类型分布条：一眼看出这个版本是"修 bug 为主"还是"加功能为主"。 */
const typeBreakdown = computed(() => {
  const counts = new Map<TimelineEvent['type'], number>();
  props.group.events.forEach((event) => {
    counts.set(event.type, (counts.get(event.type) ?? 0) + 1);
  });
  return [...counts.entries()]
    .sort(([, left], [, right]) => right - left)
    .map(([type, count]) => ({
      type,
      label: commitTypeLabel(type),
      color: commitTypeColor(type),
      count,
      share: props.group.events.length ? count / props.group.events.length : 0,
    }));
});

async function copyText(text: string, key: string, el?: HTMLElement | null) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return;
  }
  copiedId.value = key;
  if (el) {
    el.classList.remove('micro-success');
    // 强制 reflow，保证连续复制时同一元素能再次播动画
    void el.offsetWidth;
    el.classList.add('micro-success');
    window.setTimeout(() => el.classList.remove('micro-success'), 480);
  }
  if (copyResetTimer !== undefined) window.clearTimeout(copyResetTimer);
  copyResetTimer = window.setTimeout(() => {
    copiedId.value = '';
    copyResetTimer = undefined;
  }, 1800);
}

function copySha(event: TimelineEvent, el?: HTMLElement | null) {
  if (!event.gitSha) return;
  void copyText(event.gitSha, `sha:${event.id}`, el);
}

function copyLink(el?: HTMLElement | null) {
  const url = new URL(window.location.href);
  url.searchParams.set('release', props.group.id);
  void copyText(url.toString(), 'link', el);
}

/**
 * 版本详情键盘导航：←/→ 在版本之间移动，与页脚的两个按钮同义。
 * 输入框/可编辑区内不拦截，避免和文本操作抢键。
 */
function handleKeydown(event: KeyboardEvent) {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target as HTMLElement | null;
  if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
  const group = event.key === 'ArrowLeft' ? props.previous : props.next;
  if (!group) return;
  event.preventDefault();
  emit('navigate', group);
}

onMounted(() => window.addEventListener('keydown', handleKeydown));
onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  if (copyResetTimer !== undefined) window.clearTimeout(copyResetTimer);
});
</script>

<template>
  <section class="release-detail" aria-labelledby="release-detail-title">
    <div class="release-detail__topbar">
      <button type="button" class="release-detail__back" data-cursor-label="返回" @click="emit('back')">
        <span aria-hidden="true">←</span> 返回版本列表
      </button>
      <span v-if="position && total" class="release-detail__position">
        第 {{ position }} / {{ total }} 个版本
      </span>
    </div>

    <header class="release-detail__header">
      <div class="release-detail__badges">
        <span class="release-detail__version">{{ group.version ?? '未发布' }}</span>
        <span class="release-detail__kind">{{ chronicleKindLabel(group.kind) }}</span>
        <time class="release-detail__date" :datetime="group.date">{{ formatDate(group.date) }}</time>
        <span class="release-detail__count">{{ group.commitCount }} commits</span>
        <button type="button" class="release-detail__copy" @click="copyLink($event.currentTarget as HTMLElement)">
          <Check v-if="copiedId === 'link'" :size="13" aria-hidden="true" />
          <Link2 v-else :size="13" aria-hidden="true" />
          {{ copiedId === 'link' ? '链接已复制' : '复制版本链接' }}
        </button>
      </div>
      <h1 id="release-detail-title" class="release-detail__title">{{ group.title }}</h1>
      <p v-if="group.summary" class="release-detail__summary">{{ group.summary }}</p>

      <!-- 类型分布条：把"这个版本改了什么"压成一条可直接读的比例带 -->
      <div v-if="hasEvents" class="release-detail__distribution" role="img" aria-label="提交类型分布">
        <span
          v-for="item in typeBreakdown"
          :key="item.type"
          class="release-detail__distribution-seg"
          :style="{ width: `${item.share * 100}%`, background: item.color }"
        ></span>
      </div>
      <ul v-if="hasEvents" class="release-detail__legend">
        <li v-for="item in typeBreakdown" :key="item.type">
          <i :style="{ background: item.color }" aria-hidden="true"></i>
          {{ item.label }}<small>{{ item.count }}</small>
        </li>
      </ul>
    </header>

    <div class="release-detail__commits">
      <h2 class="release-detail__commits-label">
        <span aria-hidden="true">$</span>
        git log {{ group.version ?? 'HEAD' }} --oneline
      </h2>
      <ol v-if="hasEvents" class="release-detail__commit-list">
        <li v-for="event in group.events" :key="event.id" class="release-detail__commit">
          <span class="release-detail__commit-type" :data-type="event.type">{{ typeLabel(event.type) }}</span>
          <div class="release-detail__commit-main">
            <p class="release-detail__commit-subject">{{ event.title }}</p>
            <p v-if="event.description && event.description !== event.title" class="release-detail__commit-desc">{{ event.description }}</p>

            <!-- 亮点：常驻的短句 chip 行，是归档长文的"摘要中的摘要" -->
            <ul v-if="highlightsOf(event).length" class="release-detail__highlights">
              <li v-for="(highlight, index) in highlightsOf(event)" :key="index">{{ highlight }}</li>
            </ul>

            <!-- 归档长文：默认收起。正文即 detail 的历史条目（无摘要）直接常驻展开 -->
            <p
              v-if="isDetailStandalone(event)"
              class="release-detail__commit-detail"
            >{{ event.detail }}</p>

            <template v-else-if="hasExpandableDetail(event)">
              <button
                type="button"
                class="release-detail__more"
                :aria-expanded="isExpanded(event.id)"
                :aria-controls="`commit-detail-${event.id}`"
                @click="toggleDetail(event.id)"
              >
                <span class="release-detail__more-caret" aria-hidden="true">{{ isExpanded(event.id) ? '▾' : '▸' }}</span>
                {{ isExpanded(event.id) ? '收起全文' : '展开全文' }}
              </button>
              <div class="release-detail__detail-wrap" :class="{ 'is-open': isExpanded(event.id) }">
                <p
                  :id="`commit-detail-${event.id}`"
                  class="release-detail__commit-detail"
                >{{ event.detail }}</p>
              </div>
            </template>
          </div>
          <div class="release-detail__commit-side">
            <time class="release-detail__commit-date" :datetime="event.date">{{ formatDate(event.date) }}</time>
            <button
              v-if="event.gitSha"
              type="button"
              class="release-detail__commit-sha"
              :class="{ 'is-copied': copiedId === `sha:${event.id}` }"
              :aria-label="`复制提交哈希 ${shortSha(event.gitSha)}`"
              @click="copySha(event, $event.currentTarget as HTMLElement)"
            >
              <Check v-if="copiedId === `sha:${event.id}`" :size="12" aria-hidden="true" />
              {{ copiedId === `sha:${event.id}` ? '已复制' : shortSha(event.gitSha) }}
            </button>
            <span v-else class="release-detail__commit-sha release-detail__commit-sha--empty">{{ shortSha(null) }}</span>
          </div>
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
    <p class="release-detail__hint">提示：可用 ← / → 键在版本之间切换</p>
  </section>
</template>

<style scoped>
.release-detail { position: relative; z-index: 1; width: min(880px, 100%); margin: 0 auto; color: var(--text-main); }

.release-detail__topbar { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 26px; }

.release-detail__back {
  display: inline-flex; align-items: center; gap: 8px;
  padding: 6px 0;
  border: 0; background: transparent; cursor: pointer;
  color: var(--text-muted); font: 600 .78rem/1 var(--font-family-mono);
  transition: color .2s ease;
}
.release-detail__back:hover, .release-detail__back:focus-visible { color: var(--color-primary); }

.release-detail__position { color: var(--text-muted); font: 600 .7rem/1 var(--font-family-mono); letter-spacing: .06em; }

.release-detail__header { margin-bottom: 34px; }
.release-detail__badges { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 16px; font-family: var(--font-family-mono); }
.release-detail__version { padding: 5px 14px; border: 1px solid color-mix(in srgb, var(--color-primary) 45%, transparent); border-radius: 999px; background: color-mix(in srgb, var(--color-primary) 10%, transparent); color: var(--color-primary); font-size: .92rem; font-weight: 700; letter-spacing: .02em; }
.release-detail__kind { font-size: .66rem; font-weight: 700; letter-spacing: .12em; color: var(--text-muted); }
.release-detail__date, .release-detail__count { font-size: .74rem; color: var(--text-muted); }
.release-detail__copy {
  display: inline-flex; align-items: center; gap: 6px;
  margin-left: auto; min-height: 30px; padding: 0 12px;
  border: 1px solid var(--surface-card-border, var(--border-glass)); border-radius: 999px;
  background: transparent; color: var(--text-muted); cursor: pointer;
  font: 600 .7rem/1 var(--font-family-mono);
  scale: 1;
  transition: color .2s ease, border-color .2s ease, scale var(--press-out) var(--ease-spring);
}
.release-detail__copy:hover { color: var(--color-primary); border-color: var(--color-primary); }
.release-detail__copy:active {
  scale: var(--press-sink);
  transition-duration: var(--press-in);
  transition-timing-function: var(--ease-standard);
}
.release-detail__title { margin: 0 0 14px; font: 600 clamp(1.5rem, 3.4vw, 2.5rem)/1.2 var(--font-family-display-serif); letter-spacing: -.02em; }
.release-detail__summary { max-width: 68ch; margin: 0; color: var(--text-muted); font-size: .94rem; line-height: 1.75; }

.release-detail__distribution { display: flex; gap: 2px; height: 6px; margin-top: 22px; border-radius: 999px; overflow: hidden; background: color-mix(in srgb, var(--text-main) 8%, transparent); }
.release-detail__distribution-seg {
  display: block;
  min-width: 3px;
  border-radius: 999px;
  transform-origin: left center;
  animation: dist-grow 0.42s var(--ease-out-expo) both;
}
@keyframes dist-grow {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}
.release-detail__distribution-seg:nth-child(2) { animation-delay: 0.04s; }
.release-detail__distribution-seg:nth-child(3) { animation-delay: 0.08s; }
.release-detail__distribution-seg:nth-child(4) { animation-delay: 0.12s; }
.release-detail__distribution-seg:nth-child(n+5) { animation-delay: 0.16s; }

.release-detail__legend { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 12px 0 0; padding: 0; list-style: none; }
.release-detail__legend li { display: inline-flex; align-items: center; gap: 6px; color: var(--text-muted); font: 600 .68rem/1 var(--font-family-mono); }
.release-detail__legend i { width: 7px; height: 7px; border-radius: 50%; }
.release-detail__legend small { font-size: .66rem; opacity: .8; }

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
.release-detail__commit:hover { background: color-mix(in srgb, var(--text-main) 3%, transparent); }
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
  .release-detail__distribution-seg { animation: none; }
  .release-detail__detail-wrap { transition: none; }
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

/* 亮点 chip：归档 digest。用 mono 小字 + 极淡底，不与标题抢层级 */
.release-detail__highlights {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 9px 0 0;
  padding: 0;
  list-style: none;
}
.release-detail__highlights li {
  padding: 2px 9px;
  border: 1px solid var(--surface-card-border, var(--border-glass));
  border-radius: 999px;
  background: color-mix(in srgb, var(--text-main) 4%, transparent);
  color: var(--text-muted);
  font: 600 .68rem/1.7 var(--font-family-mono);
}

.release-detail__more {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 9px;
  padding: 2px 0;
  border: 0;
  background: transparent;
  color: var(--color-primary);
  cursor: pointer;
  font: 600 .7rem/1.6 var(--font-family-mono);
  letter-spacing: .04em;
}
.release-detail__more:hover { text-decoration: underline; text-underline-offset: 3px; }
.release-detail__more:focus-visible { outline: 2px solid color-mix(in srgb, var(--color-primary) 72%, white); outline-offset: 2px; border-radius: 4px; }
.release-detail__more-caret { font-size: .8em; }

/* 展开后的归档长文：左侧一道发丝线把它与摘要区分开，行高按长文调宽 */
.release-detail__detail-wrap {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.32s var(--ease-out-expo);
}
.release-detail__detail-wrap.is-open {
  grid-template-rows: 1fr;
}
.release-detail__detail-wrap > .release-detail__commit-detail {
  overflow: hidden;
  min-height: 0;
}
.release-detail__commit-detail {
  margin: 8px 0 0;
  padding-left: 11px;
  border-left: 2px solid color-mix(in srgb, var(--text-main) 14%, transparent);
  color: color-mix(in srgb, var(--text-main) 82%, transparent);
  font-size: .82rem;
  line-height: 1.78;
}

.release-detail__commit-side { display: flex; flex-direction: column; align-items: flex-end; gap: 5px; flex-shrink: 0; align-self: center; }
.release-detail__commit-date { color: var(--text-muted); font: 600 .66rem/1 var(--font-family-mono); letter-spacing: .04em; }
/* 提交哈希从纯展示改为可点复制：这是详情页里最常被带走的一小段文本 */
.release-detail__commit-sha {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 2px 7px; border: 1px solid transparent; border-radius: 5px;
  background: transparent; color: var(--text-muted);
  cursor: pointer; font: 600 .68rem/1 var(--font-family-mono); letter-spacing: .04em;
  scale: 1;
  transition: color .2s ease, border-color .2s ease, background-color .2s ease, scale var(--press-out) var(--ease-spring);
}
.release-detail__commit-sha:hover { color: var(--color-primary); border-color: color-mix(in srgb, var(--color-primary) 45%, transparent); }
.release-detail__commit-sha:active {
  scale: var(--press-sink);
  transition-duration: var(--press-in);
  transition-timing-function: var(--ease-standard);
}
.release-detail__commit-sha.is-copied { color: var(--color-mint); border-color: color-mix(in srgb, var(--color-mint) 45%, transparent); }
.release-detail__commit-sha--empty { cursor: default; }

.release-detail__nav { display: flex; justify-content: space-between; gap: 14px; margin-top: 8px; padding-top: 22px; border-top: 1px solid color-mix(in srgb, var(--text-main) 10%, transparent); }
.release-detail__nav-btn {
  display: inline-flex; flex-direction: column; gap: 4px;
  max-width: 46%; padding: 12px 16px;
  border: 1px solid var(--surface-card-border, var(--border-glass));
  border-radius: 12px;
  background: transparent; cursor: pointer;
  color: var(--text-main); text-align: left;
  scale: 1;
  transition: border-color .22s ease, transform .2s var(--ease-spring), scale var(--press-out) var(--ease-spring);
}
.release-detail__nav-btn--next { margin-left: auto; text-align: right; }
.release-detail__nav-btn:not(:disabled):hover { border-color: color-mix(in srgb, var(--color-primary) 55%, transparent); transform: translateY(-2px); }
.release-detail__nav-btn:not(:disabled):active {
  scale: var(--press-sink-soft);
  transition-duration: var(--press-in);
  transition-timing-function: var(--ease-standard);
}
.release-detail__nav-btn:disabled { opacity: .38; cursor: default; }
.release-detail__nav-btn:focus-visible { outline: 2px solid color-mix(in srgb, var(--color-primary) 72%, white); outline-offset: 3px; }
.release-detail__nav-label { display: flex; flex-direction: column; gap: 2px; font-size: .86rem; font-weight: 600; }
.release-detail__nav-label small { font: 600 .6rem/1 var(--font-family-mono); letter-spacing: .1em; text-transform: uppercase; color: var(--text-muted); }

.release-detail__hint { margin: 14px 0 0; color: var(--text-muted); font: .66rem/1.5 var(--font-family-mono); text-align: center; }

@media (max-width: 640px) {
  .release-detail__topbar { gap: 10px; margin-bottom: 18px; }
  .release-detail__position { font-size: .64rem; }
  /* 触控目标：返回与哈希复制都提到 40px 以上 */
  .release-detail__back { min-height: 40px; }
  .release-detail__copy { margin-left: 0; min-height: 40px; }
  .release-detail__title { font-size: clamp(1.35rem, 6.6vw, 1.8rem); }
  .release-detail__summary { font-size: .88rem; line-height: 1.68; }
  .release-detail__legend { gap: 6px 12px; }
  .release-detail__commits-label { font-size: .68rem; padding: 9px 12px; }
  /* 提交行改为两行网格：徽章 + 日期/哈希在上，说明文字占满下方整行。
     原来徽章固定 74px 挤在左侧、正文只剩 200px 宽，中文一行不到十个字。 */
  .release-detail__commit { flex-wrap: wrap; gap: 6px 10px; padding: 12px 12px 13px; }
  .release-detail__commit-type { min-width: 62px; font-size: .58rem; padding: 3px 6px; }
  .release-detail__commit-main { flex: 1 1 100%; order: 3; }
  .release-detail__commit-subject { font-size: .88rem; }
  .release-detail__commit-side { order: 2; flex-direction: row; align-items: center; gap: 10px; margin-left: auto; }
  .release-detail__commit-sha { min-height: 40px; padding: 4px 10px; }
  .release-detail__nav { flex-direction: column; }
  .release-detail__nav-btn, .release-detail__nav-btn--next { max-width: 100%; width: 100%; min-height: 56px; }
  .release-detail__hint { display: none; }
}
</style>
