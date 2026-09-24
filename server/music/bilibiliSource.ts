import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// —— B 站官方外嵌声源解析器 ——
// 每日歌曲里网易侧不可播/仅试听的曲目，若在 B 站能高置信匹配到同名同长视频，
// 则改用 B 站官方外嵌页面（player.bilibili.com）整曲出声；匹配不到回退网易外链。
// 只使用官方外嵌页面与公开检索接口，不做任何媒体流的取直链转发。
//
// 风控要点（实测）：检索接口必须带 buvid3+buvid4 配对 cookie 才稳定放行，
// 配对值从官方 finger/spi 端点获取；仅带首页 buvid3 会被 -412 拦截。

const MODULE_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CACHE_DIRECTORY = path.resolve(MODULE_DIRECTORY, '../../data/cache/music');
const CACHE_FILE_NAME = 'bilibili-sources.json';

const HOME_URL = 'https://www.bilibili.com/';
const SPI_URL = 'https://api.bilibili.com/x/frontend/finger/spi';
const NAV_URL = 'https://api.bilibili.com/x/web-interface/nav';
const SEARCH_URL = 'https://api.bilibili.com/x/web-interface/search/type';
const REQUEST_TIMEOUT_MS = 8_000;
const WBI_KEY_TTL_MS = 6 * 60 * 60 * 1000;

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

// 时长置信窗：±8s 内视为同一录音室版本（exact），±16s 内仅作宽松档。
const EXACT_DURATION_TOLERANCE_MS = 8_000;
const LOOSE_DURATION_TOLERANCE_MS = 16_000;

// 负向信号：标题命中这些词基本是翻唱/教学/变体，即使时长吻合也不可信。
const NON_MASTER_TITLE_PATTERN =
  /翻唱|翻弹|cover|remix|remake|slowed|sped\s*up|教程|教学|乐谱|钢琴|吉他|尤克里里|鼓谱|伴奏|消音|八音盒|铃声|卡点|纯音乐|instrumental|karaoke|mashup/i;

// WBI 签名用的固定重排表（B 站前端公开算法，与官方 web 端一致）。
const MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49,
  33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40,
  61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11,
  36, 20, 34, 44, 52,
];

/** 去掉搜索结果标题里的关键词高亮标记。 */
export function stripEmTags(title: unknown): string {
  return String(title ?? '').replace(/<em[^>]*>/g, '').replace(/<\/em>/g, '').trim();
}

/** "M:SS" / "MM:SS" / "HH:MM:SS" → 毫秒；无法解析返回 null。 */
export function parseLengthToMs(length: unknown): number | null {
  if (typeof length !== 'string') return null;
  const parts = length.split(':').map((part) => Number.parseInt(part, 10));
  if (parts.some((part) => !Number.isInteger(part)) || parts.length < 2 || parts.length > 3) {
    return null;
  }
  const seconds = parts.reduce((total, part) => total * 60 + part, 0);
  return seconds > 0 ? seconds * 1000 : null;
}

/** 匹配归一化：小写、去空白与中英文标点，保留字母数字与 CJK。 */
export function normalizeForMatch(value: unknown): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '')
    .trim();
}

/** 由 img/sub key 计算 wbi mixin key（截取重排后前 32 位）。 */
export function computeMixinKey(imgKey: string, subKey: string): string {
  const combined = `${imgKey}${subKey}`;
  return MIXIN_KEY_ENC_TAB.reduce((acc, index) => acc + (combined[index] ?? ''), '').slice(0, 32);
}

/**
 * 生成带 wbi 签名的检索查询串（纯函数，便于测试）。
 * 返回 URLSearchParams：原参数按字典序排列 + wts + w_rid。
 */
