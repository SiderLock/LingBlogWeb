import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// —— B 站官方外嵌声源解析器 ——
// 每日歌曲里网易侧不可播/仅试听的曲目，若在 B 站能高置信匹配到同名同长视频，
// 则改用 B 站官方外嵌播放器（player.bilibili.com）整曲出声；匹配不到回退网易外链。
// 只使用官方外嵌页面与公开检索接口，不做任何媒体流的取直链转发。

const MODULE_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CACHE_DIRECTORY = path.resolve(MODULE_DIRECTORY, '../../data/cache/music');
const CACHE_FILE_NAME = 'bilibili-sources.json';

const HOME_URL = 'https://www.bilibili.com/';
const NAV_URL = 'https://api.bilibili.com/x/web-interface/nav';
const SEARCH_URL = 'https://api.bilibili.com/x/web-interface/search/type';
const REQUEST_TIMEOUT_MS = 8_000;
const WBI_KEY_TTL_MS = 6 * 60 * 60 * 1000;

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

// 时长置信窗：±8s 内视为同一录音室版本（exact），±16s 内仅作宽松档。
const EXACT_DURATION_TOLERANCE_MS = 8_000;
const LOOSE_DURATION_TOLERANCE_MS = 16_000;

// WBI 签名用的固定重排表（B 站前端公开算法，与官方 web 端一致）。
const MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49,
  33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40,
  61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11,
  36, 20, 34, 44, 52,
];

/** 去掉搜索结果标题里的关键词高亮标记。 */
export function stripEmTags(title) {
  return String(title ?? '').replace(/<em[^>]*>/g, '').replace(/<\/em>/g, '').trim();
}

/** "MM:SS" 或 "HH:MM:SS" → 毫秒；无法解析返回 null。 */
export function parseLengthToMs(length) {
  if (typeof length !== 'string') return null;
  const parts = length.split(':').map((part) => Number.parseInt(part, 10));
  if (parts.some((part) => !Number.isInteger(part)) || parts.length < 2 || parts.length > 3) {
    return null;
  }
  const seconds = parts.reduce((total, part) => total * 60 + part, 0);
  return seconds > 0 ? seconds * 1000 : null;
}

/** 匹配归一化：小写、去空白与中英文标点，保留字母数字与 CJK。 */
export function normalizeForMatch(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '')
    .trim();
}

/** 由 img/sub key 计算 wbi mixin key（截取重排后前 32 位）。 */
export function computeMixinKey(imgKey, subKey) {
  const combined = `${imgKey}${subKey}`;
  return MIXIN_KEY_ENC_TAB.reduce((acc, index) => acc + (combined[index] ?? ''), '').slice(0, 32);
}

/**
 * 生成带 wbi 签名的检索查询串（纯函数，便于测试）。
 * 返回 URLSearchParams：原参数按字典序排列 + wts + w_rid。
 */
export function signSearchParams(params, imgKey, subKey, { timestamp = Date.now() / 1000 } = {}) {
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

/**
 * 从检索结果中挑选与每日曲目最可信的匹配。
 * 规则：归一化标题必须含歌名，且歌手信号（标题或 UP 主含任一歌手）成立；
 * 时长差 ±8s 为 exact 档，±16s 为 loose 档，其余拒绝。
 */
export function pickBestVideo(items, track) {
  const normName = normalizeForMatch(track.name);
  if (normName.length < 2 || !Array.isArray(items)) return null;
  const normArtists = (track.artists ?? []).map((artist) => normalizeForMatch(artist)).filter(Boolean);
  let best = null;
  let bestDelta = Number.POSITIVE_INFINITY;
  let bestExact = false;
  for (const item of items) {
    if (!item?.bvid) continue;
    const title = stripEmTags(item.title);
    const normTitle = normalizeForMatch(title);
    if (!normTitle.includes(normName)) continue;
    const author = normalizeForMatch(item.author);
    const artistSignal = normArtists.length === 0
      || normArtists.some((artist) => normTitle.includes(artist) || author.includes(artist));
    if (!artistSignal) continue;

    const durationMs = parseLengthToMs(item.length);
    if (durationMs === null) continue;
    const delta = Math.abs(durationMs - Number(track.durationMs));
    if (delta > LOOSE_DURATION_TOLERANCE_MS) continue;

    const exact = delta <= EXACT_DURATION_TOLERANCE_MS;
    // 排序规则：exact 档恒优于 loose 档；同档内时长差更小者胜。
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

function createFetchJson({ fetchImpl }) {
  return async function fetchJson(url, { headers = {}, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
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
  fetchImpl = (...args) => fetch(...args),
  cacheDirectory = DEFAULT_CACHE_DIRECTORY,
  now = () => new Date(),
  concurrency = 4,
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl must be a function');

  const fetchJson = createFetchJson({ fetchImpl });
  let buvidCookie = '';
  let wbiCache = { keys: null, expiresAt: 0 };

  async function ensureBuvid() {
    if (buvidCookie) return buvidCookie;
    try {
      const response = await fetchImpl(HOME_URL, {
        headers: { 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const cookies = response.headers.getSetCookie?.() ?? [];
      const buvid = cookies.find((cookie) => cookie.startsWith('buvid3='));
      if (buvid) buvidCookie = buvid.split(';')[0];
    } catch {
      buvidCookie = '';
    }
    return buvidCookie;
  }

  async function loadWbiKeys() {
    if (wbiCache.keys && Date.now() < wbiCache.expiresAt) return wbiCache.keys;
    const data = await fetchJson(NAV_URL);
    const imgUrl = String(data?.wbi_img?.img_url ?? '');
    const subUrl = String(data?.wbi_img?.sub_url ?? '');
    const imgKey = path.basename(imgUrl).replace(/\.[a-z]+$/i, '');
    const subKey = path.basename(subUrl).replace(/\.[a-z]+$/i, '');
    if (!imgKey || !subKey) throw new Error('wbi keys unavailable');
    wbiCache = { keys: { imgKey, subKey }, expiresAt: Date.now() + WBI_KEY_TTL_MS };
    return wbiCache.keys;
  }

  async function searchVideos(keyword) {
    const [{ imgKey, subKey }, cookie] = await Promise.all([loadWbiKeys(), ensureBuvid()]);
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
   * 同一 playlistRevision 直接命中磁盘缓存，不重复请求 B 站。
   */
  async function resolveDocument(document) {
    if (!document?.playlistRevision || !Array.isArray(document.tracks)) {
      return { date: document?.date ?? '', playlistRevision: document?.playlistRevision ?? '', sources: {} };
    }
    const { playlistRevision, date } = document;
    const cached = await readCache(playlistRevision);
    if (cached) {
      return { date, playlistRevision, sources: cached };
    }

    const sources = {};
    await mapLimit(document.tracks, concurrency, async (track) => {
      const previous = cached?.[track.trackId];
      if (previous !== undefined) {
        sources[track.trackId] = previous;
        return;
      }
      const keyword = `${track.name} ${(track.artists?.[0] ?? '')}`.trim();
      try {
        const items = await searchVideos(keyword);
        sources[track.trackId] = pickBestVideo(items, track);
      } catch {
        sources[track.trackId] = null;
      }
    });
    await writeCache(playlistRevision, date, sources);
    return { date, playlistRevision, sources };
  }

  return Object.freeze({ resolveDocument });
}
