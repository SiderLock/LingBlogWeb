import { computed, ref, shallowRef, watch } from 'vue';

import { api } from '../services/api.ts';
import type { DailyMusicResponse, DailyMusicTrack, MusicExternalSource } from '../types/models';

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
      // 声源映射惰性跟随：歌单就绪后异步解析 B 站匹配，不阻塞首屏。
      void loadMusicSources();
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
  externalSources: typeof externalSources;
  loadMusicSources: typeof loadMusicSources;
  getExternalSource: typeof getExternalSource;
  liveRotating: typeof liveRotating;
  liveTrackId: typeof liveTrackId;
  livePaused: typeof livePaused;
  livePlan: typeof livePlan;
  liveActiveTrack: typeof liveActiveTrack;
  liveSlotProgress: typeof liveSlotProgress;
  liveSlotRemainingMs: typeof liveSlotRemainingMs;
  liveReconnecting: typeof liveReconnecting;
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
    externalSources,
    loadMusicSources,
    getExternalSource,
    liveRotating,
    liveTrackId,
    livePaused,
    livePlan,
    liveActiveTrack,
    liveSlotProgress,
    liveSlotRemainingMs,
    liveReconnecting,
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
const MAX_SLOT_MS = 720_000;
const OUTCHAIN_PLAYER_BASE = 'https://music.163.com/outchain/player?type=2&';

/** 单曲的出声方案：用哪个官方外嵌、出声多久。 */
export interface LivePlaybackPlan {
  kind: 'netease-outchain' | 'bilibili-embed';
  url: string;
  totalMs: number;
}

const liveRotating = ref(false);
const liveTrackId = ref<string | null>(null);
const livePaused = ref(false);
// 当前曲目生效的出声方案：开始试听/切歌时按声源映射解析一次，之后不再热切换
// （会话中途换源会打断出声，体验突兀）。
const livePlan = shallowRef<LivePlaybackPlan | null>(null);
// 沉浸式顶栏条的展开态：开始试听自动展开；可收起回胶囊（声源独立宿主不受影响）
const liveSlotTotalMs = ref(0);
const liveSlotRemainingMs = ref(0);
const liveToast = ref<string | null>(null);
let slotTimer: ReturnType<typeof setTimeout> | undefined;
let slotTicker: ReturnType<typeof setInterval> | undefined;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let slotStartedAt = 0;

// —— 第二声源：B 站官方外嵌映射（trackId → 匹配结果）。服务端公开检索解析并
// 按 playlistRevision 缓存；前端惰性加载，失败静默降级为纯网易外链。——
const externalSources = shallowRef<Record<string, MusicExternalSource>>({});
let inflightSources: Promise<void> | null = null;

async function loadMusicSources(): Promise<void> {
  if (inflightSources) return inflightSources;
  const request = (async () => {
    // 失败延迟重试一次：冷启动检索可能超出首屏等待窗口，服务端缓存热身后即可成功。
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await api.fetchMusicSources();
        const map: Record<string, MusicExternalSource> = {};
        for (const [trackId, source] of Object.entries(response.sources ?? {})) {
          if (source) map[trackId] = source;
        }
        externalSources.value = map;
        return;
      } catch {
        if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 4_000));
      }
    }
    // 两次都失败：保持空映射，所有曲目回退网易外链，不阻塞主功能。
  })();
  inflightSources = request;
  // 完成后释放句柄：换日刷新等后续调用可以重新发起，而不是命中已结束的 Promise。
  void request.finally(() => {
    if (inflightSources === request) inflightSources = null;
  });
  return request;
}

function getExternalSource(trackId: string): MusicExternalSource | null {
  return externalSources.value[trackId] ?? null;
}

/** 迷你条在多个胶囊实例间唯一归属：后挂载者持有，卸载即让位。 */
const miniBarOwner = shallowRef<symbol | null>(null);

export function buildOutchainEmbedUrl(track: DailyMusicTrack, height = 86): string | null {
  const songId = /id=(\d+)/.exec(track.externalUrl)?.[1];
  if (!songId) return null;
  return `${OUTCHAIN_PLAYER_BASE}id=${songId}&auto=1&height=${height}&size=small`;
}

/** B 站官方外嵌：整曲出声的第二声源（官方 player 页，非直链）。 */
export function buildBilibiliEmbedUrl(source: Pick<MusicExternalSource, 'bvid'>): string {
  const params = new URLSearchParams({ bvid: source.bvid, autoplay: '1', danmaku: '0' });
  return `https://player.bilibili.com/player.html?${params.toString()}`;
}

/**
 * 解析单曲出声方案：
 * 1. B 站有高置信匹配 → B 站官方外嵌整曲（时长+缓冲）；
 * 2. 否则网易可播 → 官方外链（非会员整曲歌按全曲时长，会员歌 ~30s 试听片段）；
 * 3. 都不行 → null（不可出声）。
 * 方案在开始试听/切歌时刻解析一次，会话中途不热切换。
 */
