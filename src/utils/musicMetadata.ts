import { computed, ref, shallowRef, watch } from 'vue';

import { api } from '../services/api.ts';
import type { DailyMusicResponse, DailyMusicTrack } from '../types/models';

export type MusicMetadataLoadState = 'loading' | 'ready' | 'error';

export interface MusicPillPresentation {
  label: string;
  title: string;
  detail: string;
  count: number;
  playableCount: number;
  primaryTrack: DailyMusicTrack | null;
}

export function resolveMusicPillPresentation(
  state: MusicMetadataLoadState,
  document: DailyMusicResponse | null,
): MusicPillPresentation {
  if (state === 'loading') {
    return {
      label: '每日推荐',
      title: '正在同步',
      detail: '网易云音乐',
      count: 0,
      playableCount: 0,
      primaryTrack: null,
    };
  }

  if (state === 'error' || !document) {
    return {
      label: '每日推荐',
      title: '暂时离线',
      detail: '稍后自动重试',
      count: 0,
      playableCount: 0,
      primaryTrack: null,
    };
  }

  const primaryTrack = document.tracks.find((track) => track.playable)
    ?? document.tracks[0]
    ?? null;
  const playableCount = document.tracks.filter((track) => track.playable).length;

  return {
    label: '每日推荐',
    title: primaryTrack?.name ?? '今日歌单',
    detail: primaryTrack
      ? `${primaryTrack.artists.join(' / ')} · ${document.tracks.length} 首`
      : '今日暂无歌曲',
    count: document.tracks.length,
    playableCount,
    primaryTrack,
  };
}

export function formatMusicDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

const RETRY_BASE_DELAY_MS = 30_000;
const RETRY_MAX_DELAY_MS = 120_000;

// 与 server/music/normalize.js 的北京时间口径保持一致（en-CA 输出 YYYY-MM-DD）。
const SHANGHAI_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function currentShanghaiDate(now: Date = new Date()): string {
  return SHANGHAI_DATE_FORMATTER.format(now);
}

/**
 * 顶栏每日推荐的共享元数据仓库（模块级单例）。
 *
 * 双岛顶栏会同时挂载桌面桥接与移动端两个胶囊实例，且首页（双岛）与博客/
 * 编年史（单岛）之间切换时 v-if 分支会销毁重建组件。仓库保证：
 * - 并发请求合并，同一时刻只发出一次 /api/music/daily；
 * - 跨页面切换复用已加载数据，不再出现重复请求与“正在同步”闪烁；
 * - 加载失败后按文案承诺自动重试（30s 起步、封顶 2 分钟的退避），成功后复位。
 */
const dailyState = ref<MusicMetadataLoadState>('loading');
const dailyDocument = ref<DailyMusicResponse | null>(null);
let inflightLoad: Promise<void> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let retryAttempt = 0;

function clearRetryTimer() {
  if (retryTimer !== undefined) {
    clearTimeout(retryTimer);
    retryTimer = undefined;
  }
}

export function loadMusicDaily(): Promise<void> {
  if (inflightLoad) return inflightLoad;
  clearRetryTimer();
  dailyState.value = 'loading';
  inflightLoad = (async () => {
    try {
      dailyDocument.value = await api.fetchDailyMusic();
      dailyState.value = 'ready';
      retryAttempt = 0;
    } catch {
      dailyDocument.value = null;
      dailyState.value = 'error';
      const delay = Math.min(RETRY_BASE_DELAY_MS * 2 ** retryAttempt, RETRY_MAX_DELAY_MS);
      retryAttempt += 1;
      retryTimer = setTimeout(() => {
        retryTimer = undefined;
        void loadMusicDaily();
      }, delay);
    } finally {
      inflightLoad = null;
    }
  })();
  return inflightLoad;
}

/** 打开面板时调用：缓存属于昨天（北京时间）则静默换当日歌单。 */
export function refreshMusicDailyIfStale(): void {
  const cached = dailyDocument.value;
  if (dailyState.value === 'ready' && cached && cached.date !== currentShanghaiDate()) {
    void loadMusicDaily();
  }
}

