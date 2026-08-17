<script setup lang="ts">
import AppIcon from '../common/AppIcon.vue';
import type { TimelineEvent } from '../../types/models';

const props = defineProps<{
  event: TimelineEvent;
  index: number;
  isLifting?: boolean;
  isCompressing?: boolean;
}>();

const emit = defineEmits<{ select: [event: TimelineEvent] }>();

const TYPE_LABELS: Record<TimelineEvent['type'], string> = {
  milestone: '里程碑', feature: '功能', update: '更新', launch: '发布', optimization: '优化', fix: '修复', refactor: '重构', perf: '性能',
};
const TYPE_COLORS: Record<TimelineEvent['type'], string> = {
  milestone: '#c98944', feature: '#6d8f87', update: '#8c7c9f', launch: '#b56f5f', optimization: '#b78a48', fix: '#b66b67', refactor: '#8d788f', perf: '#608c8a',
};
const typeLabel = (type: TimelineEvent['type']) => TYPE_LABELS[type];
const typeColor = (type: TimelineEvent['type']) => TYPE_COLORS[type];
const dateLabel = (date: string) => date.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$2.$3');
</script>

<template>
  <button
    :id="`timeline-card-${props.event.id}`"
    type="button"
    class="timeline-event-card"
    :class="{ 'timeline-event-card--lifting': props.isLifting, 'timeline-event-card--compressing': props.isCompressing && !props.isLifting }"
    :style="{ '--event-color': typeColor(event.type) }"
    :aria-label="`查看 ${event.date} ${event.title}`"
    @click="emit('select', event)"
  >
    <span class="timeline-event-card__index">{{ String(index + 1).padStart(2, '0') }}</span>
    <span class="timeline-event-card__main">
      <span class="timeline-event-card__meta">
        <span class="timeline-event-card__type"><i aria-hidden="true"></i>{{ typeLabel(event.type) }}</span>
        <time :datetime="event.date">{{ dateLabel(event.date) }}</time>
      </span>
      <strong>{{ event.title }}</strong>
      <span v-if="event.description" class="timeline-event-card__description">{{ event.description }}</span>
    </span>
    <AppIcon name="arrow-right" :size="17" class="timeline-event-card__arrow" aria-hidden="true" />
  </button>
</template>

<style scoped>
.timeline-event-card { position: relative; display: grid; grid-template-columns: 30px minmax(0, 1fr) 24px; gap: 12px; width: 100%; padding: 15px 14px 15px 12px; border: 1px solid var(--surface-card-border); border-radius: 14px; color: var(--text-main); background: color-mix(in srgb, var(--surface-card-bg) 68%, transparent); text-align: left; cursor: pointer; transition: border-color .28s var(--ease-standard), background-color .28s var(--ease-standard), transform .28s var(--ease-out-expo), box-shadow .28s var(--ease-standard); }
.timeline-event-card::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 2px; border-radius: 14px 0 0 14px; background: var(--event-color); opacity: .78; }
.timeline-event-card:hover, .timeline-event-card:focus-visible { border-color: color-mix(in srgb, var(--event-color) 65%, var(--surface-card-border)); background: color-mix(in srgb, var(--event-color) 9%, var(--surface-card-bg)); box-shadow: 0 13px 30px color-mix(in srgb, var(--event-color) 12%, transparent); transform: translateY(-3px); }
.timeline-event-card--lifting { z-index: 3; border-color: color-mix(in srgb, var(--event-color) 80%, var(--surface-card-border)); box-shadow: 0 22px 46px color-mix(in srgb, var(--event-color) 24%, transparent); transform: translateY(-10px) scale(1.025); }
.timeline-event-card--compressing { opacity: .72; transform: translateY(2px) scale(.988); }
.timeline-event-card:focus-visible { outline: 2px solid color-mix(in srgb, var(--event-color) 72%, white); outline-offset: 3px; }
.timeline-event-card__index { padding-top: 3px; color: var(--text-muted); font-family: Georgia, serif; font-size: .72rem; }
.timeline-event-card__main { display: grid; min-width: 0; gap: 6px; }
.timeline-event-card__meta { display: flex; align-items: center; gap: 10px; color: var(--text-muted); font-size: .66rem; }
.timeline-event-card__type { display: inline-flex; align-items: center; gap: 5px; color: var(--event-color); }
.timeline-event-card__type i { display: block; width: 5px; height: 5px; border-radius: 50%; background: var(--event-color); }
.timeline-event-card strong { overflow: hidden; font-family: Georgia, var(--font-family-display-serif), serif; font-size: 1.05rem; font-weight: 500; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
.timeline-event-card__description { display: -webkit-box; overflow: hidden; color: var(--text-muted); font-size: .76rem; line-height: 1.55; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.timeline-event-card__arrow { align-self: center; color: var(--text-muted); transition: transform .28s var(--ease-out-expo), color .28s var(--ease-standard); }
.timeline-event-card:hover .timeline-event-card__arrow, .timeline-event-card:focus-visible .timeline-event-card__arrow { color: var(--event-color); transform: translateX(4px); }
@media (prefers-reduced-motion: reduce) { .timeline-event-card, .timeline-event-card__arrow { transition: none; } .timeline-event-card--lifting, .timeline-event-card--compressing { transform: none; } }
</style>
