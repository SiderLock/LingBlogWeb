<script setup lang="ts">
import PoemLead from '../common/PoemLead.vue';
import AppIcon from '../common/AppIcon.vue';
import type { TimelineEvent } from '../../types/models';
import type { ResolvedPageCopy } from '../../utils/pageCopy';

defineProps<{
  copy: ResolvedPageCopy['chronicle'];
  years: readonly number[];
  eventCount: number;
  latestEvent: TimelineEvent | null;
}>();

const emit = defineEmits<{ open: [] }>();
</script>

<template>
  <section class="archive-cover" aria-labelledby="archive-cover-title">
    <div class="archive-cover__grain" aria-hidden="true"></div>
    <div class="archive-cover__aside">
      <span class="archive-cover__stamp"><AppIcon name="archive" :size="16" aria-hidden="true" /> ARCHIVE 01</span>
      <span class="archive-cover__rule" aria-hidden="true"></span>
      <span class="archive-cover__aside-note">A living record</span>
    </div>

    <div class="archive-cover__body">
      <span class="archive-cover__entry-string" aria-hidden="true"></span>
      <p class="archive-cover__eyebrow">{{ copy.coverEyebrow }}</p>
      <h1 id="archive-cover-title">{{ copy.coverTitle }}</h1>
      <PoemLead :text="copy.coverIntro" variant="chronicle" class="archive-cover__intro" />

      <div v-if="eventCount" class="archive-cover__stats" aria-label="编年史统计">
        <div class="archive-cover__stat">
          <strong>{{ years.length || '—' }}</strong>
          <span>年份</span>
        </div>
        <div class="archive-cover__stat">
          <strong>{{ eventCount }}</strong>
          <span>条记录</span>
        </div>
        <div class="archive-cover__stat archive-cover__stat--latest">
          <strong>{{ latestEvent?.date.slice(0, 7) || '—' }}</strong>
          <span>最近记录</span>
        </div>
      </div>

      <p v-else class="archive-cover__empty">这里还没有记录。<br />当第一段经历抵达，它会从这根琴弦开始。</p>

      <button v-if="eventCount" type="button" class="archive-cover__open" @click="emit('open')">
        <span>{{ copy.openLabel }}</span>
        <span class="archive-cover__open-icon" aria-hidden="true"><AppIcon name="arrow-right" :size="18" /></span>
      </button>
      <p class="archive-cover__hint"><kbd>Enter</kbd> 拨开琴弦，查看每月的回声</p>
    </div>

    <div class="archive-cover__recent" aria-label="最近事件">
      <span class="archive-cover__recent-label">LATEST ENTRY</span>
      <strong>{{ latestEvent?.title || '尚无记录' }}</strong>
      <span>{{ latestEvent?.date || '等待第一条记录' }}</span>
    </div>
  </section>
</template>