export interface MusicDailyRepository {
  state: typeof dailyState;
  document: typeof dailyDocument;
  load: typeof loadMusicDaily;
  refreshIfStale: typeof refreshMusicDailyIfStale;
  liveRotating: typeof liveRotating;
  liveTrackId: typeof liveTrackId;
  livePaused: typeof livePaused;
  dockExpanded: typeof dockExpanded;
  setDockExpanded: typeof setDockExpanded;
  liveActiveTrack: typeof liveActiveTrack;
  liveSlotProgress: typeof liveSlotProgress;
  liveSlotRemainingMs: typeof liveSlotRemainingMs;
  liveToast: typeof liveToast;
  beginLiveTrial: typeof beginLiveTrial;
  skipLiveTrial: typeof skipLiveTrial;
  prevLiveTrial: typeof prevLiveTrial;
  toggleLivePause: typeof toggleLivePause;
  stopLiveTrial: typeof stopLiveTrial;
  claimMiniBar: typeof claimMiniBar;
  releaseMiniBar: typeof releaseMiniBar;
  isMiniBarOwner: typeof isMiniBarOwner;
}

export function useMusicDaily(): MusicDailyRepository {
  return {
    state: dailyState,
    document: dailyDocument,
    load: loadMusicDaily,
    refreshIfStale: refreshMusicDailyIfStale,
    liveRotating,
    liveTrackId,
    livePaused,
    dockExpanded,
    setDockExpanded,
    liveActiveTrack,
    liveSlotProgress,
    liveSlotRemainingMs,
    liveToast,
    beginLiveTrial,
    skipLiveTrial,
    prevLiveTrial,
    toggleLivePause,
    stopLiveTrial,
    claimMiniBar,
    releaseMiniBar,
    isMiniBarOwner,
  };
}

// —— 试听会话（模块级单例，脱离弹窗生命周期）：官方外链 iframe 无跨域回调，
// 无法感知自然播完或 VIP 试听截止，因此用固定槽位驱动切换。会话放在仓库层，
// 关闭弹窗/切换路由都不中断；顶栏胶囊、迷你条与页面氛围由同一份状态驱动。——
export const TRIAL_SLOT_MS = 37_000;
const OUTCHAIN_PLAYER_BASE = 'https://music.163.com/outchain/player?type=2&';

const liveRotating = ref(false);
const liveTrackId = ref<string | null>(null);
const livePaused = ref(false);
// 沉浸式顶栏条的展开态：开始试听自动展开；可收起回胶囊（声源独立宿主不受影响）
const dockExpanded = ref(true);
const liveSlotTotalMs = ref(0);
const liveSlotRemainingMs = ref(0);
const liveToast = ref<string | null>(null);
let slotTimer: ReturnType<typeof setTimeout> | undefined;
let slotTicker: ReturnType<typeof setInterval> | undefined;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let slotStartedAt = 0;

/** 迷你条在多个胶囊实例间唯一归属：后挂载者持有，卸载即让位。 */
const miniBarOwner = shallowRef<symbol | null>(null);

export function buildOutchainEmbedUrl(track: DailyMusicTrack, height = 86): string | null {
  const songId = /id=(\d+)/.exec(track.externalUrl)?.[1];
  if (!songId) return null;
  return `${OUTCHAIN_PLAYER_BASE}id=${songId}&auto=1&height=${height}&size=small`;
}

const liveActiveTrack = computed(() =>
  dailyDocument.value?.tracks.find((track) => track.trackId === liveTrackId.value) ?? null,
);

const liveSlotProgress = computed(() => {
  if (!liveRotating.value || liveSlotTotalMs.value <= 0) return 0;
  const elapsed = Date.now() - slotStartedAt;
  return Math.min(1, Math.max(0, elapsed / liveSlotTotalMs.value));
});

function showLiveToast(message: string) {
  liveToast.value = message;
  if (toastTimer !== undefined) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    liveToast.value = null;
    toastTimer = undefined;
  }, 2600);
}

function clearLiveSchedule() {
  if (slotTimer !== undefined) {
    clearTimeout(slotTimer);
    slotTimer = undefined;
  }
  if (slotTicker !== undefined) {
    clearInterval(slotTicker);
    slotTicker = undefined;
  }
}

