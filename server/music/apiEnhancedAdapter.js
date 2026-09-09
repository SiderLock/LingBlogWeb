import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CONFIG_PATH = path.resolve(moduleDirectory, '../../data/ncm-api.json');
const DEFAULT_BASE_URL = 'http://127.0.0.1:3000';
// api-enhanced 自身要转发网易接口，跨网段部署时单次往返可达 17s+（历史 CLI 适配器
// 实测值，其中 CPU 时间仅 1.4s，其余全是网络等待）。放宽到 30s，请求路径仍有
// stale 快照兜底，不会因为 provider 慢而把前端卡住。
const REQUEST_TIMEOUT_MS = 30_000;
// api-enhanced 以业务码 301 表达「需要登录」（server.js 据此附加「需要登录」提示）。
// 该响应通常同时是非 2xx，但若前置代理改写了状态码，也可能以 200 到达。
const PROVIDER_AUTH_CODE = 301;

export class MusicMetadataProviderError extends Error {
  constructor(code) {
    const messages = {
      MUSIC_PROVIDER_INVALID_RESPONSE: 'Music provider returned an invalid response',
      MUSIC_PROVIDER_AUTH_REQUIRED: 'Music provider requires an authorized account',
      MUSIC_PROVIDER_UNAVAILABLE: 'Music provider is unavailable',
    };
    super(messages[code] ?? messages.MUSIC_PROVIDER_UNAVAILABLE);
    this.name = 'MusicMetadataProviderError';
    this.code = code;
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

// 歌单来源配置：data/ncm-api.json（gitignore）优先，环境变量兜底。
// baseUrl 指向自托管的 NeteaseCloudMusicApiEnhanced 服务；cookie 为账号登录态
// （整段浏览器 cookie 或仅 MUSIC_U=…），playlistId 配置后歌单改为固定歌单来源。
async function readNcmApiConfig(configPath) {
  let fileConfig = {};
  try {
    const parsed = JSON.parse(await readFile(configPath, 'utf8'));
    if (isPlainObject(parsed)) {
      fileConfig = parsed;
    }
  } catch (error) {
    if (error && error.code !== 'ENOENT') {
      throw error;
    }
  }
  const baseUrl = typeof fileConfig.baseUrl === 'string' && fileConfig.baseUrl.trim() !== ''
    ? fileConfig.baseUrl.trim()
    : (process.env.NCM_API_BASE_URL ?? DEFAULT_BASE_URL);
  const cookie = typeof fileConfig.cookie === 'string' && fileConfig.cookie.trim() !== ''
    ? fileConfig.cookie.trim()
    : (process.env.NCM_API_COOKIE ?? '');
  const playlistId = typeof fileConfig.playlistId === 'string' && fileConfig.playlistId.trim() !== ''
    ? fileConfig.playlistId.trim()
    : (process.env.NCM_API_PLAYLIST_ID ?? '');
  if (playlistId !== '' && !/^\d+$/.test(playlistId)) {
    throw new TypeError('playlistId must be empty or a numeric netease playlist id');
  }
  return { baseUrl, cookie, playlistId };
}

function buildRequestUrl(baseUrl, pathname) {
  try {
    return new URL(`${baseUrl.replace(/\/+$/, '')}${pathname}`);
  } catch {
    throw new TypeError('ncm-api baseUrl must be a valid absolute URL');
  }
}

// 顶层 privileges 数组 → 以曲目 id 为键的索引。
// /api/v3/song/detail（/playlist/track/all 的底层实现）把权限信息放在响应的
// 顶层 privileges 数组里，而不是嵌在每首歌对象上；推荐接口则通常内嵌 privilege。
// 两种形态都要认，否则歌单模式下所有曲目都会因取不到权限而被误判为可播。
function buildPrivilegeIndex(raw) {
  const list = Array.isArray(raw?.privileges) ? raw.privileges : [];
  const index = new Map();
  for (const privilege of list) {
    if (isPlainObject(privilege) && privilege.id !== undefined && privilege.id !== null) {
      index.set(String(privilege.id), privilege);
    }
  }
  return index;
}

function resolvePrivilege(song, privilegeIndex) {
  if (isPlainObject(song.privilege)) {
    return song.privilege;
  }
  const id = song.id;
  if (id === undefined || id === null) {
    return null;
  }
  return privilegeIndex.get(String(id)) ?? null;
}

// api-enhanced 歌曲对象 → ncm-cli 时代的历史原始契约（normalize.js 继续按此消费）。
function mapProviderSong(song, index, privilegeIndex) {
  if (!isPlainObject(song)) {
    throw new TypeError(`track ${index} must be an object`);
  }
  const artists = Array.isArray(song.ar) && song.ar.length > 0
    ? song.ar
    : (Array.isArray(song.artists) ? song.artists : []);
  const album = isPlainObject(song.al) ? song.al : (isPlainObject(song.album) ? song.album : {});
  const durationMs = Number(song.dt ?? song.duration);
  const privilege = resolvePrivilege(song, privilegeIndex);
  return {
    id: String(song.id ?? ''),
    originalId: song.id,
    name: song.name,
    fullArtists: artists.map((artist) => ({ name: artist?.name ?? '' })),
    artists: artists.map((artist) => ({ name: artist?.name ?? '' })),
    album: { name: typeof album.name === 'string' ? album.name : '' },
    coverImgUrl: typeof album.picUrl === 'string' ? album.picUrl : '',
    duration: durationMs,
    // 曲目由 provider 返回即视为可见；可播性按 privilege.pl 判定（pl<=0 为灰/无版权）。
    // privilege 缺失时保守放行，交由播放链路的 B 站回退兜底。
    visible: true,
    playFlag: privilege ? Number(privilege.pl) > 0 : true,
    fee: typeof song.fee === 'number' ? song.fee : undefined,
  };
}

function assertProviderList(raw, listGetter, label) {
  if (!isPlainObject(raw) || raw.code !== 200) {
    const code = isPlainObject(raw) ? raw.code : 'non-json';
    console.warn(`[music] ncm-api 歌单响应契约不符: code=${code} keys=[${isPlainObject(raw) ? Object.keys(raw).sort().join(',') : ''}]`);
    throw new MusicMetadataProviderError('MUSIC_PROVIDER_UNAVAILABLE');
  }
  const list = listGetter(raw);
  if (!Array.isArray(list)) {
    console.warn(`[music] ncm-api 歌单响应缺少 ${label} 数组: keys=[${Object.keys(raw).sort().join(',')}]`);
    throw new MusicMetadataProviderError('MUSIC_PROVIDER_INVALID_RESPONSE');
  }
  return list;
}

export function createApiEnhancedAdapter({
  fetchImpl,
  configPath = DEFAULT_CONFIG_PATH,
  baseUrl,
  cookie,
  playlistId,
} = {}) {
  if (typeof configPath !== 'string' || configPath.trim() === '') {
    throw new TypeError('configPath must be a non-empty path');
  }
  // 显式注入任一字段即进入静态配置（测试/内嵌场景）；生产路径每次调用读配置，
  // 换 cookie 不用重启服务。
  const staticConfig = baseUrl !== undefined || cookie !== undefined || playlistId !== undefined
    ? { baseUrl: baseUrl ?? DEFAULT_BASE_URL, cookie: cookie ?? '', playlistId: playlistId ?? '' }
    : null;
  if (staticConfig && typeof staticConfig.baseUrl !== 'string') {
    throw new TypeError('baseUrl must be a string');
  }

  const doFetch = typeof fetchImpl === 'function'
    ? fetchImpl
    : ((...args) => globalThis.fetch(...args));

  async function requestJson(pathname, { baseUrl: base, cookie: loginCookie }) {
    const requestUrl = buildRequestUrl(base, pathname);
    const startedAt = Date.now();
    const headers = { accept: 'application/json' };
    // 登录态走 Cookie 头而不是 ?cookie=：api-enhanced 会把 req.originalUrl 打进
    // info 日志，query 里的 cookie 会连同 MUSIC_U 明文落盘；header 不进 URL 日志。
    if (loginCookie) {
      headers.cookie = loginCookie;
    }
    let response;
    try {
      response = await doFetch(requestUrl, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        redirect: 'follow',
      });
    } catch (error) {
      const reason = error?.name === 'TimeoutError' ? 'timeout' : error?.cause?.code ?? error?.message ?? 'network';
      console.warn(`[music] ncm-api ${pathname} 失败(${Date.now() - startedAt}ms): ${reason}`);
      throw new MusicMetadataProviderError('MUSIC_PROVIDER_UNAVAILABLE');
    }
    const bodyText = await response.text();
    console.log(`[music] ncm-api GET ${pathname} ← ${Date.now() - startedAt}ms status=${response.status} bytes=${Buffer.byteLength(bodyText, 'utf8')}`);
    let parsed;
    try {
      parsed = JSON.parse(bodyText);
    } catch {
      throw new MusicMetadataProviderError('MUSIC_PROVIDER_INVALID_RESPONSE');
    }
    if (!isPlainObject(parsed)) {
      throw new MusicMetadataProviderError('MUSIC_PROVIDER_INVALID_RESPONSE');
    }
    if (!response.ok) {
      // api-enhanced 用业务码 301 表达「需要登录」，响应体是 JSON 而非空；
      // 这类要归为授权问题，否则会被当成服务不可用，运维看不出该换 cookie。
      const businessCode = Number(parsed.code);
      if (businessCode === PROVIDER_AUTH_CODE || response.status === PROVIDER_AUTH_CODE) {
        console.warn(`[music] ncm-api ${pathname} 需要登录: status=${response.status} code=${businessCode}`);
        throw new MusicMetadataProviderError('MUSIC_PROVIDER_AUTH_REQUIRED');
      }
      console.warn(`[music] ncm-api ${pathname} 响应非 2xx: status=${response.status}`);
      throw new MusicMetadataProviderError('MUSIC_PROVIDER_UNAVAILABLE');
    }
    return parsed;
  }

  return Object.freeze({
    /**
     * 返回 { required, loggedIn }：固定歌单模式走公开歌单接口，不设登录门禁，
     * 也不做 login/status 网络往返；每日推荐模式必须校验账号登录态。
     */
    async checkLogin() {
      const config = staticConfig ?? await readNcmApiConfig(configPath);
      if (config.playlistId) {
        return { required: false, loggedIn: false };
      }
      const result = await requestJson('/login/status', config);
      const code = result.data?.code ?? result.code;
      const account = result.data?.account ?? result.account;
      const loggedIn = code === 200 && Boolean(account);
      if (!loggedIn) {
        // login/status 未登录时可能返回 {code:301} 或 {data:{code:301}}，
        // 原样记录 code 即可定位 cookie 是否失效；不透传任何响应细节。
        console.warn(`[music] ncm-api 登录检查未通过: code=${code ?? 'unknown'}`);
      }
      return { required: true, loggedIn };
    },

    async fetchDaily(limit = 30) {
      if (!Number.isInteger(limit) || limit < 1 || limit > 40) {
        throw new TypeError('limit must be an integer from 1 to 40');
      }
      const config = staticConfig ?? await readNcmApiConfig(configPath);
      let songs;
      let privilegeIndex;
      if (config.playlistId) {
        const raw = await requestJson(`/playlist/track/all?id=${encodeURIComponent(config.playlistId)}&limit=${limit}&offset=0`, config);
        songs = assertProviderList(raw, (document) => document.songs, 'songs');
        privilegeIndex = buildPrivilegeIndex(raw);
      } else {
        const raw = await requestJson('/recommend/songs', config);
        songs = assertProviderList(raw, (document) => document.data?.dailySongs, 'data.dailySongs');
        privilegeIndex = buildPrivilegeIndex(raw);
      }
      // 单条脏数据剔除而不是炸整次快照：关键字段（id/name/duration）无效的曲目跳过。
      const tracks = [];
      for (const [index, song] of songs.entries()) {
        try {
          const mapped = mapProviderSong(song, index, privilegeIndex);
          if (String(mapped.originalId ?? '') === '' || typeof mapped.name !== 'string' || mapped.name.trim() === ''
            || !Number.isFinite(mapped.duration) || mapped.duration <= 0) {
            throw new TypeError('missing required fields');
          }
          tracks.push(mapped);
        } catch (error) {
          console.warn(`[music] ncm-api 跳过无效曲目[${index}]: ${error instanceof Error ? error.message : 'unknown'}`);
        }
      }
      return { code: 200, data: tracks.slice(0, limit) };
    },
  });
}
