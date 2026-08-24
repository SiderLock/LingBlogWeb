<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { ChevronDown, ChevronUp, ExternalLink, ListMusic, Music2, Pause, Play, RefreshCw, SkipBack, SkipForward, X } from '@lucide/vue';
import type { DailyMusicTrack } from '../../types/models';
import {
  buildOutchainEmbedUrl,
  formatMusicDuration,
  resolveMusicPillPresentation,
  useMusicDaily,
} from '../../utils/musicMetadata';

withDefaults(defineProps<{
  compact?: boolean;
}>(), {
  compact: false,
});

// —— 试听会话由共享仓库驱动：关闭弹窗、切换路由都不中断；
// 迷你条承载官方外链 iframe 持续出声，顶栏胶囊同步“试听中”状态。——
const {
  state, document: dailyDocument, load: loadDailyMusic, refreshIfStale,
  liveRotating, liveTrackId, livePaused, dockExpanded, setDockExpanded,
  liveActiveTrack, liveSlotProgress, liveSlotRemainingMs, liveToast,
  beginLiveTrial, skipLiveTrial, prevLiveTrial, toggleLivePause, stopLiveTrial,
  claimMiniBar, releaseMiniBar, isMiniBarOwner,
} = useMusicDaily();

const isOpen = ref(false);
const triggerRef = ref<HTMLButtonElement | null>(null);
const closeRef = ref<HTMLButtonElement | null>(null);
const panelRef = ref<HTMLElement | null>(null);
const presentation = computed(() => resolveMusicPillPresentation(state.value, dailyDocument.value));
let previousBodyOverflow = '';

const selfToken = Symbol('music-mini-bar');
const ownsMiniBar = isMiniBarOwner(selfToken);

// 顶栏内嵌试听条：会话进行时由持有者实例原地替换胶囊
const dockVisible = computed(() => liveRotating.value && ownsMiniBar.value && !!liveActiveTrack.value);

const remainingLabel = computed(() => {
  const seconds = Math.ceil(liveSlotRemainingMs.value / 1000);
  if (seconds >= 60) return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return `${seconds}s`;
});

const firstPlayableTrack = computed(() =>
  dailyDocument.value?.tracks.find((track) => track.playable) ?? null,
);

const liveEmbedUrl = computed(() => {
  const track = liveActiveTrack.value;
  return track ? buildOutchainEmbedUrl(track) : null;
});

const pillTitle = computed(() => {
  if (liveRotating.value && liveActiveTrack.value) return liveActiveTrack.value.name;
  return presentation.value.title;
});

// 胶囊默认展示歌单里第一首可播歌曲的封面（无则回退音符图标）。
const pillThumb = computed(() => presentation.value.primaryTrack?.coverUrl ?? null);

function handleActButton() {
  // 暂听中点它 = 续听；试听中 = 切下一首；空闲 = 从当前/首支可播歌曲开始。
  if (livePaused.value) {
    toggleLivePause();
    return;
  }
  if (liveRotating.value) {
    skipLiveTrial();
    return;
  }
  const resumeTrack = liveActiveTrack.value ?? firstPlayableTrack.value;
  if (resumeTrack) beginLiveTrial(resumeTrack);
  else showToastFallback('今日暂无可试听歌曲');
}

