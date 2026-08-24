<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { ExternalLink, ListMusic, Music2, Play, RefreshCw, SkipForward, X } from '@lucide/vue';
import type { DailyMusicTrack } from '../../types/models';
import {
  formatMusicDuration,
  resolveMusicPillPresentation,
  useMusicDaily,
} from '../../utils/musicMetadata';

withDefaults(defineProps<{
  compact?: boolean;
}>(), {
  compact: false,
});

// 元数据仓库是模块级单例：双岛顶栏的桌面桥接 + 移动端胶囊共享同一份
// 加载状态，跨路由销毁重建时也不会重复请求或闪回“正在同步”。
const { state, document: dailyDocument, load: loadDailyMusic, refreshIfStale } = useMusicDaily();
const isOpen = ref(false);
const triggerRef = ref<HTMLButtonElement | null>(null);
const closeRef = ref<HTMLButtonElement | null>(null);
const panelRef = ref<HTMLElement | null>(null);
const presentation = computed(() => resolveMusicPillPresentation(state.value, dailyDocument.value));
let previousBodyOverflow = '';

function openPanel() {
  if (isOpen.value) return;
  isOpen.value = true;
  refreshIfStale();
  void nextTick(() => closeRef.value?.focus());
}

function closePanel() {
  if (!isOpen.value) return;
  isOpen.value = false;
  nextTick(() => triggerRef.value?.focus());
}

function togglePanel() {
  if (isOpen.value) closePanel();
  else openPanel();
}

function handleKeydown(event: KeyboardEvent) {
  if (!isOpen.value) return;
  if (event.key === 'Escape') {
    closePanel();
    return;
  }
  if (event.key !== 'Tab') return;
  const panel = panelRef.value;
  if (!panel) return;
  const focusables = Array.from(
    panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
  ).filter((element) => element.offsetParent !== null);
  if (focusables.length === 0) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  const outside = !panel.contains(active);
  if (event.shiftKey && (outside || active === first)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (outside || active === last)) {
    event.preventDefault();
    first.focus();
  }
}

function openTrackExternally(track: DailyMusicTrack, event: MouseEvent) {
  // 站内仅展示元数据；点击整行等同“在网易云打开”，内建链接保持默认行为避免二次开启。
  if ((event.target as HTMLElement | null)?.closest('a')) return;
  window.open(track.externalUrl, '_blank', 'noopener,noreferrer');
}

// —— 试听轮播：官方外链 iframe 无跨域回调，无法感知自然播完或 VIP 试听截止，
// 因此用固定槽位驱动切换（官方试听约 30 秒，留少量缓冲）。——
const TRIAL_SLOT_MS = 37_000;
const OUTCHAIN_PLAYER_BASE = 'https://music.163.com/outchain/player?type=2&';

const activeTrackId = ref<string | null>(null);
const rotating = ref(false);
const toastMessage = ref<string | null>(null);
let slotTimer: ReturnType<typeof setTimeout> | undefined;
let slotTicker: ReturnType<typeof setInterval> | undefined;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let slotStartedAt = 0;
const slotTotalMs = ref(0);
const slotRemainingMs = ref(0);

const activeTrack = computed(() =>
  dailyDocument.value?.tracks.find((track) => track.trackId === activeTrackId.value) ?? null,
);

const firstPlayableTrack = computed(() =>
  dailyDocument.value?.tracks.find((track) => track.playable) ?? null,
);

const activeEmbedUrl = computed(() => {
  const track = activeTrack.value;
  const songId = track ? /id=(\d+)/.exec(track.externalUrl)?.[1] : undefined;
  if (!track || !songId) return null;
  return `${OUTCHAIN_PLAYER_BASE}id=${songId}&auto=1&height=86&size=small`;
});

const slotProgress = computed(() => {
  if (!rotating.value || slotTotalMs.value <= 0) return 0;
  const elapsed = Date.now() - slotStartedAt;
  return Math.min(1, Math.max(0, elapsed / slotTotalMs.value));
});

const activeBadgeLabel = computed(() => {
  const seconds = Math.ceil(slotRemainingMs.value / 1000);
  return rotating.value && seconds > 0 ? `试听中 · ${seconds}s` : '试听中';
});

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function revealActiveRow(trackId: string) {
  void nextTick(() => {
    const row = panelRef.value?.querySelector(`[data-track-id="${CSS.escape(trackId)}"]`);
    row?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  });
}