function resolveLivePlayback(track: DailyMusicTrack): LivePlaybackPlan | null {
  const source = externalSources.value[track.trackId];
  if (source) {
    return {
      kind: 'bilibili-embed',
      url: buildBilibiliEmbedUrl(source),
      totalMs: Math.min(Math.max(source.durationMs + 8_000, 1_000), MAX_SLOT_MS),
    };
  }
  if (!track.playable) return null;
  // 非会员可整曲的歌（官方 fee 判定）放全曲时长+缓冲；会员歌只有约 30 秒试听，
  // 槽位取短值尽快切下一首。跨域 iframe 无结束事件，到点切换是唯一可行机制。
  const total = track.fullPlay
    ? Math.min(track.durationMs + 6_000, MAX_SLOT_MS)
    : Math.min(Math.max(track.durationMs, 1_000), TRIAL_SLOT_MS);
  const url = buildOutchainEmbedUrl(track);
  return url ? { kind: 'netease-outchain', url, totalMs: total } : null;
}

/** 可出声队列：网易可播或有 B 站匹配的曲目都算。 */
function eligibleTracks(): DailyMusicTrack[] {
  return (dailyDocument.value?.tracks ?? []).filter((track) => resolveLivePlayback(track) !== null);
}

const liveActiveTrack = computed(() =>
  dailyDocument.value?.tracks.find((track) => track.trackId === liveTrackId.value) ?? null,
);

const liveSlotProgress = computed(() => {
  if (!liveRotating.value || liveSlotTotalMs.value <= 0) return 0;
  // 从响应式的剩余毫秒推导，而不是 Date.now()：computed 只追踪响应式依赖，
  // 直接用 Date.now() 会让刻度环冻结在最后一次失效时的值。
  return Math.min(1, Math.max(0, 1 - liveSlotRemainingMs.value / liveSlotTotalMs.value));
});

// —— 声源重连态：起播/续播/切歌后 iframe 需要重新加载才有声。跨域拿不到播放
// 事件，以元素 load 事件近似"可出声"；期间甲板给出诚实反馈（转轴指示），
// 而不是均衡器照跳、声音却还没接上让续播显得失灵。——
const liveReconnecting = ref(false);
let reconnectFallbackTimer: ReturnType<typeof setTimeout> | undefined;

function markLiveReconnecting() {
  liveReconnecting.value = true;
  if (reconnectFallbackTimer !== undefined) clearTimeout(reconnectFallbackTimer);
  // 兜底：个别场景 iframe 不派发 load（如被策略拦截），超时解除避免永久转圈。
  reconnectFallbackTimer = setTimeout(() => {
    liveReconnecting.value = false;
    reconnectFallbackTimer = undefined;
  }, 8_000);
}

function settleLiveReconnecting() {
  liveReconnecting.value = false;
  if (reconnectFallbackTimer !== undefined) {
    clearTimeout(reconnectFallbackTimer);
    reconnectFallbackTimer = undefined;
  }
}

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

function armLiveSlot(plan: LivePlaybackPlan) {
  clearLiveSchedule();
  liveSlotTotalMs.value = plan.totalMs;
  slotStartedAt = Date.now();
  liveSlotRemainingMs.value = plan.totalMs;
  // 低频心跳仅驱动倒计时与槽位刻度；到点仍由一次性定时器精确触发。
  slotTicker = setInterval(() => {
    liveSlotRemainingMs.value = Math.max(0, liveSlotTotalMs.value - (Date.now() - slotStartedAt));
  }, 250);
  slotTimer = setTimeout(() => {
    slotTimer = undefined;
    showLiveToast('试听结束，自动切到下一首');
    advanceLiveTrial();
  }, plan.totalMs);
}

export function beginLiveTrial(track: DailyMusicTrack): void {
  const plan = resolveLivePlayback(track);
  if (!plan) {
    // 入口理论上已过滤；兜底提示避免"点了没反应"的静默失败。
    showLiveToast('这首暂时没有可用的试听来源');
    return;
  }
  liveRotating.value = true;
  livePaused.value = false;
  liveTrackId.value = track.trackId;
  livePlan.value = plan;
  armLiveSlot(plan);
}

function advanceLiveTrial(): void {
  const queue = eligibleTracks();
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
  const plan = resolveLivePlayback(next);
  if (!plan) {
    stopLiveTrial('queue-end');
    return;
  }
  liveTrackId.value = next.trackId;
  livePlan.value = plan;
  armLiveSlot(plan);
}

export function skipLiveTrial(): void {
  if (!liveRotating.value) {
    showLiveToast('先点一首歌曲开始试听');
    return;
  }
  const queue = eligibleTracks();
  const currentIndex = queue.findIndex((track) => track.trackId === liveTrackId.value);
  const next = queue.slice(currentIndex + 1)[0];
  if (!next) {
    showLiveToast('已经是最后一首');
    return;
  }
  const plan = resolveLivePlayback(next);
  if (!plan) return;
  liveTrackId.value = next.trackId;
  livePlan.value = plan;
  // 暂听中切歌只换目标，不重新出声；续听时从新曲目开头开始。
  if (livePaused.value) return;
  clearLiveSchedule();
  armLiveSlot(plan);
}

