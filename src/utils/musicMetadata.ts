import { ref } from 'vue';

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
}

export function useMusicDaily(): MusicDailyRepository {
  return {
    state: dailyState,
    document: dailyDocument,
    load: loadMusicDaily,
    refreshIfStale: refreshMusicDailyIfStale,
  };
}