export function signSearchParams(params: Record<string, string>, imgKey: string, subKey: string, { timestamp = Date.now() / 1000 }: { timestamp?: number } = {}): URLSearchParams {
  const mixinKey = computeMixinKey(imgKey, subKey);
  const wts = Math.floor(timestamp);
  const entries = Object.entries({ ...params, wts })
    .map(([key, value]) => [String(key), String(value).replace(/[!'()*]/g, '')])
    .sort(([a], [b]) => a.localeCompare(b));
  const canonical = entries.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&');
  const wRid = createHash('md5').update(canonical + mixinKey).digest('hex');
  const result = new URLSearchParams();
  for (const [key, value] of entries) result.set(key, value);
  result.set('w_rid', wRid);
  return result;
}

/** 检索结果项的时长字段是 duration（"4:30"）；兼容旧的 length 字段名。 */
function readItemDurationMs(item: Record<string, unknown>): number | null {
  return parseLengthToMs(item?.duration) ?? parseLengthToMs(item?.length);
}

/** 歌手名变体：B 站标题常省略"得/的/地"（如 买辣椒也得用券 → 买辣椒也用券）。 */
export function artistNameVariants(artist: string): string[] {
  const base = normalizeForMatch(artist);
  if (!base) return [];
  const loose = base.replace(/[得的地]/g, '');
  return loose === base ? [base] : [base, loose];
}

/**
 * 从检索结果中挑选与每日曲目最可信的匹配。
 * 规则：
 * 1. 归一化标题必须含歌名；
 * 2. 歌手信号成立（标题或 UP 主含任一歌手，含省略虚词变体）；
 * 3. 标题不含翻唱/教学等负向信号；
 * 4. 时长差 ±8s 为 exact 档，±16s 为宽松档，其余拒绝。
 */
export function pickBestVideo(items: Array<Record<string, unknown>>, track: { name: string; artists: string[]; durationMs: number }): Record<string, unknown> | null {
  const normName = normalizeForMatch(track.name);
  if (normName.length < 2 || !Array.isArray(items)) return null;
  const artistVariants = (track.artists ?? []).flatMap((artist) => artistNameVariants(artist));
  let best: Record<string, unknown> | null = null;
  let bestDelta = Number.POSITIVE_INFINITY;
  let bestExact = false;
  for (const item of items) {
    if (!item?.bvid) continue;
    const title = stripEmTags(item.title);
    const normTitle = normalizeForMatch(title);
    if (!normTitle.includes(normName)) continue;
    if (NON_MASTER_TITLE_PATTERN.test(title)) continue;
    const author = normalizeForMatch(item.author);
    const artistSignal = artistVariants.length === 0
      || artistVariants.some((artist) => normTitle.includes(artist) || author.includes(artist));
    if (!artistSignal) continue;

    const durationMs = readItemDurationMs(item);
    if (durationMs === null) continue;
    const delta = Math.abs(durationMs - Number(track.durationMs));
    if (delta > LOOSE_DURATION_TOLERANCE_MS) continue;

    const exact = delta <= EXACT_DURATION_TOLERANCE_MS;
    // 排序规则：exact 档恒优于宽松档；同档内时长差更小者胜。
    if (best === null
      || (exact && bestExact !== true)
      || (exact === bestExact && delta < bestDelta)) {
      best = {
        kind: 'bilibili',
        bvid: item.bvid,
        title,
        author: typeof item.author === 'string' ? item.author : '',
        durationMs,
        matchedBy: exact ? 'exact-duration' : 'duration-window',
      };
      bestDelta = delta;
      bestExact = exact;
    }
  }
  return best;
}

function createFetchJson({ fetchImpl }: { fetchImpl: (...args: any[]) => Promise<any> }) {
  return async function fetchJson(url: string, { headers = {}, timeoutMs = REQUEST_TIMEOUT_MS }: { headers?: Record<string, string>; timeoutMs?: number } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, {
        headers: { 'user-agent': USER_AGENT, referer: HOME_URL, ...headers },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      if (payload?.code !== 0) throw new Error(`code ${payload?.code}`);
      return payload.data;
    } finally {
      clearTimeout(timer);
    }
  };
}

export function createBilibiliSourceResolver({
  fetchImpl = (...args: any[]) => (fetch as any)(...args),
  cacheDirectory = DEFAULT_CACHE_DIRECTORY,
  now = () => new Date(),
  concurrency = 5,
}: {
  fetchImpl?: (...args: any[]) => Promise<any>;
  cacheDirectory?: string;
  now?: () => Date;
  concurrency?: number;
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl must be a function');

  const fetchJson = createFetchJson({ fetchImpl });
  let sessionCookie = '';
  let sessionCookieFailed = false;
  let wbiCache: { keys: { imgKey: string; subKey: string } | null; expiresAt: number } = { keys: null, expiresAt: 0 };

  /**
   * 会话 cookie：首页拿初始 buvid3，再经官方 finger/spi 换取 buvid3/buvid4 配对。
   * 实测配对 cookie 是检索接口不被 -412 拦截的关键。
   */
  async function ensureSessionCookie() {
    if (sessionCookie || sessionCookieFailed) return sessionCookie;
    try {
      const homeResponse = await fetchImpl(HOME_URL, {
        headers: { 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const homeBuvid = (homeResponse.headers.getSetCookie?.() ?? [])
        .find((cookie) => cookie.startsWith('buvid3='))
        ?.split(';')[0] ?? '';
      let paired = '';
      try {
        const spiData = await fetchJson(SPI_URL, { headers: homeBuvid ? { cookie: homeBuvid } : {} });
        if (spiData?.b_3 && spiData?.b_4) {
          paired = `buvid3=${spiData.b_3}; buvid4=${spiData.b_4}`;
        }
      } catch {
        // spi 失败退回单 buvid3：部分网络环境下仍可用。
      }
      sessionCookie = [paired || homeBuvid, 'b_nut=1'].join('; ');
    } catch {
      sessionCookie = '';
      sessionCookieFailed = true;
    }
    return sessionCookie;
  }

  async function loadWbiKeys(): Promise<{ imgKey: string; subKey: string }> {
    if (wbiCache.keys && Date.now() < wbiCache.expiresAt) return wbiCache.keys;
    // 注意：匿名调用 nav 会返回 code -101（未登录），但 wbi_img 密钥照常下发，
    // 因此这里不能用严格 code===0 的 fetchJson，只要求拿到密钥即可。
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetchImpl(NAV_URL, {
        headers: { 'user-agent': USER_AGENT, referer: HOME_URL },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload: any = await response.json();
      const imgUrl = String(payload?.data?.wbi_img?.img_url ?? '');
      const subUrl = String(payload?.data?.wbi_img?.sub_url ?? '');
      const imgKey = path.basename(imgUrl).replace(/\.[a-z]+$/i, '');
      const subKey = path.basename(subUrl).replace(/\.[a-z]+$/i, '');
      if (!imgKey || !subKey) throw new Error('wbi keys unavailable');
      wbiCache = { keys: { imgKey, subKey }, expiresAt: Date.now() + WBI_KEY_TTL_MS };
      return { imgKey, subKey };
    } finally {
      clearTimeout(timer);
    }
  }

  async function searchVideos(keyword) {
    const [{ imgKey, subKey }, cookie] = await Promise.all([loadWbiKeys(), ensureSessionCookie()]);
    const query = signSearchParams(
      { search_type: 'video', keyword },
      imgKey,
      subKey,
      { timestamp: now().getTime() / 1000 },
    );
    const data = await fetchJson(`${SEARCH_URL}?${query.toString()}`, {
      headers: cookie ? { cookie } : {},
    });
    return Array.isArray(data?.result) ? data.result : [];
  }

  async function readCache(revision) {
    try {
      const raw = JSON.parse(await readFile(path.join(cacheDirectory, CACHE_FILE_NAME), 'utf8'));
      if (raw?.revision === revision && raw.sources && typeof raw.sources === 'object') {
        return raw.sources;
      }
    } catch {
      // 无缓存或半截文件：当作未命中重新解析。
    }
    return null;
  }

  async function writeCache(revision, date, sources) {
    const target = path.join(cacheDirectory, CACHE_FILE_NAME);
    const temporary = `${target}.${process.pid}.tmp`;
    try {
      await mkdir(cacheDirectory, { recursive: true });
      await writeFile(temporary, `${JSON.stringify({ revision, date, fetchedAt: now().toISOString(), sources })}\n`, 'utf8');
      await rename(temporary, target);
    } catch {
      await rm(temporary, { force: true }).catch(() => undefined);
      // 缓存写失败不影响主流程：声源解析结果仍随响应返回。
    }
  }

  function mapLimit(items, limit, worker) {
    const results = new Array(items.length);
    let cursor = 0;
    async function lane() {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        results[index] = await worker(items[index], index);
      }
    }
    return Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  }

  /**
   * 解析整份每日文档的声源映射：{ [trackId]: source | null }。
   * - 同 playlistRevision 命中磁盘缓存直接返回；
   * - 缓存缺失的曲目逐曲检索（null=确认无匹配，可缓存；
   *   检索异常不写入缓存，下次调用自动补查，避免瞬时故障污染整日结果）。
   */
  async function resolveDocument(document) {
    if (!document?.playlistRevision || !Array.isArray(document.tracks)) {
      return { date: document?.date ?? '', playlistRevision: document?.playlistRevision ?? '', sources: {} };
    }
    const { playlistRevision, date } = document;
    const cached = await readCache(playlistRevision) ?? {};
    const pendingTracks = document.tracks.filter((track) => cached[track.trackId] === undefined);

    if (pendingTracks.length > 0) {
      const outcomes = {};
      await mapLimit(pendingTracks, concurrency, async (track) => {
        const keyword = `${track.name} ${(track.artists?.[0] ?? '')}`.trim();
        try {
          const items = await searchVideos(keyword);
          outcomes[track.trackId] = { value: pickBestVideo(items, track) };
        } catch {
          // 检索异常：标记为 error，不写入磁盘缓存，留待下次调用补查。
          outcomes[track.trackId] = { error: true };
        }
      });
      const cacheable = { ...cached };
      const responseSources = { ...cached };
      for (const track of pendingTracks) {
        const outcome = outcomes[track.trackId];
        if (!outcome || outcome.error) {
          responseSources[track.trackId] = null; // 响应完整，但缓存留空待补查
        } else {
          cacheable[track.trackId] = outcome.value;
          responseSources[track.trackId] = outcome.value;
        }
      }
      await writeCache(playlistRevision, date, cacheable);
      return { date, playlistRevision, sources: responseSources };
    }

    return { date, playlistRevision, sources: cached };
  }

  return Object.freeze({ resolveDocument });
}