const activeBadgeLabel = computed(() => {
  const seconds = Math.ceil(liveSlotRemainingMs.value / 1000);
  return seconds > 0 ? `试听中 · ${seconds}s` : '试听中';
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

watch(liveTrackId, (trackId) => {
  if (liveRotating.value && trackId && isOpen.value) revealActiveRow(trackId);
});

function openPanel() {
  if (isOpen.value) return;
  isOpen.value = true;
  refreshIfStale();
  void nextTick(() => closeRef.value?.focus());
}

function closePanel() {
  if (!isOpen.value) return;
  // 只收起面板，不打断试听会话——迷你条继续常驻。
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
  if ((event.target as HTMLElement | null)?.closest('a')) return;
  window.open(track.externalUrl, '_blank', 'noopener,noreferrer');
}

function handleTrackActivate(track: DailyMusicTrack, event: MouseEvent) {
  if ((event.target as HTMLElement | null)?.closest('a')) return;
  if (!track.playable) {
    openTrackExternally(track, event);
    return;
  }
  beginLiveTrial(track);
}

function toggleRotation() {
  if (liveRotating.value) {
    stopLiveTrial('manual');
    return;
  }
  if (firstPlayableTrack.value) {
    beginLiveTrial(firstPlayableTrack.value);
    return;
  }
  showToastFallback('今日暂无可试听歌曲');
}

// 极少数无歌可听的提示走一次性局部气泡（与仓库级 liveToast 并存）。
const localNotice = ref<string | null>(null);
let localNoticeTimer: ReturnType<typeof setTimeout> | undefined;
function showToastFallback(message: string) {
  localNotice.value = message;
  if (localNoticeTimer !== undefined) clearTimeout(localNoticeTimer);
  localNoticeTimer = setTimeout(() => {
    localNotice.value = null;
    localNoticeTimer = undefined;
  }, 2600);
}

const sheetToast = computed(() => liveToast.value ?? localNotice.value);

watch(isOpen, (open) => {
  if (open) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return;
  }
  document.body.style.overflow = previousBodyOverflow;
});

onMounted(() => {
  void loadDailyMusic();
  window.addEventListener('keydown', handleKeydown);
  claimMiniBar(selfToken);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  if (isOpen.value) document.body.style.overflow = previousBodyOverflow;
  releaseMiniBar(selfToken);
  if (localNoticeTimer !== undefined) clearTimeout(localNoticeTimer);
});
</script>

<template>
  <div class="music-daily-pill" :class="{ 'music-daily-pill--compact': compact }">
    <!-- 空闲/收起态：胶囊本体（默认展示第一首可播歌曲；会话收起时显示律动与续听） -->
    <div class="music-daily-pill__trigger-group">
      <button
        ref="triggerRef"
        type="button"
        class="music-daily-pill__trigger"
        :class="[`is-${state}`, { 'is-live': liveRotating }]"
        :aria-expanded="isOpen"
        aria-haspopup="dialog"
        :aria-label="liveRotating ? `正在试听 ${pillTitle}，打开总体歌单` : '查看网易云每日推荐'"
        @click="togglePanel"
      >
        <span class="music-daily-pill__icon" :class="{ 'is-eq': liveRotating, 'is-paused': livePaused }" aria-hidden="true">
          <img
            v-if="!liveRotating && pillThumb"
            class="music-daily-pill__icon-img"
            :src="pillThumb"
            alt=""
            loading="lazy"
            referrerpolicy="no-referrer"
          />
          <span v-else-if="liveRotating" class="music-eq"><i></i><i></i><i></i><i></i><i></i></span>
          <Music2 v-else :size="16" :stroke-width="1.8" />
        </span>
        <span class="music-daily-pill__copy">
          <span class="music-daily-pill__eyebrow">{{ liveRotating ? (livePaused ? '已暂听' : '试听中') : presentation.label }}</span>
          <span class="music-daily-pill__title">{{ pillTitle }}</span>
        </span>
        <span v-if="presentation.count" class="music-daily-pill__count" aria-hidden="true">{{ presentation.count }}</span>
      </button>
      <button
        v-if="!compact"
        type="button"
        class="music-daily-pill__act"
        :disabled="state !== 'ready'"
        :aria-label="liveRotating ? (livePaused ? '接着试听' : '跳到下一首') : '开始试听第一首可播歌曲'"
        @click="handleActButton"
      >
        <SkipForward v-if="liveRotating && !livePaused" :size="14" />
        <Play v-else :size="14" />
      </button>
      <button
        v-if="liveRotating && !dockExpanded && !compact"
        type="button"
        class="music-daily-pill__act"
        aria-label="展开沉浸试听条"
        @click="setDockExpanded(true)"
      >
        <ChevronUp :size="14" />
      </button>
    </div>

    <!-- 声源宿主：独立于任何 UI 形态，收起/展开/路由切换都不断声 -->
    <Teleport to="body">
      <div
        v-if="ownsMiniBar && liveRotating && liveEmbedUrl && liveTrackId"
        class="music-audio-host"
        aria-hidden="true"
      >
        <Transition name="music-embed" mode="out-in">
          <iframe
            v-if="!livePaused"
            :key="liveTrackId"
            class="music-mini__frame"
            :src="liveEmbedUrl ?? undefined"
            :title="`${liveActiveTrack?.name ?? ''} 网易云试听`"
            allow="autoplay; encrypted-media"
            referrerpolicy="no-referrer"
          ></iframe>
        </Transition>
      </div>
    </Teleport>

    <!-- 沉浸式顶栏条：与顶栏同宽同位，整根接管（可收起回胶囊） -->
    <Teleport to="body">
      <Transition name="music-dock">
        <section
          v-if="dockVisible && dockExpanded"
          class="music-dock"
          :class="{ 'is-paused': livePaused }"
          aria-label="沉浸试听条"
        >
          <img
            v-if="liveActiveTrack?.coverUrl"
            class="music-dock__cover"
            :src="liveActiveTrack.coverUrl"
            :alt="`${liveActiveTrack.name} 封面`"
            referrerpolicy="no-referrer"
          />
          <span v-else class="music-dock__cover music-daily-embed__cover--empty" aria-hidden="true"><Music2 :size="20" /></span>
          <div class="music-dock__meta">
            <p class="music-dock__eyebrow">{{ livePaused ? '已暂听' : '试听中' }} · {{ remainingLabel }}</p>
            <strong>{{ liveActiveTrack?.name }}</strong>
            <span>{{ liveActiveTrack?.artists.join(' / ') }}<template v-if="liveActiveTrack?.album"> · {{ liveActiveTrack.album }}</template></span>
          </div>
          <span class="music-eq music-eq--dock" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
          <div class="music-mini__controls">
            <button type="button" class="music-mini__btn" aria-label="上一首" @click="prevLiveTrial">
              <SkipBack :size="16" />
            </button>
            <button type="button" class="music-mini__btn is-main" :aria-label="livePaused ? '接着试听' : '先停一下'" @click="toggleLivePause">
              <Pause v-if="!livePaused" :size="16" />
              <Play v-else :size="16" />
            </button>
            <button type="button" class="music-mini__btn" aria-label="下一首" @click="skipLiveTrial">
              <SkipForward :size="16" />
            </button>
          </div>
          <button type="button" class="music-mini__btn music-dock__collapse" aria-label="收起为胶囊" @click="setDockExpanded(false)">
            <ChevronDown :size="15" />
          </button>
          <button type="button" class="music-mini__btn" aria-label="结束试听" @click="stopLiveTrial('manual')">
            <X :size="15" />
          </button>
          <div class="music-dock__slot" aria-hidden="true">
            <div class="music-dock__slot-fill" :style="{ transform: `scaleX(${liveSlotProgress})` }"></div>
          </div>
        </section>
      </Transition>
    </Teleport>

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
                  :class="{ 'is-on': liveRotating }"
                  :disabled="state !== 'ready' || !firstPlayableTrack"
                  @click="toggleRotation"
                >
                  <RefreshCw :size="13" aria-hidden="true" />
                  {{ liveRotating ? '停止连播' : '连播试听' }}
                </button>
              </div>
            </div>
            <button ref="closeRef" type="button" class="music-daily-sheet__close" aria-label="关闭每日推荐" @click="closePanel">
              <X :size="19" />
            </button>
          </header>

          <Transition name="music-embed-panel">
            <div v-if="liveRotating && liveActiveTrack" class="music-daily-embed">
              <img
                v-if="liveActiveTrack.coverUrl"
                class="music-daily-embed__cover"
                :src="liveActiveTrack.coverUrl"
                :alt="`${liveActiveTrack.name} 封面`"
                referrerpolicy="no-referrer"
              />
              <span v-else class="music-daily-embed__cover music-daily-embed__cover--empty" aria-hidden="true"><Music2 :size="18" /></span>
              <div class="music-daily-embed__meta">
                <strong>{{ liveActiveTrack.name }}</strong>
                <span>{{ liveActiveTrack.artists.join(' / ') }}</span>
              </div>
              <span class="music-eq music-eq--card" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
              <div class="music-mini__controls music-mini__controls--card">
                <button type="button" class="music-mini__btn" aria-label="上一首" @click="prevLiveTrial">
                  <SkipBack :size="15" />
                </button>
                <button type="button" class="music-mini__btn is-main" :aria-label="livePaused ? '接着试听' : '先停一下'" @click="toggleLivePause">
                  <Pause v-if="!livePaused" :size="15" />
                  <Play v-else :size="15" />
                </button>
                <button type="button" class="music-mini__btn" aria-label="下一首" @click="skipLiveTrial">
                  <SkipForward :size="15" />
                </button>
              </div>
              <div class="music-daily-embed__slot" aria-hidden="true">
                <div class="music-daily-embed__slot-fill" :style="{ transform: `scaleX(${liveSlotProgress})` }"></div>
              </div>
            </div>
          </Transition>

          <Transition name="music-toast">
            <p v-if="sheetToast" class="music-daily-toast" role="status" aria-live="polite">{{ sheetToast }}</p>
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
              :class="{ 'is-active': liveRotating && track.trackId === liveTrackId, 'is-playable': track.playable }"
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
                v-if="liveRotating && track.trackId === liveTrackId"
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
.music-daily-pill__icon { display: grid; width: 32px; height: 32px; flex: 0 0 32px; place-items: center; border: 1px solid color-mix(in srgb, var(--accent) 34%, transparent); border-radius: 50%; color: var(--accent); background: color-mix(in srgb, var(--accent) 8%, transparent); transition: box-shadow .3s var(--ease-standard), border-color .3s var(--ease-standard); }
.music-daily-pill__trigger.is-live .music-daily-pill__icon { border-color: color-mix(in srgb, var(--accent) 58%, transparent); animation: music-halo 2.4s var(--ease-standard) infinite; }
@keyframes music-halo { 50% { box-shadow: 0 0 0 5px color-mix(in srgb, var(--accent) 14%, transparent); } }
/* 模拟音律：跨域 iframe 拿不到真实频谱，用错拍伸缩的细条营造节拍感 */
.music-eq { display: inline-flex; align-items: flex-end; gap: 2px; height: 14px; }
.music-eq i { width: 3px; border-radius: 1px; background: currentColor; transform-origin: bottom; transform: scaleY(.25); animation: music-eq-bounce .8s ease-in-out infinite alternate; }
.music-eq i:nth-child(1) { animation-duration: .62s; }
.music-eq i:nth-child(2) { animation-duration: .94s; animation-delay: -.2s; }
.music-eq i:nth-child(3) { animation-duration: .52s; animation-delay: -.35s; }
.music-eq i:nth-child(4) { animation-duration: 1.08s; animation-delay: -.12s; }
.music-eq i:nth-child(5) { animation-duration: .78s; animation-delay: -.5s; }
@keyframes music-eq-bounce { from { transform: scaleY(.22); } to { transform: scaleY(1); } }
/* 暂听：所有均衡器冻结在半程，视觉即刻安静 */
.is-paused .music-eq i { animation-play-state: paused; opacity: .5; }
.music-daily-pill__trigger.is-loading .music-daily-pill__icon { animation: music-pulse 1.5s ease-in-out infinite; }
.music-daily-pill__trigger.is-error .music-daily-pill__icon { color: var(--text-muted); border-color: var(--border-glass); }
.music-daily-pill__copy { display: grid; min-width: 0; line-height: 1.08; }
.music-daily-pill__eyebrow { color: var(--text-muted); font-size: .61rem; font-weight: 700; letter-spacing: .08em; }
.music-daily-pill__title { max-width: 13em; overflow: hidden; color: var(--text-main); font-size: .78rem; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.music-daily-pill__count { display: grid; min-width: 22px; height: 22px; place-items: center; padding-inline: 5px; border-radius: var(--radius-full); background: var(--bg-glass); color: var(--text-muted); font-family: 'JetBrains Mono', monospace; font-size: .64rem; }
.music-daily-pill--compact .music-daily-pill__title { max-width: 7.5em; }
/* 胶囊即试听条：主按钮开总体歌单，侧圆钮开始试听/切下一首 */
.music-daily-pill__trigger-group { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
.music-daily-pill__icon-img { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
.music-daily-pill__icon { position: relative; overflow: hidden; }
.music-daily-pill__act { display: grid; width: 30px; height: 30px; flex: 0 0 30px; place-items: center; border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent); border-radius: 50%; background: color-mix(in srgb, var(--accent) 10%, transparent); color: var(--accent); cursor: pointer; transition: background-color .16s var(--ease-standard), transform .16s var(--ease-standard); }
.music-daily-pill__act:hover:not(:disabled), .music-daily-pill__act:focus-visible:not(:disabled) { background: color-mix(in srgb, var(--accent) 22%, transparent); }
.music-daily-pill__act:active:not(:disabled) { transform: scale(.9); }
.music-daily-pill__act:disabled { opacity: .45; cursor: default; }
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
/* 官方外链试听区（弹窗内为“正在试听”卡片；iframe 常驻迷你条） */
.music-daily-embed { position: relative; display: flex; align-items: center; gap: 12px; min-height: 86px; padding: 10px 14px; border-bottom: 1px solid var(--border-glass); background: color-mix(in srgb, #241b14 55%, transparent); }
.music-daily-embed__cover { width: 56px; height: 56px; flex: 0 0 56px; border-radius: 12px; object-fit: cover; background: var(--bg-glass); }
.music-daily-embed__cover--empty { display: grid; place-items: center; color: var(--text-muted); }
.music-daily-embed__meta { display: grid; min-width: 0; flex: 1 1 auto; gap: 3px; }
.music-daily-embed__meta strong { overflow: hidden; font-size: .88rem; text-overflow: ellipsis; white-space: nowrap; }
.music-daily-embed__meta > span { overflow: hidden; color: var(--text-muted); font-size: .72rem; text-overflow: ellipsis; white-space: nowrap; }
.music-eq--card { flex: 0 0 auto; color: var(--accent); }
.music-daily-embed__slot { position: absolute; right: 0; bottom: 0; left: 0; height: 2px; background: #ffffff1f; }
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
/* 沉浸式顶栏条：与顶栏同宽同位（覆盖其上），整根接管；官方 iframe 在独立隐形容器只出声 */
.music-dock { position: fixed; top: 12px; right: 0; left: 0; z-index: calc(var(--z-popover, 1000) + 2); display: flex; align-items: center; gap: 14px; margin-inline: auto; min-height: 64px; padding: 10px 20px 12px; overflow: hidden; width: min(1240px, calc(100vw - 32px)); border: 1px solid var(--scene-shell-border, var(--border-glass)); border-radius: var(--radius-full); background: color-mix(in srgb, #201811 94%, transparent); box-shadow: 0 22px 60px rgba(20, 14, 10, .4); transform-origin: top center; }
.music-dock.is-paused { opacity: .88; }
.music-dock__cover { width: 46px; height: 46px; flex: 0 0 46px; border-radius: 14px; object-fit: cover; background: var(--bg-glass); }
.music-dock__meta { display: grid; min-width: 0; flex: 1 1 auto; gap: 1px; text-align: left; }
.music-dock__eyebrow { margin: 0; color: var(--accent); font-family: 'JetBrains Mono', monospace; font-size: .6rem; font-weight: 700; letter-spacing: .12em; }
.music-dock__meta strong { overflow: hidden; font-family: var(--font-family-display-serif); font-size: 1.02rem; text-overflow: ellipsis; white-space: nowrap; }
.music-dock__meta > span { overflow: hidden; color: var(--text-muted); font-size: .72rem; text-overflow: ellipsis; white-space: nowrap; }
.music-mini__host { position: fixed; top: 0; left: 0; width: 1px; height: 1px; overflow: hidden; opacity: 0; pointer-events: none; }
.music-mini__frame { display: block; width: 320px; height: 80px; border: 0; }
.music-mini__controls { display: flex; align-items: center; gap: 6px; margin-left: auto; }
.music-mini__btn { display: grid; width: 34px; height: 34px; place-items: center; border: 0; border-radius: 50%; background: transparent; color: var(--text-main); cursor: pointer; transition: background-color .16s var(--ease-standard), transform .16s var(--ease-standard); }
.music-mini__btn:hover, .music-mini__btn:focus-visible { background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); }
.music-mini__btn:active { transform: scale(.9); }
.music-mini__btn.is-main { width: 42px; height: 42px; background: var(--accent); color: #17120f; }
.music-mini__btn.is-main:hover, .music-mini__btn.is-main:focus-visible { background: color-mix(in srgb, var(--accent) 82%, #ffffff); color: #17120f; }
.music-eq--dock { flex: 0 0 auto; height: 18px; color: var(--accent); }
.music-daily-embed .music-mini__controls { margin-left: auto; }
.music-mini.is-paused .music-eq i, .music-dock.is-paused .music-eq i { animation-play-state: paused; opacity: .45; }
.music-dock__slot { position: absolute; right: 28px; bottom: 5px; left: 28px; height: 2px; background: #ffffff26; border-radius: 1px; overflow: hidden; }
.music-dock__slot-fill { height: 100%; background: var(--accent); transform-origin: left; transform: scaleX(0); transition: transform .25s linear; }
/* 形变转换：从胶囊位置绽放铺满整根顶栏 */
.music-dock-enter-active { transition: opacity .32s var(--ease-out-expo), transform .38s var(--ease-out-expo); }
.music-dock-leave-active { transition: opacity .2s var(--ease-standard), transform .2s var(--ease-standard); }
.music-dock-enter-from, .music-dock-leave-to { opacity: 0; transform: scaleX(.55) translateY(-8px); }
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
  .music-dock { top: 8px; gap: 8px; min-height: 52px; padding: 8px 12px 10px; width: calc(100vw - 16px); }
  .music-dock__cover { width: 38px; height: 38px; }
  .music-mini__btn { width: 28px; height: 28px; }
  .music-mini__btn.is-main { width: 34px; height: 34px; }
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
  .music-eq i { animation: none; transform: scaleY(.55); }
  .music-daily-pill__trigger.is-live .music-daily-pill__icon { animation: none; }
  .music-mini-enter-active, .music-mini-leave-active { transition: none; }
}
</style>