function armLiveSlot(track: DailyMusicTrack) {
  clearLiveSchedule();
  // 非会员可整曲的歌（官方 fee 判定）放全曲时长+缓冲；会员歌只有约 30 秒试听，
  // 槽位取短值尽快切下一首。跨域 iframe 无结束事件，到点切换是唯一可行机制。
  const total = track.fullPlay
    ? Math.min(track.durationMs + 6_000, 720_000)
    : Math.min(Math.max(track.durationMs, 1_000), TRIAL_SLOT_MS);
  liveSlotTotalMs.value = total;
  slotStartedAt = Date.now();
  liveSlotRemainingMs.value = total;
  // 低频心跳仅驱动倒计时与槽位刻度；到点仍由一次性定时器精确触发。
  slotTicker = setInterval(() => {
    liveSlotRemainingMs.value = Math.max(0, liveSlotTotalMs.value - (Date.now() - slotStartedAt));
  }, 250);
  slotTimer = setTimeout(() => {
    slotTimer = undefined;
    showLiveToast('试听结束，自动切到下一首');
    advanceLiveTrial();
  }, total);
}

export function beginLiveTrial(track: DailyMusicTrack): void {
  if (!track.playable) return;
  liveRotating.value = true;
  livePaused.value = false;
  dockExpanded.value = true;
  liveTrackId.value = track.trackId;
  armLiveSlot(track);
}

function advanceLiveTrial(): void {
  const queue = (dailyDocument.value?.tracks ?? []).filter((track) => track.playable);
  if (!liveRotating.value || queue.length === 0) {
    stopLiveTrial('queue-end');
    return;
  }
  const currentIndex = queue.findIndex((track) => track.trackId === liveTrackId.value);
  const next = queue.slice(currentIndex + 1)[0];
  if (!next) {
    stopLiveTrial('queue-end');
    showLiveToast('本轮试听到此为止');
    return;
  }
  liveTrackId.value = next.trackId;
  armLiveSlot(next);
}

export function skipLiveTrial(): void {
  if (!liveRotating.value) {
    showLiveToast('先点一首歌曲开始试听');
    return;
  }
  const queue = (dailyDocument.value?.tracks ?? []).filter((track) => track.playable);
  const currentIndex = queue.findIndex((track) => track.trackId === liveTrackId.value);
  const next = queue.slice(currentIndex + 1)[0];
  if (!next) {
    showLiveToast('已经是最后一首');
    return;
  }
  liveTrackId.value = next.trackId;
  // 暂听中切歌只换目标，不重新出声；续听时从新曲目开头开始。
  if (livePaused.value) return;
  clearLiveSchedule();
  armLiveSlot(next);
}

export function prevLiveTrial(): void {
  if (!liveRotating.value) return;
  const queue = (dailyDocument.value?.tracks ?? []).filter((track) => track.playable);
  const currentIndex = queue.findIndex((track) => track.trackId === liveTrackId.value);
  const prev = currentIndex > 0 ? queue[currentIndex - 1] : null;
  if (!prev) {
    showLiveToast('已经是第一首');
    return;
  }
  liveTrackId.value = prev.trackId;
  if (livePaused.value) return;
  clearLiveSchedule();
  armLiveSlot(prev);
}

/**
 * 暂听：卸载官方 iframe（静音）并冻结槽位时钟；续听时同曲从头开始
 * （跨域 iframe 无 seek，试听片段本就只有约 30 秒）。
 */
export function pauseLiveTrial(): void {
  if (!liveRotating.value || livePaused.value) return;
  livePaused.value = true;
  clearLiveSchedule();
}

export function resumeLiveTrial(): void {
  const track = liveActiveTrack.value;
  if (!track || !livePaused.value) return;
  livePaused.value = false;
  armLiveSlot(track);
}

export function toggleLivePause(): void {
  if (livePaused.value) resumeLiveTrial();
  else pauseLiveTrial();
}

export function stopLiveTrial(reason: 'manual' | 'queue-end' = 'manual'): void {
  const wasRotating = liveRotating.value;
  liveRotating.value = false;
  livePaused.value = false;
  clearLiveSchedule();
  liveSlotRemainingMs.value = 0;
  if (wasRotating && reason === 'manual') showLiveToast('已停止试听');
}

export function claimMiniBar(token: symbol): void {
  miniBarOwner.value = token;
}

export function setDockExpanded(value: boolean): void {
  dockExpanded.value = value;
}

export function releaseMiniBar(token: symbol): void {
  if (miniBarOwner.value === token) miniBarOwner.value = null;
}

export function isMiniBarOwner(token: symbol) {
  return computed(() => miniBarOwner.value === token);
}

// 试听进行态同步到页面根节点：全局样式据此驱动整站氛围光晕。
watch(liveRotating, (active) => {
  if (typeof document === 'undefined') return;
  if (active) document.documentElement.dataset.musicLive = 'on';
  else delete document.documentElement.dataset.musicLive;
}, { immediate: true });