function showToast(message: string) {
  toastMessage.value = message;
  if (toastTimer !== undefined) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastMessage.value = null;
    toastTimer = undefined;
  }, 2600);
}

function clearSlotSchedule() {
  if (slotTimer !== undefined) {
    clearTimeout(slotTimer);
    slotTimer = undefined;
  }
  if (slotTicker !== undefined) {
    clearInterval(slotTicker);
    slotTicker = undefined;
  }
}

function armSlotTimer(track: DailyMusicTrack) {
  clearSlotSchedule();
  const total = Math.min(Math.max(track.durationMs, 1_000), TRIAL_SLOT_MS);
  slotTotalMs.value = total;
  slotStartedAt = Date.now();
  slotRemainingMs.value = total;
  // 低频心跳仅驱动倒计时与槽位刻度；到点仍由一次性定时器精确触发。
  slotTicker = setInterval(() => {
    slotRemainingMs.value = Math.max(0, slotTotalMs.value - (Date.now() - slotStartedAt));
  }, 250);
  slotTimer = setTimeout(() => {
    slotTimer = undefined;
    showToast('试听结束，自动切到下一首');
    advanceRotation();
  }, total);
}

function beginTrial(track: DailyMusicTrack) {
  rotating.value = true;
  activeTrackId.value = track.trackId;
  armSlotTimer(track);
  revealActiveRow(track.trackId);
}

function advanceRotation() {
  const queue = (dailyDocument.value?.tracks ?? []).filter((track) => track.playable);
  if (!rotating.value || queue.length === 0) {
    endRotation();
    return;
  }
  const currentIndex = queue.findIndex((track) => track.trackId === activeTrackId.value);
  const next = queue.slice(currentIndex + 1)[0];
  if (!next) {
    endRotation();
    showToast('本轮试听到此为止');
    return;
  }
  activeTrackId.value = next.trackId;
  armSlotTimer(next);
  revealActiveRow(next.trackId);
}

function skipToNext() {
  if (!rotating.value) {
    showToast('先点一首歌曲开始试听');
    return;
  }
  clearSlotSchedule();
  advanceRotation();
}

function endRotation() {
  rotating.value = false;
  clearSlotSchedule();
  slotRemainingMs.value = 0;
}

watch(isOpen, (open) => {
  if (open) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return;
  }
  document.body.style.overflow = previousBodyOverflow;
  // 关闭即收尾整个试听会话。
  endRotation();
  activeTrackId.value = null;
  if (toastTimer !== undefined) clearTimeout(toastTimer);
  toastMessage.value = null;
});

function handleTrackActivate(track: DailyMusicTrack, event: MouseEvent) {
  if ((event.target as HTMLElement | null)?.closest('a')) return;
  if (!track.playable) {
    openTrackExternally(track, event);
    return;
  }
  beginTrial(track);
}

function toggleRotation() {
  if (rotating.value) {
    endRotation();
    showToast('已停止连播');
    return;
  }
  if (firstPlayableTrack.value) {
    beginTrial(firstPlayableTrack.value);
    return;
  }
  showToast('今日暂无可试听歌曲');
}

onMounted(() => {
  void loadDailyMusic();
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  if (isOpen.value) document.body.style.overflow = previousBodyOverflow;
  clearSlotSchedule();
  if (toastTimer !== undefined) clearTimeout(toastTimer);
});
</script>

