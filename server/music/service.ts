import { randomBytes } from 'node:crypto';

import { createMusicMetadataCache, type MusicMetadataCache } from './cache.ts';
import { createApiEnhancedAdapter, MusicMetadataProviderError, type MusicMetadataAdapter } from './apiEnhancedAdapter.ts';
import { normalizeDailyRecommendations, shanghaiDate, type DailyMusicDocument } from './normalize.ts';

const DAY_MS = 86_400_000;
// 陈旧数据可对外服务的窗口（北京日），与缓存层快照保留天数一致。
const RETENTION_DAYS = 3;

export type MusicMetadataErrorCode = 'MUSIC_AUTH_REQUIRED' | 'MUSIC_METADATA_UNAVAILABLE';

export class MusicMetadataServiceError extends Error {
  code: MusicMetadataErrorCode;

  constructor(code: MusicMetadataErrorCode) {
    super(code === 'MUSIC_AUTH_REQUIRED'
      ? 'Music account authorization is required'
      : 'Music metadata is unavailable');
    this.name = 'MusicMetadataServiceError';
    this.code = code;
  }
}

function defaultRevision(): string {
  return randomBytes(16).toString('base64url');
}

function withinRetentionWindow(date: string | undefined, now: Date, withinDays = RETENTION_DAYS): boolean {
  const today = shanghaiDate(now);
  const earliest = shanghaiDate(new Date(now.getTime() - (withinDays - 1) * DAY_MS));
  return typeof date === 'string' && date >= earliest && date <= today;
}

export type MusicMetadataService = {
  getDaily(): Promise<DailyMusicDocument>;
  refreshIfOutdated(): Promise<DailyMusicDocument>;
};

export type MusicMetadataServiceOptions = {
  adapter?: MusicMetadataAdapter;
  cache?: MusicMetadataCache;
  now?: () => Date;
  createRevision?: () => string;
};

export function createMusicMetadataService({
  adapter = createApiEnhancedAdapter(),
  cache = createMusicMetadataCache(),
  now = () => new Date(),
  createRevision = defaultRevision,
}: MusicMetadataServiceOptions = {}): MusicMetadataService {
  if (!adapter || typeof adapter.checkLogin !== 'function' || typeof adapter.fetchDaily !== 'function') {
    throw new TypeError('adapter must expose checkLogin and fetchDaily');
  }
  if (!cache || typeof cache.readCurrent !== 'function' || typeof cache.writeCurrent !== 'function') {
    throw new TypeError('cache must expose readCurrent and writeCurrent');
  }
  if (typeof now !== 'function' || typeof createRevision !== 'function') {
    throw new TypeError('now and createRevision must be functions');
  }

  let refreshPromise: Promise<DailyMusicDocument> | null = null;
  // 刷新失败日志节流：provider 持续不可用时 getDaily 每次请求都会重试，
  // 不节流会把服务端日志刷满同一句告警。
  let lastWarnAt = 0;
  function warnRefreshFailure(message: string): void {
    const timestamp = Date.now();
    if (timestamp - lastWarnAt < 60_000) return;
    lastWarnAt = timestamp;
    console.warn(`[music] ${message}`);
  }

  async function refresh(cached: DailyMusicDocument | null, requestedAt: Date): Promise<DailyMusicDocument> {
    try {
      const login = await adapter.checkLogin();
      // required=false（固定歌单模式）不需要账号授权，跳过登录门禁。
      if (login.required !== false && login.loggedIn !== true) {
        throw new MusicMetadataServiceError('MUSIC_AUTH_REQUIRED');
      }
      const raw = await adapter.fetchDaily(30);
      const document = normalizeDailyRecommendations(raw, {
        now: requestedAt,
        revision: createRevision(),
      });
      await cache.writeCurrent(document);
      console.log(`[music] 每日推荐刷新成功：date=${document.date} tracks=${document.tracks.length}`);
      return document;
    } catch (error) {
      // 刷新失败：保留窗口内的旧缓存标记 stale 继续服务；过期或无缓存才报错。
      // 失败原因必须留痕（此前整条链路静默，stale 回退完全不可见）。
      // provider 明确回报「需要登录」时升级为授权错误，前端与运维据此提示换 cookie。
      const authFailure = error instanceof MusicMetadataServiceError
        ? error.code === 'MUSIC_AUTH_REQUIRED'
        : (error instanceof MusicMetadataProviderError && error.code === 'MUSIC_PROVIDER_AUTH_REQUIRED');
      const reason = error instanceof MusicMetadataServiceError
        ? error.code
        : ((error as { code?: string; message?: string })?.code ?? (error as Error)?.message ?? 'unknown error');
      warnRefreshFailure(`每日推荐刷新失败：${reason}`);
      if (cached && withinRetentionWindow(cached.date, requestedAt)) {
        warnRefreshFailure(`回退提供 ${cached.date} 的旧快照（响应 stale=true）`);
        return { ...cached, stale: true };
      }
      if (authFailure) {
        throw new MusicMetadataServiceError('MUSIC_AUTH_REQUIRED');
      }
      if (error instanceof MusicMetadataServiceError) {
        throw error;
      }
      throw new MusicMetadataServiceError('MUSIC_METADATA_UNAVAILABLE');
    }
  }

  function startRefresh(cached: DailyMusicDocument | null, requestedAt: Date): Promise<DailyMusicDocument> {
    if (!refreshPromise) {
      refreshPromise = refresh(cached, requestedAt).finally(() => {
        refreshPromise = null;
      });
    }
    return refreshPromise;
  }

  async function latestKnownDocument(requestedAt: Date): Promise<DailyMusicDocument | null> {
    let cached: DailyMusicDocument | null = null;
    try {
      cached = await cache.readCurrent();
    } catch {
      // 指针读取异常不阻断服务：继续尝试快照回退。
      cached = null;
    }
    if (cached) return cached;
    if (typeof cache.readRecentSnapshot === 'function') {
      return cache.readRecentSnapshot({ now: requestedAt });
    }
    return null;
  }

  return Object.freeze({
    async getDaily() {
      const requestedAt = now();
      const cached = await latestKnownDocument(requestedAt);
      if (cached?.date === shanghaiDate(requestedAt)) {
        return cached;
      }
      return startRefresh(cached, requestedAt);
    },

    /**
     * 定时调度入口：当日已有新鲜缓存时直接返回，不打扰 provider；
     * 否则与 getDaily 共享同一次合并刷新。
     */
    async refreshIfOutdated() {
      const requestedAt = now();
      const cached = await cache.readCurrent();
      if (cached?.date === shanghaiDate(requestedAt)) {
        return cached;
      }
      return startRefresh(cached ?? await latestKnownDocument(requestedAt), requestedAt);
    },
  });
}
