<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import { Repeat2 } from '@lucide/vue';
import PoemLead from '../common/PoemLead.vue';
import { useMotionLifecycle } from '../../composables/useMotionLifecycle';
import { useTopbarStore } from '../../stores/topbar';
import { TOPBAR_MESSAGE_TIMING, type TopbarMessageContext } from '../../utils/topbarMessage';

const props = defineProps<{ context: TopbarMessageContext; welcome: string; active: boolean }>();
const topbar = useTopbarStore();
const lifecycle = useMotionLifecycle();
lifecycle.start();
const poem = ref<InstanceType<typeof PoemLead> | null>(null);
const message = ref<'poem' | 'welcome'>('poem');
const hovered = ref(false);
const focused = ref(false);
const announcement = ref('');
const canPlay = computed(() => props.active && props.context.ready && lifecycle.documentVisible.value && !lifecycle.reducedMotion.value);
const canRunTimers = computed(() => props.active && props.context.ready && lifecycle.documentVisible.value && !hovered.value && !focused.value);
const switchLabel = computed(() => '当前位置：' + props.context.location + '。' + (!props.context.poem.trim() ? props.welcome : message.value === 'poem' ? props.context.poem + '。点击显示欢迎标语' : props.welcome + '。点击显示当前导语'));
let cycleTimer: ReturnType<typeof setTimeout> | undefined;
let replayTimer: ReturnType<typeof setTimeout> | undefined;

function clearTimers() {
  clearTimeout(cycleTimer);
  clearTimeout(replayTimer);
  cycleTimer = undefined;
  replayTimer = undefined;
}

function replayPoem() {
  if (canPlay.value && message.value === 'poem') poem.value?.play();
}

function armReplay() {
  clearTimeout(replayTimer);
  replayTimer = undefined;
  if (!canRunTimers.value || !canPlay.value || message.value !== 'poem') return;
  replayTimer = setTimeout(() => {
    if (canRunTimers.value) replayPoem();
    armReplay();
  }, TOPBAR_MESSAGE_TIMING.replay);
}

function armTimers() {
  clearTimers();
  armReplay();
  if (!canRunTimers.value || !topbar.autoplay || !props.context.poem.trim()) return;
  cycleTimer = setTimeout(() => setMessage(message.value === 'poem' ? 'welcome' : 'poem'), TOPBAR_MESSAGE_TIMING[message.value]);
}

function setMessage(next: 'poem' | 'welcome', manual = false) {
  message.value = next;
  if (manual) {
    topbar.autoplay = false;
    announcement.value = next === 'poem' ? props.context.poem : props.welcome;
  }
  if (next === 'poem') void nextTick(replayPoem);
}

function flipMessage() {
  setMessage(message.value === 'poem' ? 'welcome' : 'poem', true);
}

function toggleCycle() {
  topbar.autoplay = !topbar.autoplay;
  announcement.value = topbar.autoplay ? '已开启标语轮播' : '已暂停标语轮播';
}

function pointerEnter(event: PointerEvent) {
  if (event.pointerType === 'mouse') hovered.value = true;
}

function focusLeft(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) focused.value = false;
}

watch(() => [props.context.identity, props.context.poem, props.context.highlight], () => {
  message.value = props.context.poem.trim() ? 'poem' : 'welcome';
  announcement.value = '';
  void nextTick(() => { replayPoem(); armTimers(); });
}, { immediate: true, flush: 'post' });
watch([() => props.context.ready, () => props.active], ([ready, active]) => {
  if (ready && active) void nextTick(replayPoem);
}, { flush: 'post' });
watch([canRunTimers, () => topbar.autoplay, message, lifecycle.reducedMotion], armTimers, { flush: 'post' });
onUnmounted(clearTimers);
</script>