<template>
  <div class="music-daily-pill" :class="{ 'music-daily-pill--compact': compact }">
    <button
      ref="triggerRef"
      type="button"
      class="music-daily-pill__trigger"
      :class="`is-${state}`"
      :aria-expanded="isOpen"
      aria-haspopup="dialog"
      aria-label="查看网易云每日推荐"
      @click="togglePanel"
    >
      <span class="music-daily-pill__icon" aria-hidden="true">
        <Music2 :size="16" :stroke-width="1.8" />
      </span>
      <span class="music-daily-pill__copy">
        <span class="music-daily-pill__eyebrow">{{ presentation.label }}</span>
        <span class="music-daily-pill__title">{{ presentation.title }}</span>
      </span>
      <span v-if="presentation.count" class="music-daily-pill__count" aria-hidden="true">{{ presentation.count }}</span>
    </button>

    <Teleport to="body">
      <Transition name="music-sheet">
        <div v-if="isOpen" class="music-daily-sheet" @click.self="closePanel">
          <section
            ref="panelRef"
            class="music-daily-sheet__panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="music-daily-title"
          >
          <header class="music-daily-sheet__header">
            <div class="music-daily-sheet__heading">
              <span class="music-daily-sheet__mark" aria-hidden="true"><ListMusic :size="20" /></span>
              <div>
                <p class="music-daily-sheet__eyebrow">NETEASE · DAILY</p>
                <h2 id="music-daily-title">网易云每日推荐</h2>
                <p v-if="dailyDocument" class="music-daily-sheet__summary">
                  {{ dailyDocument.date }} · {{ presentation.count }} 首
                  <span v-if="dailyDocument.stale"> · 最近一次同步</span>
                </p>
                <button
                  type="button"
                  class="music-daily-sheet__rotate"
                  :class="{ 'is-on': rotating }"
                  :disabled="state !== 'ready' || !firstPlayableTrack"
                  @click="toggleRotation"
                >
                  <RefreshCw :size="13" aria-hidden="true" />
                  {{ rotating ? '停止连播' : '连播试听' }}
                </button>
              </div>
            </div>
            <button ref="closeRef" type="button" class="music-daily-sheet__close" aria-label="关闭每日推荐" @click="closePanel">
              <X :size="19" />
            </button>
          </header>

          <Transition name="music-embed-panel">
            <div v-if="rotating && activeEmbedUrl && activeTrack" class="music-daily-embed">
              <Transition name="music-embed" mode="out-in">
                <iframe
                  :key="activeTrack.trackId"
                  class="music-daily-embed__frame"
                  :src="activeEmbedUrl"
                  :title="`${activeTrack.name} 网易云试听`"
                  allow="autoplay; encrypted-media"
                  referrerpolicy="no-referrer"
                  loading="lazy"
                ></iframe>
              </Transition>
              <button type="button" class="music-daily-embed__skip" @click="skipToNext">
                <span>下一首</span>
                <SkipForward :size="13" aria-hidden="true" />
              </button>
              <div class="music-daily-embed__slot" aria-hidden="true">
                <div class="music-daily-embed__slot-fill" :style="{ transform: `scaleX(${slotProgress})` }"></div>
              </div>
            </div>
          </Transition>

          <Transition name="music-toast">
            <p v-if="toastMessage" class="music-daily-toast" role="status" aria-live="polite">{{ toastMessage }}</p>
          </Transition>

          <div v-if="state === 'loading'" class="music-daily-sheet__status" aria-live="polite">
            <RefreshCw class="music-daily-sheet__sync-icon" :size="21" />
            <strong>正在同步今日歌单</strong>
            <span>首次读取可能需要几秒</span>
          </div>

          <div v-else-if="state === 'error'" class="music-daily-sheet__status" role="status">
            <Music2 :size="22" />
            <strong>今日歌单暂时离线</strong>
            <span>登录状态或网络恢复后可以重新尝试</span>
            <button type="button" class="music-daily-sheet__retry" @click="loadDailyMusic">
              <RefreshCw :size="15" />
              重新同步
            </button>
          </div>

          <ol v-else class="music-daily-sheet__list">
            <li
              v-for="(track, index) in dailyDocument?.tracks"
              :key="track.trackId"
              class="music-daily-track"
              :class="{ 'is-active': rotating && track.trackId === activeTrackId, 'is-playable': track.playable }"
              :data-track-id="track.trackId"
              :style="{ '--row-i': index }"
              :title="track.playable ? '点击试听' : '在网易云打开'"
              @click="handleTrackActivate(track, $event)"
            >
              <span class="music-daily-track__index" aria-hidden="true">
                <span class="music-daily-track__index-num">{{ String(index + 1).padStart(2, '0') }}</span>
                <Play class="music-daily-track__index-cue" :size="12" />
              </span>
              <img
                v-if="track.coverUrl"
                class="music-daily-track__cover"
                :src="track.coverUrl"
                :alt="`${track.name} 封面`"
                loading="lazy"
                referrerpolicy="no-referrer"
              />
              <span v-else class="music-daily-track__cover music-daily-track__cover--empty" aria-hidden="true"><Music2 :size="17" /></span>
              <span class="music-daily-track__meta">
                <strong>{{ track.name }}</strong>
                <span>{{ track.artists.join(' / ') }}<template v-if="track.album"> · {{ track.album }}</template></span>
              </span>
              <span
                v-if="rotating && track.trackId === activeTrackId"
                class="music-daily-track__availability is-live"
              >{{ activeBadgeLabel }}</span>
              <span v-else class="music-daily-track__availability" :class="{ 'is-ready': track.playable }">
                {{ track.playable ? '网易云可用' : '当前不可用' }}
              </span>
              <time class="music-daily-track__duration">{{ formatMusicDuration(track.durationMs) }}</time>
              <a
                class="music-daily-track__external"
                :href="track.externalUrl"
                target="_blank"
                rel="noopener noreferrer"
                :aria-label="`在网易云打开 ${track.name}`"
              >
                <span>网易云打开</span>
                <ExternalLink :size="15" />
              </a>
            </li>
          </ol>

          <footer class="music-daily-sheet__footer">
            <span>歌单信息来自本机已登录的网易云账号</span>
            <span>试听由网易云官方外链提供 · 完整收听请点“网易云打开”</span>
          </footer>
          </section>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.music-daily-pill { display: inline-flex; min-width: 0; font-family: var(--font-family-ui); }
