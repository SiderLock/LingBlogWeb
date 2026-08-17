<script setup lang="ts">
import AppIcon from '../common/AppIcon.vue';
import type { TimelineEvent } from '../../types/models';
import type { TimelineMonth } from '../../utils/timeline';

defineProps<{
  event: TimelineEvent;
  month: TimelineMonth;
  previous: TimelineEvent | null;
  next: TimelineEvent | null;
}>();

const emit = defineEmits<{
  back: [];
  select: [event: TimelineEvent];
}>();

const typeLabels: Record<TimelineEvent['type'], string> = { milestone: '里程碑', feature: '功能', update: '更新', launch: '发布', optimization: '优化', fix: '修复', refactor: '重构', perf: '性能' };
</script>

<template>
  <article class="timeline-event-detail" aria-labelledby="timeline-detail-title">
    <button type="button" class="timeline-event-detail__back" @click="emit('back')"><AppIcon name="arrow-left" :size="16" /> 返回 {{ month.label }}</button>
    <div class="timeline-event-detail__layout">
      <aside class="timeline-event-detail__rail">
        <span class="timeline-event-detail__rail-label">MONTH / {{ month.key }}</span>
        <span class="timeline-event-detail__rail-line" aria-hidden="true"></span>
        <span class="timeline-event-detail__rail-count">{{ month.eventCount }} entries</span>
      </aside>
      <div class="timeline-event-detail__content">
        <div class="timeline-event-detail__meta"><time :datetime="event.date">{{ event.date }}</time><span>{{ typeLabels[event.type] }}</span><span>#{{ event.id }}</span></div>
        <h1 id="timeline-detail-title" tabindex="-1">{{ event.title }}</h1>
        <p class="timeline-event-detail__description">{{ event.description || '这条记录没有附加说明。' }}</p>
        <div class="timeline-event-detail__divider" aria-hidden="true"></div>
        <nav class="timeline-event-detail__neighbors" aria-label="相邻编年史记录">
          <button v-if="previous" type="button" @click="emit('select', previous)"><span>上一条记录</span><strong>{{ previous.title }}</strong><AppIcon name="arrow-left" :size="15" /></button>
          <span v-else class="timeline-event-detail__empty">已到最早记录</span>
          <button v-if="next" type="button" class="is-next" @click="emit('select', next)"><span>下一条记录</span><strong>{{ next.title }}</strong><AppIcon name="arrow-right" :size="15" /></button>
          <span v-else class="timeline-event-detail__empty">已到最新记录</span>
        </nav>
      </div>
    </div>
  </article>
</template>

<style scoped>
.timeline-event-detail { width: min(1080px, 100%); margin: 0 auto; padding: clamp(20px, 5vw, 58px) 0 80px; }
.timeline-event-detail__back { display: inline-flex; align-items: center; gap: 7px; min-height: 42px; margin-bottom: clamp(32px, 7vw, 90px); padding: 0 13px 0 9px; border: 1px solid var(--surface-card-border); border-radius: 999px; color: var(--text-muted); background: var(--surface-card-bg); cursor: pointer; font: inherit; }
.timeline-event-detail__back:hover, .timeline-event-detail__back:focus-visible { color: var(--text-main); border-color: var(--accent); }
.timeline-event-detail__back:focus-visible, .timeline-event-detail__neighbors button:focus-visible { outline: 2px solid color-mix(in srgb, var(--accent) 72%, white); outline-offset: 3px; }
.timeline-event-detail__layout { display: grid; grid-template-columns: 220px minmax(0, 700px); gap: clamp(30px, 7vw, 90px); }
.timeline-event-detail__rail { display: flex; flex-direction: column; gap: 18px; color: var(--text-muted); font-size: .68rem; letter-spacing: .12em; }
.timeline-event-detail__rail-label { color: var(--accent); }
.timeline-event-detail__rail-line { width: 1px; height: 130px; background: linear-gradient(var(--accent), transparent); }
.timeline-event-detail__rail-count { letter-spacing: .04em; }
.timeline-event-detail__content { max-width: 700px; }
.timeline-event-detail__meta { display: flex; flex-wrap: wrap; gap: 10px 18px; color: var(--text-muted); font-size: .72rem; }
.timeline-event-detail__meta span:last-child { color: var(--accent); }
.timeline-event-detail h1 { margin: 18px 0 25px; color: var(--text-main); font-family: Georgia, var(--font-family-display-serif), serif; font-size: clamp(2.6rem, 7vw, 6.2rem); font-weight: 500; letter-spacing: -.06em; line-height: .98; }
.timeline-event-detail__description { max-width: 54em; margin: 0; color: var(--text-muted); font-size: 1rem; line-height: 1.9; }
.timeline-event-detail__divider { width: min(100%, 540px); height: 1px; margin: 50px 0 30px; background: linear-gradient(90deg, var(--accent), var(--surface-card-border), transparent); }
.timeline-event-detail__neighbors { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.timeline-event-detail__neighbors button { position: relative; display: grid; min-height: 100px; gap: 8px; padding: 15px; border: 1px solid var(--surface-card-border); border-radius: 14px; color: var(--text-main); background: var(--surface-card-bg); text-align: left; cursor: pointer; font: inherit; }
.timeline-event-detail__neighbors button:hover { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 7%, var(--surface-card-bg)); }
.timeline-event-detail__neighbors button.is-next { text-align: right; }
.timeline-event-detail__neighbors button span { color: var(--accent); font-size: .68rem; }
.timeline-event-detail__neighbors button strong { overflow: hidden; font-family: Georgia, serif; font-size: .98rem; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.timeline-event-detail__neighbors button svg { position: absolute; top: 15px; left: 15px; color: var(--text-muted); }
.timeline-event-detail__neighbors button.is-next svg { right: 15px; left: auto; }
.timeline-event-detail__empty { display: grid; min-height: 100px; place-items: center; color: var(--text-muted); font-size: .72rem; }
@media (max-width: 1023px) { .timeline-event-detail__layout { grid-template-columns: 1fr; gap: 26px; } .timeline-event-detail__rail { flex-direction: row; align-items: center; } .timeline-event-detail__rail-line { width: 80px; height: 1px; background: linear-gradient(90deg, var(--accent), transparent); } }
@media (max-width: 768px) { .timeline-event-detail { padding-top: 8px; } .timeline-event-detail__neighbors { grid-template-columns: 1fr; } .timeline-event-detail__neighbors button.is-next { text-align: left; } .timeline-event-detail__neighbors button.is-next svg { right: auto; left: 15px; } }
</style>