<template>
  <div class="topbar-message" @pointerenter="pointerEnter" @pointerleave="hovered = false" @keydown="focused = true" @pointerdown="focused = false" @focusin="focused = ($event.target as HTMLElement).matches(':focus-visible')" @focusout="focusLeft">
    <button
      type="button"
      class="topbar-message__cycle"
      :class="{ 'is-active': topbar.autoplay }"
      :aria-pressed="topbar.autoplay"
      :disabled="!context.poem.trim()"
      :aria-label="topbar.autoplay ? '暂停标语轮播' : '开启标语轮播'"
      :title="topbar.autoplay ? '暂停轮播；导语仍每 15 秒重播' : '开启轮播：导语 8 秒，欢迎标语 5 秒'"
      @click="toggleCycle"
    ><Repeat2 v-if="topbar.autoplay" :size="15" aria-hidden="true" /><span v-else aria-hidden="true">✦</span></button>
    <button
      type="button"
      class="site-topbar__brand"
      :disabled="!context.poem.trim()"
      :aria-label="switchLabel"
      :title="context.location + ' · 点击切换欢迎标语与导语'"
      data-cursor-label="切换"
      @click="flipMessage"
    >
      <span class="poem-context">
        <span class="poem-context__main" :data-message="message">
          <span class="poem-context__pane poem-context__poem" :aria-hidden="message !== 'poem'">
            <PoemLead :key="context.identity + ':' + context.poem" ref="poem" :text="context.poem" :highlight="context.highlight" :variant="context.variant" :auto="false" inline />
          </span>
          <span class="poem-context__pane poem-context__welcome" :aria-hidden="message !== 'welcome'">{{ welcome }}</span>
        </span>
        <span class="poem-context__location">
          <span class="poem-context__breadcrumb" :title="context.location">{{ context.location }}</span>
          <span class="poem-context__count">{{ context.marker }}</span>
        </span>
      </span>
    </button>
    <span class="topbar-message__announcement" role="status" aria-live="polite">{{ announcement }}</span>
  </div>
</template>

<style scoped>
.topbar-message { display: flex; align-items: center; min-width: 0; gap: 3px; }
.site-topbar__brand, .topbar-message__cycle { min-height: 44px; padding: 0; border: 0; background: transparent; color: var(--text-main); cursor: pointer; font: inherit; }
.topbar-message__cycle { display: grid; place-content: center; flex: 0 0 28px; min-width: 28px; color: var(--accent); border-radius: 6px; font-family: Georgia, serif; }
.topbar-message__cycle.is-active { background: color-mix(in srgb, var(--accent) 10%, transparent); }
.topbar-message__cycle:disabled { opacity: .5; cursor: default; }
.site-topbar__brand { display: flex; flex: 1 1 auto; min-width: 0; text-align: left; }
.site-topbar__brand:active { scale: var(--press-sink); }
.site-topbar__brand:disabled { cursor: default; }
.poem-context { display: grid; align-content: center; gap: 4px; width: 220px; max-width: 100%; min-width: 0; }
.poem-context__main { display: grid; grid-template-columns: minmax(0, 1fr); align-items: center; min-width: 0; }
.poem-context__pane { display: block; grid-area: 1 / 1; min-width: 0; opacity: 0; visibility: hidden; translate: 0 4px; transition: opacity .24s ease, translate .3s var(--ease-out-expo), visibility 0s .24s; }
.poem-context__welcome { overflow: hidden; text-overflow: ellipsis; font-size: 16px; font-weight: 500; line-height: 1.45; white-space: nowrap; }
.poem-context__main[data-message='poem'] .poem-context__poem,
.poem-context__main[data-message='welcome'] .poem-context__welcome { opacity: 1; visibility: visible; translate: 0 0; transition-delay: 0s; }
.poem-context :deep(.poem-lead) { display: block; margin: 0; font-size: 19px; font-weight: 500; letter-spacing: .12em; line-height: 1.25; text-align: left; }
.poem-context :deep(.poem-text) { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.poem-context :deep(.poem-string), .poem-context :deep(.poem-sea) { bottom: -2px; }
.poem-context__location { display: flex; align-items: center; justify-content: space-between; gap: 24px; min-width: 0; color: var(--text-muted); font-family: var(--font-family-ui); font-size: 10px; font-weight: 400; line-height: 1.2; letter-spacing: .04em; white-space: nowrap; }
.poem-context__breadcrumb { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.poem-context__count { flex: 0 0 auto; font-variant-numeric: tabular-nums; opacity: .85; }
.topbar-message__announcement { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
button:focus-visible { outline: 2px solid var(--public-focus-ring); outline-offset: 2px; }
@media (max-width: 768px) {
  .topbar-message { flex: 1 1 0; }
  .topbar-message__cycle { flex-basis: 24px; min-width: 24px; }
  .poem-context { width: 165px; gap: 3px; }
  .poem-context :deep(.poem-lead) { font-size: 15px; letter-spacing: .05em; }
  .poem-context__welcome { font-size: 13px; }
  .poem-context__location { font-size: 9px; gap: 12px; }
}
@media (max-width: 360px) {
  .poem-context :deep(.poem-lead) { font-size: 14px; }
  .poem-context__welcome { font-size: 12px; }
}
@media (prefers-reduced-motion: reduce) { .poem-context__pane { transition: none; translate: none; } }
</style>
