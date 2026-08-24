<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { ExternalLink, ListMusic, Music2, RefreshCw, X } from '@lucide/vue';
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

watch(isOpen, (open) => {
  if (open) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  } else {
    document.body.style.overflow = previousBodyOverflow;
  }
});

onMounted(() => {
  void loadDailyMusic();
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  if (isOpen.value) document.body.style.overflow = previousBodyOverflow;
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
              </div>
            </div>
            <button ref="closeRef" type="button" class="music-daily-sheet__close" aria-label="关闭每日推荐" @click="closePanel">
              <X :size="19" />
            </button>
          </header>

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
              title="在网易云打开"
              @click="openTrackExternally(track, $event)"
            >
              <span class="music-daily-track__index" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>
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
              <span class="music-daily-track__availability" :class="{ 'is-ready': track.playable }">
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
            <span>站内仅展示元数据</span>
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
.music-daily-sheet__panel { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; width: min(720px, calc(100vw - 32px)); max-height: min(760px, calc(100vh - 108px)); overflow: hidden; border: 1px solid var(--scene-shell-border, var(--border-glass)); border-radius: 24px; background: color-mix(in srgb, var(--scene-shell-surface-strong, var(--bg-glass-strong)) 97%, transparent); box-shadow: 0 28px 90px rgba(20, 14, 10, .3); color: var(--text-main); }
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
.music-daily-track__index, .music-daily-track__duration { color: var(--text-muted); font-family: 'JetBrains Mono', monospace; font-size: .68rem; font-variant-numeric: tabular-nums; }
.music-daily-track__cover { width: 44px; height: 44px; border-radius: 11px; object-fit: cover; background: var(--bg-glass); }
.music-daily-track__cover--empty { display: grid; place-items: center; color: var(--text-muted); }
.music-daily-track__meta { display: grid; min-width: 0; gap: 3px; }
.music-daily-track__meta strong, .music-daily-track__meta > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.music-daily-track__meta strong { font-size: .84rem; }
.music-daily-track__meta > span { color: var(--text-muted); font-size: .71rem; }
.music-daily-track__availability { padding: 4px 7px; border-radius: var(--radius-full); background: var(--bg-glass); color: var(--text-muted); font-size: .64rem; white-space: nowrap; }
.music-daily-track__availability.is-ready { background: color-mix(in srgb, #3aa66f 12%, transparent); color: color-mix(in srgb, #2d8b5b 86%, var(--text-main)); }
.music-daily-track__external { display: inline-flex; align-items: center; gap: 5px; min-height: 38px; padding: 6px 10px; border-radius: var(--radius-full); color: var(--accent); font-size: .7rem; font-weight: 650; text-decoration: none; white-space: nowrap; }
.music-daily-track__external:hover, .music-daily-track__external:focus-visible { background: color-mix(in srgb, var(--accent) 11%, transparent); }
.music-daily-sheet__footer { display: flex; justify-content: space-between; gap: 12px; padding: 12px 22px calc(12px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid var(--border-glass); color: var(--text-muted); font-size: .65rem; }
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
}
@media (prefers-reduced-motion: reduce) {
  .music-daily-pill__trigger.is-loading .music-daily-pill__icon, .music-daily-sheet__sync-icon { animation: none; }
  .music-sheet-enter-active, .music-sheet-leave-active { transition: none; }
  .music-sheet-enter-active .music-daily-sheet__panel, .music-sheet-leave-active .music-daily-sheet__panel { transition: none; }
  .music-sheet-enter-from .music-daily-sheet__panel, .music-sheet-leave-to .music-daily-sheet__panel { transform: none; }
}
</style>