.music-daily-pill__trigger { display: inline-flex; align-items: center; gap: 9px; min-width: 0; min-height: 44px; padding: 4px 10px 4px 7px; border: 0; border-radius: var(--radius-full); background: transparent; color: var(--text-main); cursor: pointer; font: inherit; text-align: left; }
.music-daily-pill__trigger:hover, .music-daily-pill__trigger:focus-visible, .music-daily-pill__trigger[aria-expanded='true'] { background: color-mix(in srgb, var(--accent) 10%, transparent); }
.music-daily-pill__trigger:focus-visible { outline: 2px solid color-mix(in srgb, var(--accent) 72%, white); outline-offset: 2px; }
.music-daily-pill__icon { display: grid; width: 32px; height: 32px; flex: 0 0 32px; place-items: center; border: 1px solid color-mix(in srgb, var(--accent) 34%, transparent); border-radius: 50%; color: var(--accent); background: color-mix(in srgb, var(--accent) 8%, transparent); }
.music-daily-pill__trigger.is-loading .music-daily-pill__icon { animation: music-pulse 1.5s ease-in-out infinite; }
.music-daily-pill__trigger.is-error .music-daily-pill__icon { color: var(--text-muted); border-color: var(--border-glass); }
.music-daily-pill__copy { display: grid; min-width: 0; line-height: 1.08; }
.music-daily-pill__eyebrow { color: var(--text-muted); font-size: .61rem; font-weight: 700; letter-spacing: .08em; }
.music-daily-pill__title { max-width: 13em; overflow: hidden; color: var(--text-main); font-size: .78rem; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.music-daily-pill__count { display: grid; min-width: 22px; height: 22px; place-items: center; padding-inline: 5px; border-radius: var(--radius-full); background: var(--bg-glass); color: var(--text-muted); font-family: 'JetBrains Mono', monospace; font-size: .64rem; }
.music-daily-pill--compact .music-daily-pill__title { max-width: 7.5em; }
/* 遮罩不用 backdrop-filter：全屏模糊叠在首页极光/唱片的持续动画上会迫使 GPU
   逐帧重采样整个视口（顶栏卡顿的同款根源），加深纯色遮罩即可保证层次。 */
.music-daily-sheet { position: fixed; inset: 0; z-index: calc(var(--z-popover, 1000) + 4); display: grid; place-items: start center; padding: 84px 16px 24px; background: color-mix(in srgb, #17120f 55%, transparent); }
.music-sheet-enter-active { transition: opacity .28s var(--ease-out-expo); }
.music-sheet-enter-active .music-daily-sheet__panel { transition: transform .32s var(--ease-out-expo); }
.music-sheet-leave-active { transition: opacity .18s var(--ease-standard); }
.music-sheet-leave-active .music-daily-sheet__panel { transition: transform .2s var(--ease-standard); }
.music-sheet-enter-from, .music-sheet-leave-to { opacity: 0; }
.music-sheet-enter-from .music-daily-sheet__panel { transform: translateY(18px) scale(.98); }
.music-sheet-leave-to .music-daily-sheet__panel { transform: translateY(10px) scale(.99); }
.music-daily-sheet__panel { position: relative; display: grid; grid-template-rows: auto auto minmax(0, 1fr) auto; width: min(720px, calc(100vw - 32px)); max-height: min(760px, calc(100vh - 108px)); overflow: hidden; border: 1px solid var(--scene-shell-border, var(--border-glass)); border-radius: 24px; background: color-mix(in srgb, var(--scene-shell-surface-strong, var(--bg-glass-strong)) 97%, transparent); box-shadow: 0 28px 90px rgba(20, 14, 10, .3); color: var(--text-main); }
.music-daily-sheet__header { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; padding: 22px 22px 17px; border-bottom: 1px solid var(--border-glass); }
.music-daily-sheet__heading { display: flex; align-items: flex-start; gap: 12px; min-width: 0; }
.music-daily-sheet__mark { display: grid; width: 40px; height: 40px; flex: 0 0 40px; place-items: center; border-radius: 14px; background: color-mix(in srgb, var(--accent) 12%, transparent); color: var(--accent); }
.music-daily-sheet__eyebrow { margin: 0 0 3px; color: var(--accent); font-family: 'JetBrains Mono', monospace; font-size: .64rem; font-weight: 700; letter-spacing: .13em; }
.music-daily-sheet h2 { margin: 0; font-family: var(--font-family-display-serif); font-size: clamp(1.15rem, 3vw, 1.45rem); }
.music-daily-sheet__summary { margin: 5px 0 0; color: var(--text-muted); font-size: .74rem; }
.music-daily-sheet__close { display: grid; width: 44px; height: 44px; flex: 0 0 44px; place-items: center; border: 0; border-radius: 50%; background: var(--bg-glass); color: var(--text-muted); cursor: pointer; }
.music-daily-sheet__close:hover, .music-daily-sheet__close:focus-visible { color: var(--text-main); background: color-mix(in srgb, var(--accent) 12%, var(--bg-glass)); }
.music-daily-sheet__status { display: grid; min-height: 280px; place-items: center; align-content: center; gap: 9px; padding: 36px; color: var(--text-muted); text-align: center; }
.music-daily-sheet__status strong { color: var(--text-main); }
.music-daily-sheet__sync-icon { color: var(--accent); animation: music-spin 1.25s linear infinite; }
.music-daily-sheet__retry { display: inline-flex; align-items: center; gap: 7px; min-height: 40px; margin-top: 8px; padding: 7px 14px; border: 1px solid color-mix(in srgb, var(--accent) 36%, transparent); border-radius: var(--radius-full); background: color-mix(in srgb, var(--accent) 9%, transparent); color: var(--text-main); cursor: pointer; font: inherit; }
.music-daily-sheet__list { min-height: 0; margin: 0; padding: 8px 12px 12px; overflow-y: auto; overscroll-behavior: contain; list-style: none; scrollbar-width: thin; }
.music-daily-track { display: grid; grid-template-columns: 28px 44px minmax(0, 1fr) auto 40px auto; align-items: center; gap: 10px; min-height: 62px; padding: 7px 9px; border-radius: 15px; cursor: pointer; }
.music-daily-track:hover { background: color-mix(in srgb, var(--accent) 7%, transparent); }
.music-daily-track__cover { width: 44px; height: 44px; border-radius: 11px; object-fit: cover; background: var(--bg-glass); }
.music-daily-track__cover--empty { display: grid; place-items: center; color: var(--text-muted); }
.music-daily-track__meta { display: grid; min-width: 0; gap: 3px; }
.music-daily-track__meta strong, .music-daily-track__meta > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.music-daily-track__meta strong { font-size: .84rem; }
.music-daily-track__meta > span { color: var(--text-muted); font-size: .71rem; }
.music-daily-track__availability { padding: 4px 7px; border-radius: var(--radius-full); background: var(--bg-glass); color: var(--text-muted); font-size: .64rem; white-space: nowrap; transition: background-color .18s var(--ease-standard), color .18s var(--ease-standard); }
.music-daily-track__availability.is-ready { background: color-mix(in srgb, #3aa66f 12%, transparent); color: color-mix(in srgb, #2d8b5b 86%, var(--text-main)); }
.music-daily-track__external { display: inline-flex; align-items: center; gap: 5px; min-height: 38px; padding: 6px 10px; border-radius: var(--radius-full); color: var(--accent); font-size: .7rem; font-weight: 650; text-decoration: none; white-space: nowrap; }
.music-daily-track__external:hover, .music-daily-track__external:focus-visible { background: color-mix(in srgb, var(--accent) 11%, transparent); }
.music-daily-sheet__footer { display: flex; justify-content: space-between; gap: 12px; padding: 12px 22px calc(12px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid var(--border-glass); color: var(--text-muted); font-size: .65rem; }
/* 官方外链试听区 */
.music-daily-embed { position: relative; border-bottom: 1px solid var(--border-glass); background: color-mix(in srgb, #241b14 55%, transparent); }
.music-daily-embed__frame { display: block; width: 100%; height: 86px; border: 0; }
.music-daily-embed__skip { position: absolute; top: 8px; right: 8px; z-index: 1; display: inline-flex; align-items: center; gap: 4px; min-height: 26px; padding: 3px 10px; border: 1px solid #ffffff2e; border-radius: var(--radius-full); background: #17120fd9; color: #fff8f1; cursor: pointer; font-size: .66rem; font-weight: 650; transition: background-color .16s var(--ease-standard), border-color .16s var(--ease-standard); }
.music-daily-embed__skip:hover, .music-daily-embed__skip:focus-visible { background: #17120ff5; border-color: #ffffff52; }
.music-daily-embed__slot { height: 2px; background: #ffffff1f; }
.music-daily-embed__slot-fill { height: 100%; background: var(--accent); transform-origin: left; transform: scaleX(0); transition: transform .25s linear; }
/* 内嵌区整体出入 + 换曲跨淡（out-in 隐藏 iframe 重载白闪） */
.music-embed-panel-enter-active { transition: opacity .26s var(--ease-out-expo), transform .26s var(--ease-out-expo); }
.music-embed-panel-leave-active { transition: opacity .18s var(--ease-standard), transform .18s var(--ease-standard); }
.music-embed-panel-enter-from { opacity: 0; transform: translateY(-6px); }
.music-embed-panel-leave-to { opacity: 0; transform: translateY(-4px); }
.music-embed-enter-active { transition: opacity .2s var(--ease-out-expo), transform .24s var(--ease-out-expo); }
.music-embed-leave-active { transition: opacity .14s var(--ease-standard); }
.music-embed-enter-from { opacity: 0; transform: scale(.985); }
.music-embed-leave-to { opacity: 0; }
.music-daily-track__index { position: relative; display: grid; width: 24px; place-items: center; color: var(--text-muted); font-family: 'JetBrains Mono', monospace; font-size: .68rem; font-variant-numeric: tabular-nums; }
.music-daily-track__duration { color: var(--text-muted); font-family: 'JetBrains Mono', monospace; font-size: .68rem; font-variant-numeric: tabular-nums; }
.music-daily-track__index-cue { position: absolute; color: var(--accent); opacity: 0; transform: translateX(-2px); transition: opacity .16s var(--ease-standard), transform .16s var(--ease-standard); }
.music-daily-track.is-playable:hover .music-daily-track__index-num, .music-daily-track.is-active .music-daily-track__index-num { opacity: 0; }
.music-daily-track.is-playable:hover .music-daily-track__index-cue, .music-daily-track.is-active .music-daily-track__index-cue { opacity: 1; transform: none; }
.music-daily-track.is-active .music-daily-track__index-cue { animation: music-cue 1.1s ease-in-out infinite; }
@keyframes music-cue { 50% { opacity: .45; } }
/* 切歌瞬间的高亮落点闪光（一次性） */
.music-daily-track.is-active { animation: music-row-flash .55s var(--ease-out-expo); }
@keyframes music-row-flash { 0% { background: color-mix(in srgb, var(--accent) 22%, transparent); } }
/* 列表交错入场：前 13 行逐个浮现，其后统一到位 */
.music-daily-sheet__list .music-daily-track { animation: music-row-in .34s var(--ease-out-expo) backwards; animation-delay: calc(min(var(--row-i, 0), 12) * 26ms); }
@keyframes music-row-in { from { opacity: 0; transform: translateY(7px); } }
/* 按压反馈 */
.music-daily-sheet__close:active, .music-daily-sheet__retry:active, .music-daily-sheet__rotate:active:not(:disabled), .music-daily-embed__skip:active, .music-daily-track__external:active { transform: scale(.95); }
.music-daily-track.is-active { background: color-mix(in srgb, var(--accent) 12%, transparent); box-shadow: inset 2px 0 0 var(--accent); }
.music-daily-track__availability.is-live { background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); font-weight: 700; }
.music-daily-sheet__rotate { display: inline-flex; align-items: center; gap: 5px; min-height: 26px; margin-top: 7px; padding: 3px 11px; border: 1px solid color-mix(in srgb, var(--accent) 36%, transparent); border-radius: var(--radius-full); background: transparent; color: var(--accent); cursor: pointer; font-size: .66rem; font-weight: 650; }
.music-daily-sheet__rotate:hover:not(:disabled), .music-daily-sheet__rotate:focus-visible:not(:disabled) { background: color-mix(in srgb, var(--accent) 10%, transparent); }
.music-daily-sheet__rotate.is-on { background: color-mix(in srgb, var(--accent) 14%, transparent); }
.music-daily-sheet__rotate:disabled { opacity: .45; cursor: default; }
.music-daily-toast { position: absolute; bottom: 58px; left: 50%; z-index: 2; translate: -50% 0; max-width: min(86%, 420px); overflow: hidden; padding: 8px 15px; border-radius: var(--radius-full); background: #17120ff2; color: #fff8f1; box-shadow: 0 10px 30px rgba(20, 14, 10, .35); font-size: .72rem; white-space: nowrap; text-overflow: ellipsis; pointer-events: none; }
.music-toast-enter-active, .music-toast-leave-active { transition: opacity .22s var(--ease-standard), translate .22s var(--ease-standard); }
.music-toast-enter-from, .music-toast-leave-to { opacity: 0; translate: -50% -6px; }
@keyframes music-spin { to { transform: rotate(360deg); } }
@keyframes music-pulse { 50% { opacity: .55; transform: scale(.94); } }
@media (max-width: 768px) {
  .music-daily-pill--compact .music-daily-pill__trigger { width: 44px; padding: 0; justify-content: center; }
  .music-daily-pill--compact .music-daily-pill__copy, .music-daily-pill--compact .music-daily-pill__count { display: none; }
  .music-daily-sheet { bottom: 0; place-items: end center; padding: 8px 8px 0; }
  .music-daily-sheet__panel { width: 100%; max-height: min(78vh, 720px); border-radius: 24px 24px 0 0; }
  .music-daily-sheet__header { padding: 18px 16px 14px; }
  .music-daily-sheet__list { padding-inline: 7px; }
  .music-daily-track { grid-template-columns: 22px 42px minmax(0, 1fr) 36px; gap: 8px; }
  .music-daily-track__cover { width: 42px; height: 42px; }
  .music-daily-track__availability { display: none; }
  .music-daily-track__external { width: 36px; min-height: 36px; padding: 0; justify-content: center; }
  .music-daily-track__external span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .music-daily-sheet__footer { display: grid; gap: 3px; padding-inline: 16px; }
  .music-daily-toast { bottom: 92px; }
}
@media (prefers-reduced-motion: reduce) {
  .music-daily-pill__trigger.is-loading .music-daily-pill__icon, .music-daily-sheet__sync-icon { animation: none; }
  .music-sheet-enter-active, .music-sheet-leave-active { transition: none; }
  .music-sheet-enter-active .music-daily-sheet__panel, .music-sheet-leave-active .music-daily-sheet__panel { transition: none; }
  .music-sheet-enter-from .music-daily-sheet__panel, .music-sheet-leave-to .music-daily-sheet__panel { transform: none; }
  .music-toast-enter-active, .music-toast-leave-active { transition: none; }
  .music-daily-embed__slot-fill { transition: none; }
  .music-daily-track.is-active .music-daily-track__index-cue { animation: none; }
  .music-daily-sheet__list .music-daily-track { animation: none; }
  .music-daily-track.is-active { animation: none; }
  .music-embed-panel-enter-active, .music-embed-panel-leave-active,
  .music-embed-enter-active, .music-embed-leave-active { transition: none; }
}
</style>