export function prevLiveTrial(): void {
  if (!liveRotating.value) return;
  const queue = eligibleTracks();
  const currentIndex = queue.findIndex((track) => track.trackId === liveTrackId.value);
  const prev = currentIndex > 0 ? queue[currentIndex - 1] : null;
  if (!prev) {
    showLiveToast('已经是第一首');
    return;
  }
  const plan = resolveLivePlayback(prev);
  if (!plan) return;
  liveTrackId.value = prev.trackId;
  livePlan.value = plan;
  if (livePaused.value) return;
  clearLiveSchedule();
  armLiveSlot(plan);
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
  const plan = livePlan.value;
  if (!plan || !livePaused.value) return;
  livePaused.value = false;
  armLiveSlot(plan);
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
  livePlan.value = null;
  if (wasRotating && reason === 'manual') showLiveToast('已停止试听');
}

export function claimMiniBar(token: symbol): void {
  miniBarOwner.value = token;
}


export function releaseMiniBar(token: symbol): void {
  if (miniBarOwner.value === token) miniBarOwner.value = null;
}

export function isMiniBarOwner(token: symbol) {
  return computed(() => miniBarOwner.value === token);
}

// 试听进行态同步到页面根节点：全局样式据此驱动整站氛围光晕与底部快捷舱联动。
// 三态：无属性 = 空闲；"on" = 出声中；"paused" = 暂听（联动动效冻结、姿态保留，
// 与顶栏均衡器条的冻结语义一致）。开/暂/停都由同一份会话状态翻转，两侧时机零偏差。
watch([liveRotating, livePaused], ([active, paused]) => {
  if (typeof document === 'undefined') return;
  if (!active) {
    delete document.documentElement.dataset.musicLive;
    return;
  }
  document.documentElement.dataset.musicLive = paused ? 'paused' : 'on';
}, { immediate: true });

// —— 声源宿主：模块级单例，直接挂 body，脱离任何组件树。——
// 旧实现把 iframe 放在 MusicDailyPill 的 Teleport 里：首页双岛 ⇄ 博客/编年史
// 单岛切换时整个 nav 分支销毁重建，iframe 跟着实例被拆掉重装，跨页面必然重新出声。
// 宿主常驻后路由切换只换 UI；是否持有迷你条（可见甲板归属）不再影响出声，
// 出声与否只由会话状态决定：liveRotating && !livePaused && livePlan。
const LIVE_FRAME_HOST_ID = 'dsh-live-frame-host';
let liveFrame: HTMLIFrameElement | null = null;
let liveFrameSrc = '';

function ensureLiveFrameHost(): HTMLDivElement {
  const existing = document.getElementById(LIVE_FRAME_HOST_ID);
  if (existing instanceof HTMLDivElement) return existing;
  const host = document.createElement('div');
  host.id = LIVE_FRAME_HOST_ID;
  host.setAttribute('aria-hidden', 'true');
  // 与旧 .music-audio-host 同款几何：1px 隐形、不拦截交互、不参与布局。
  host.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;';
  document.body.appendChild(host);
  return host;
}

function teardownLiveFrame() {
  liveFrame?.remove();
  liveFrame = null;
  liveFrameSrc = '';
}

function syncLiveFrame() {
  if (typeof document === 'undefined' || !document.body) return;
  const plan = livePlan.value;
  if (!liveRotating.value || livePaused.value || !plan) {
    // 暂听 = 卸帧静默（与旧行为一致）；续听时同曲从头开始。
    teardownLiveFrame();
    settleLiveReconnecting();
    return;
  }
  if (!liveFrame) {
    liveFrame = document.createElement('iframe');
    liveFrame.setAttribute('allow', 'autoplay; encrypted-media');
    liveFrame.setAttribute('referrerpolicy', 'no-referrer');
    liveFrame.style.cssText = 'display:block;width:320px;height:80px;border:0;';
    ensureLiveFrameHost().appendChild(liveFrame);
    liveFrameSrc = '';
  }
  if (liveFrameSrc !== plan.url) {
    // 换曲/换源/续听重装：直接换 src 重载（宿主不可见，无白闪顾虑）。
    markLiveReconnecting();
    liveFrame.addEventListener('load', settleLiveReconnecting, { once: true });
    liveFrame.src = plan.url;
    liveFrameSrc = plan.url;
  }
}

watch(
  [liveRotating, livePaused, () => livePlan.value?.url ?? ''],
  (next, prev) => {
    syncLiveFrame();
    // 切歌广播：前后都有声源且 url 变化才算切歌（起播/停止不广播）。
    // 快捷舱颜文字监听该事件做联动反应，避免直接 import 音乐模块越界。
    const [, , nextUrl] = next;
    const [, , prevUrl] = prev;
    if (nextUrl && prevUrl && nextUrl !== prevUrl && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('dsh-music-cue', { detail: { kind: livePlan.value?.kind ?? '' } }));
    }
  },
);