<style scoped>
.archive-cover {
  position: relative;
  display: grid;
  grid-template-columns: minmax(130px, .28fr) minmax(0, 1fr) minmax(170px, .34fr);
  gap: clamp(24px, 5vw, 84px);
  width: min(1080px, 100%);
  min-height: min(670px, calc(100dvh - 132px));
  margin: 0 auto;
  padding: clamp(30px, 6vw, 76px) clamp(24px, 6vw, 78px);
  overflow: hidden;
  border: 1px solid var(--surface-card-border);
  border-radius: 32px;
  background:
    linear-gradient(138deg, color-mix(in srgb, var(--surface-card-bg-strong) 88%, transparent), color-mix(in srgb, var(--bg-base) 86%, transparent)),
    radial-gradient(circle at 80% 12%, color-mix(in srgb, var(--accent) 16%, transparent), transparent 34%);
  box-shadow: var(--shadow-glass), inset 0 1px 0 color-mix(in srgb, white 45%, transparent);
}
.archive-cover__grain { position: absolute; inset: 0; pointer-events: none; opacity: .17; background-image: repeating-linear-gradient(112deg, transparent 0 18px, color-mix(in srgb, var(--text-main) 6%, transparent) 19px 20px); mix-blend-mode: multiply; }
.archive-cover__aside, .archive-cover__recent, .archive-cover__body { position: relative; z-index: 1; }
.archive-cover__aside { display: flex; flex-direction: column; align-items: flex-start; gap: 17px; color: var(--text-muted); font-family: var(--font-family-ui); font-size: .68rem; letter-spacing: .13em; text-transform: uppercase; }
.archive-cover__stamp { display: inline-flex; align-items: center; gap: 8px; color: var(--accent); }
.archive-cover__rule { width: 1px; height: 104px; background: linear-gradient(var(--accent), transparent); opacity: .72; }
.archive-cover__aside-note { writing-mode: vertical-rl; opacity: .68; }
.archive-cover__body { align-self: center; max-width: 580px; }
.archive-cover__entry-string { display: block; width: min(440px, 86%); height: 1px; margin: 0 0 24px; background: linear-gradient(90deg, var(--accent), color-mix(in srgb, var(--accent) 18%, transparent), transparent); box-shadow: 0 0 12px color-mix(in srgb, var(--accent) 20%, transparent); transform-origin: left; }
.archive-cover__eyebrow { margin: 0 0 18px; color: var(--accent); font-family: var(--font-family-ui); font-size: .72rem; letter-spacing: .16em; text-transform: uppercase; }
.archive-cover h1 { max-width: 10ch; margin: 0; color: var(--text-main); font-family: Georgia, var(--font-family-display-serif), serif; font-size: clamp(3rem, 7vw, 6.4rem); font-weight: 500; letter-spacing: -.055em; line-height: .94; }
.archive-cover__intro { max-width: 34em; margin: 28px 0 0; color: var(--text-muted); font-size: 1rem; line-height: 1.8; }
.archive-cover__stats { display: flex; gap: clamp(22px, 4vw, 54px); margin: 38px 0 32px; }
.archive-cover__stat { display: grid; gap: 4px; min-width: 58px; }
.archive-cover__stat strong { color: var(--text-main); font-family: Georgia, serif; font-size: 1.35rem; font-weight: 500; }
.archive-cover__stat span { color: var(--text-muted); font-size: .68rem; letter-spacing: .1em; }
.archive-cover__open { display: inline-flex; align-items: center; gap: 14px; min-height: 48px; padding: 7px 8px 7px 18px; border: 1px solid color-mix(in srgb, var(--accent) 58%, var(--surface-card-border)); border-radius: 999px; color: var(--text-main); background: color-mix(in srgb, var(--accent) 13%, transparent); cursor: pointer; font: inherit; transition: gap .28s var(--ease-out-expo), background-color .28s var(--ease-standard), transform .28s var(--ease-standard); }
.archive-cover__open:hover, .archive-cover__open:focus-visible { gap: 20px; background: color-mix(in srgb, var(--accent) 22%, transparent); transform: translateY(-2px); }
.archive-cover__open:focus-visible { outline: 2px solid color-mix(in srgb, var(--accent) 75%, white); outline-offset: 4px; }
.archive-cover__open-icon { display: grid; width: 34px; height: 34px; place-items: center; border-radius: 50%; color: var(--bg-base); background: var(--accent); }
.archive-cover__hint { margin: 16px 0 0; color: var(--text-muted); font-size: .72rem; }
.archive-cover__empty { margin: 30px 0 0; color: var(--text-muted); font-size: .86rem; line-height: 1.8; }
.archive-cover__hint kbd { padding: 2px 5px; border: 1px solid var(--surface-card-border); border-radius: 4px; font-family: var(--font-family-ui); }
.archive-cover__recent { align-self: end; display: grid; gap: 9px; padding-bottom: 10px; border-bottom: 1px solid var(--surface-card-border); }
.archive-cover__recent-label { color: var(--accent); font-size: .62rem; letter-spacing: .15em; }
.archive-cover__recent strong { color: var(--text-main); font-family: Georgia, serif; font-size: 1.1rem; font-weight: 500; line-height: 1.35; }
.archive-cover__recent span:last-child { color: var(--text-muted); font-size: .72rem; }

@media (max-width: 820px) {
  .archive-cover { grid-template-columns: 1fr; gap: 30px; min-height: 0; padding: 30px 24px 34px; border-radius: 24px; }
  .archive-cover__aside { flex-direction: row; align-items: center; }
  .archive-cover__rule { width: 42px; height: 1px; background: linear-gradient(90deg, var(--accent), transparent); }
  .archive-cover__aside-note { writing-mode: initial; }
  .archive-cover__body { width: 100%; }
  .archive-cover h1 { font-size: clamp(3rem, 16vw, 5rem); }
  .archive-cover__recent { align-self: initial; }
}
@media (prefers-reduced-motion: reduce) {
  .archive-cover__open { transition: none; }
}
</style>
