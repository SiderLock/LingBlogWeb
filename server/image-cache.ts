import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { existsSync } from 'node:fs';
import { isIP } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fileTypeFromBuffer } from 'file-type';
import fs from 'fs-extra';
import { fetch } from 'undici';

const {
  ensureDir,
  move,
  pathExists,
  readFile,
  readJSON,
  readdir,
  remove,
  stat,
  writeFile,
  writeJSON,
} = fs;

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = join(__dirname, '..');
const DATA_DIR = join(ROOT_DIR, 'data');
const CACHE_ROOT = join(DATA_DIR, 'cache', 'image-cache');
export const IMAGE_CACHE_FILES_DIR = join(CACHE_ROOT, 'files');
const MANIFEST_PATH = join(CACHE_ROOT, 'manifest.json');

const CONFIG_PATH = join(DATA_DIR, 'config.json');
const PROFILE_PATH = join(DATA_DIR, 'profile.json');
const POSTS_PATH = join(DATA_DIR, 'posts.json');

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const AVATAR_TTL_MS = 3 * DAY_MS;
const HEATMAP_TTL_MS = 12 * HOUR_MS;
const CONTENT_IMAGE_TTL_MS = 7 * DAY_MS;
const FAILURE_RETRY_MS = 6 * HOUR_MS;
const ORPHAN_GRACE_MS = 14 * DAY_MS;

const REQUEST_TIMEOUT_MS = readPositiveNumber('IMAGE_CACHE_REQUEST_TIMEOUT_MS', 20_000);
const MAX_IMAGE_BYTES = readPositiveNumber('IMAGE_CACHE_MAX_BYTES', 8 * 1024 * 1024);
const SCAN_INTERVAL_MS = readPositiveNumber('IMAGE_CACHE_SCAN_INTERVAL_MS', 6 * HOUR_MS);
const REFRESH_CONCURRENCY = Math.max(1, Math.min(6, readPositiveNumber('IMAGE_CACHE_CONCURRENCY', 3)));

export const GITHUB_HEATMAP_SOURCE = 'https://ghchart.rshah.org/f59e42/SiderLock';
const SUPPORTED_RASTER_TYPES = new Map([
  ['image/avif', 'avif'],
  ['image/gif', 'gif'],
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

let manifest = createEmptyManifest();
let initializePromise;
let refreshPromise;
let schedulerTimer;

function readPositiveNumber(name: any, fallback: any) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function createEmptyManifest() {
  return {
    version: 1,
    updatedAt: null,
    entries: {},
  };
}

function normalizeManifest(value: any) {
  if (!value || value.version !== 1 || !value.entries || typeof value.entries !== 'object') {
    return createEmptyManifest();
  }
  return {
    version: 1,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : null,
    entries: value.entries,
  };
}

async function writeJSONAtomic(filePath: any, value: any) {
  await ensureDir(dirname(filePath));
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await writeJSON(tempPath, value, { spaces: 2 });
  await move(tempPath, filePath, { overwrite: true });
}

async function writeBufferAtomic(filePath: any, value: any) {
  await ensureDir(dirname(filePath));
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, value);
  await move(tempPath, filePath, { overwrite: true });
}

export async function initializeImageCache() {
  if (initializePromise) return initializePromise;
  const pendingInitialization = (async () => {
    await ensureDir(IMAGE_CACHE_FILES_DIR);
    if (await pathExists(MANIFEST_PATH)) {
      try {
        manifest = normalizeManifest(await readJSON(MANIFEST_PATH));
      } catch (error) {
        console.warn('[image-cache] 缓存清单损坏，将重新建立:', (error as any).message);
        manifest = createEmptyManifest();
      }
    }

    let changed = false;
    for (const [sourceUrl, entry] of Object.entries(manifest.entries)) {
      if ((entry as any).fileName && !(await pathExists(join(IMAGE_CACHE_FILES_DIR, (entry as any).fileName)))) {
        manifest.entries[sourceUrl] = {
          ...(entry as any),
          fileName: null,
          contentHash: null,
          lastError: '缓存文件缺失',
          lastErrorAt: new Date().toISOString(),
          nextRetryAt: 0,
        };
        changed = true;
      }
    }
    if (changed) await saveManifest();
  })();
  initializePromise = pendingInitialization;
  try {
    return await pendingInitialization;
  } catch (error) {
    if (initializePromise === pendingInitialization) initializePromise = undefined;
    throw error;
  }
}

async function saveManifest() {
  (manifest as any).updatedAt = new Date().toISOString();
  await writeJSONAtomic(MANIFEST_PATH, manifest);
}

function parseRemoteImageUrl(value: any) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && !(process.env.IMAGE_CACHE_ALLOW_HTTP === 'true' && url.protocol === 'http:')) {
      return null;
    }
    if (url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

function isBlockedIpv4(address: any) {
  const parts = address.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b] = parts;
  return a === 0
    || a === 10
    || a === 127
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && (b === 0 || b === 168))
    || (a === 198 && (b === 18 || b === 19 || b === 51))
    || (a === 203 && b === 0)
    || a >= 224;
}

function isBlockedIp(address: any) {
  if (isIP(address) === 4) return isBlockedIpv4(address);
  const normalized = address.toLowerCase().split('%')[0];
  if (normalized.startsWith('::ffff:')) return isBlockedIpv4(normalized.slice(7));
  return normalized === '::'
    || normalized === '::1'
    || normalized.startsWith('fc')
    || normalized.startsWith('fd')
    || /^fe[89ab]/.test(normalized)
    || normalized.startsWith('ff')
    || normalized.startsWith('2001:db8:');
}

function isProxyFakeIp(address: any) {
  if (isIP(address) !== 4) return false;
  const [first, second] = address.split('.').map(Number);
  return first === 198 && (second === 18 || second === 19);
}

async function assertSafeRemoteUrl(url: any) {
  if (!parseRemoteImageUrl(url.href)) throw new Error('仅允许无凭据的 HTTPS 图片地址');
  const hostnameIsIp = isIP(url.hostname) !== 0;
  const addresses = hostnameIsIp
    ? [{ address: url.hostname }]
    : await lookup(url.hostname, { all: true, verbatim: true });
  // Clash 等透明代理会把公开域名解析到 198.18.0.0/15 Fake-IP；只允许域名解析结果，
  // 直接填写该保留网段 IP 仍会被拒绝，避免把缓存器变成内网请求入口。
  const hasBlockedAddress = addresses.some(({ address }) => (
    isBlockedIp(address) && !(!hostnameIsIp && isProxyFakeIp(address))
  ));
  if (!addresses.length || hasBlockedAddress) {
    throw new Error('图片地址解析到了非公网 IP');
  }
}

function safeHeaderValue(value: any) {
  return typeof value === 'string' && value.length <= 512 ? value : undefined;
}

async function readResponseBuffer(response: any) {
  const advertisedLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(advertisedLength) && advertisedLength > MAX_IMAGE_BYTES) {
    throw new Error(`图片超过 ${Math.round(MAX_IMAGE_BYTES / 1024 / 1024)}MB 限制`);
  }
  if (!response.body) throw new Error('图片响应没有内容');

  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > MAX_IMAGE_BYTES) {
      await reader.cancel();
      throw new Error(`图片超过 ${Math.round(MAX_IMAGE_BYTES / 1024 / 1024)}MB 限制`);
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks as any, totalBytes);
}

function validateSvg(buffer: any): any {
  const text = buffer.toString('utf8');
  if (!/<svg(?:\s|>)/i.test(text.slice(0, 4096))) throw new Error('SVG 内容格式不正确');
  if (/<script|<foreignObject|\son\w+\s*=|javascript:/i.test(text)) {
    throw new Error('SVG 包含不安全的活动内容');
  }
  return { mime: 'image/svg+xml', ext: 'svg' };
}

async function validateImageBuffer(buffer: any, contentType: any, _sourceUrl: any) {
  const declaredType = contentType.split(';', 1)[0].trim().toLowerCase();
  if (!declaredType.startsWith('image/')) throw new Error(`远程响应不是图片（${declaredType || 'unknown'}）`);
  if (declaredType === 'image/svg+xml') return validateSvg(buffer);

  const detected = await fileTypeFromBuffer(buffer);
  const extension = detected ? SUPPORTED_RASTER_TYPES.get(detected.mime) : undefined;
  if (!detected || !extension) throw new Error('图片真实格式不受支持');
  return { mime: detected.mime, ext: extension };
}

async function fetchRemoteImage(sourceUrl: any, existingEntry: any) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let currentUrl = new URL(sourceUrl);

  try {
    for (let redirectCount = 0; redirectCount <= 4; redirectCount += 1) {
      await assertSafeRemoteUrl(currentUrl);
      const headers = {
        Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif,image/svg+xml;q=0.8,*/*;q=0.2',
        'User-Agent': 'StringTraceImageCache/1.0',
      };
      if (redirectCount === 0 && existingEntry?.etag) headers['If-None-Match'] = existingEntry.etag;
      if (redirectCount === 0 && existingEntry?.lastModified) headers['If-Modified-Since'] = existingEntry.lastModified;

      const response = await fetch(currentUrl, {
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location || redirectCount === 4) throw new Error('图片重定向次数过多');
        await response.body?.cancel();
        currentUrl = new URL(location, currentUrl);
        continue;
      }
      if (response.status === 304) return { status: 'not-modified' };
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`远程图片返回 HTTP ${response.status}`);
      }

      const contentType = response.headers.get('content-type') ?? '';
      const buffer = await readResponseBuffer(response);
      const imageType = await validateImageBuffer(buffer, contentType, currentUrl.href);
      return {
        status: 'downloaded',
        buffer,
        imageType,
        etag: safeHeaderValue(response.headers.get('etag')),
        lastModified: safeHeaderValue(response.headers.get('last-modified')),
        finalUrl: currentUrl.href,
      };
    }
    throw new Error('无法获取远程图片');
  } catch (error) {
    if ((error as any).name === 'AbortError') throw new Error(`图片请求超过 ${REQUEST_TIMEOUT_MS}ms`);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function addSource(target: any, value: any, ttlMs: any, label: any) {
  const url = parseRemoteImageUrl(value);
  if (!url) return;
  const sourceUrl = url.href;
  const previous = target.get(sourceUrl);
  target.set(sourceUrl, {
    sourceUrl,
    ttlMs: previous ? Math.min(previous.ttlMs, ttlMs) : ttlMs,
    label: previous?.label ?? label,
  });
}

async function readJsonIfPresent(filePath: any, fallback: any) {
  try {
    return await readJSON(filePath);
  } catch {
    return fallback;
  }
}

async function collectConfiguredSources() {
  const [config, profile, posts] = await Promise.all([
    readJsonIfPresent(CONFIG_PATH, {}),
    readJsonIfPresent(PROFILE_PATH, {}),
    readJsonIfPresent(POSTS_PATH, []),
  ]);
  const sources = new Map();

  for (const value of config.backgroundImages ?? []) addSource(sources, value, CONTENT_IMAGE_TTL_MS, '首页背景');
  addSource(sources, profile.avatar, AVATAR_TTL_MS, '个人头像');
  for (const friend of profile.friendLinks ?? []) addSource(sources, friend.avatar, AVATAR_TTL_MS, `友链头像:${friend.name ?? friend.id ?? 'unknown'}`);
  for (const post of posts) addSource(sources, post.cover, CONTENT_IMAGE_TTL_MS, `博客封面:${post.slug ?? 'unknown'}`);
  addSource(sources, GITHUB_HEATMAP_SOURCE, HEATMAP_TTL_MS, 'GitHub 热力图');

  return [...sources.values()];
}

function shouldRefresh(entry: any, force: any) {
  if (force) return true;
  const now = Date.now();
  if (entry?.nextRetryAt && (entry as any).nextRetryAt > now) return false;
  if (!entry?.fileName || !existsSync(join(IMAGE_CACHE_FILES_DIR, (entry as any).fileName))) return true;
  return !(entry as any).expiresAt || (entry as any).expiresAt <= now;
}

function compactError(error: any) {
  const message = error instanceof Error ? (error as any).message : String(error);
  return message.replace(/\s+/g, ' ').slice(0, 240);
}

async function refreshSource(source: any, force: any) {
  const existing = manifest.entries[source.sourceUrl];
  if (!shouldRefresh(existing, force)) return 'skipped';
  const now = Date.now();

  try {
    const result = await fetchRemoteImage(source.sourceUrl, existing);
    if (result.status === 'not-modified') {
      manifest.entries[source.sourceUrl] = {
        ...existing,
        label: source.label,
        checkedAt: new Date(now).toISOString(),
        expiresAt: now + source.ttlMs,
        nextRetryAt: 0,
        lastError: null,
        lastErrorAt: null,
      };
      return 'not-modified';
    }

    const sourceHash = createHash('sha256').update(source.sourceUrl).digest('hex').slice(0, 20);
    const contentHash = createHash('sha256').update((result as any).buffer).digest('hex');
    const fileName = `${sourceHash}-${contentHash.slice(0, 16)}.${(result as any).imageType.ext}`;
    const filePath = join(IMAGE_CACHE_FILES_DIR, fileName);
    if (!(await pathExists(filePath))) await writeBufferAtomic(filePath, (result as any).buffer);

    manifest.entries[source.sourceUrl] = {
      sourceUrl: source.sourceUrl,
      finalUrl: result.finalUrl,
      label: source.label,
      fileName,
      contentHash,
      contentType: (result as any).imageType.mime,
      size: (result as any).buffer.byteLength,
      etag: result.etag ?? null,
      lastModified: result.lastModified ?? null,
      fetchedAt: new Date(now).toISOString(),
      checkedAt: new Date(now).toISOString(),
      expiresAt: now + source.ttlMs,
      nextRetryAt: 0,
      lastError: null,
      lastErrorAt: null,
    };
    return existing?.contentHash === contentHash ? 'not-modified' : 'refreshed';
  } catch (error) {
    const message = compactError(error);
    manifest.entries[source.sourceUrl] = {
      ...existing,
      sourceUrl: source.sourceUrl,
      label: source.label,
      checkedAt: new Date(now).toISOString(),
      nextRetryAt: now + FAILURE_RETRY_MS,
      lastError: message,
      lastErrorAt: new Date(now).toISOString(),
    };
    console.warn(`[image-cache] ${source.label}刷新失败: ${message}`);
    return 'failed';
  }
}

async function cleanupOrphanFiles() {
  const referencedFiles = new Set(
    Object.values(manifest.entries).map((entry) => (entry as any).fileName).filter(Boolean),
  );
  const now = Date.now();
  for (const fileName of await readdir(IMAGE_CACHE_FILES_DIR)) {
    if (referencedFiles.has(fileName)) continue;
    const filePath = join(IMAGE_CACHE_FILES_DIR, fileName);
    const fileStats = await stat(filePath).catch(() => null);
    const graceMs = fileName.endsWith('.tmp') ? DAY_MS : ORPHAN_GRACE_MS;
    if (fileStats?.isFile() && now - fileStats.mtimeMs >= graceMs) {
      await remove(filePath);
    }
  }
}

export async function refreshImageCache(options: any = {}) {
  await initializeImageCache();
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const sources = await collectConfiguredSources();
    const activeSources = new Set(sources.map((source) => source.sourceUrl));
    const summary = { total: sources.length, refreshed: 0, notModified: 0, skipped: 0, failed: 0 };
    let cursor = 0;

    async function worker() {
      while (cursor < sources.length) {
        const source = sources[cursor];
        cursor += 1;
        const result = await refreshSource(source, options.force === true);
        if (result === 'refreshed') summary.refreshed += 1;
        else if (result === 'not-modified') summary.notModified += 1;
        else if (result === 'failed') summary.failed += 1;
        else summary.skipped += 1;
      }
    }

    await Promise.all(Array.from({ length: Math.min(REFRESH_CONCURRENCY, sources.length || 1) }, worker));
    for (const sourceUrl of Object.keys(manifest.entries)) {
      if (!activeSources.has(sourceUrl)) delete manifest.entries[sourceUrl];
    }
    await saveManifest();
    await cleanupOrphanFiles();
    console.log(`[image-cache] 扫描完成: ${JSON.stringify(summary)}`);
    return summary;
  })().finally(() => {
    refreshPromise = undefined;
  });

  return refreshPromise;
}

export function startImageCacheScheduler() {
  if (schedulerTimer || process.env.IMAGE_CACHE_ENABLED === 'false') return;
  setTimeout(() => {
    void refreshImageCache().catch((error) => console.error('[image-cache] 首次扫描失败:', error));
  }, 250).unref();
  schedulerTimer = setInterval(() => {
    void refreshImageCache().catch((error) => console.error('[image-cache] 定时扫描失败:', error));
  }, SCAN_INTERVAL_MS);
  schedulerTimer.unref();
}

export function resolveCachedImageUrl(value: any) {
  const url = parseRemoteImageUrl(value);
  if (!url) return value;
  const entry = manifest.entries[url.href];
  if (!entry?.fileName || !existsSync(join(IMAGE_CACHE_FILES_DIR, (entry as any).fileName))) return value;
  return `/media-cache/${(entry as any).fileName}`;
}

export function restoreOriginalImageUrl(value: any) {
  if (typeof value !== 'string' || !value.startsWith('/media-cache/')) return value;
  const fileName = value.slice('/media-cache/'.length).split(/[?#]/, 1)[0];
  const entry = Object.values(manifest.entries).find((candidate) => (candidate as any).fileName === fileName);
  return (entry as any)?.sourceUrl ?? value;
}

export function rewriteConfigImages(config: any) {
  return {
    ...config,
    backgroundImages: Array.isArray(config?.backgroundImages)
      ? config.backgroundImages.map(resolveCachedImageUrl)
      : [],
  };
}

export function rewriteProfileImages(profile: any) {
  return {
    ...profile,
    avatar: resolveCachedImageUrl(profile?.avatar),
    friendLinks: Array.isArray(profile?.friendLinks)
      ? profile.friendLinks.map((friend) => ({ ...friend, avatar: resolveCachedImageUrl(friend.avatar) }))
      : [],
  };
}

export function rewritePostImage(post: any) {
  return { ...post, cover: resolveCachedImageUrl(post?.cover) };
}

export function restoreConfigImageSources(config: any) {
  return {
    ...config,
    backgroundImages: Array.isArray(config?.backgroundImages)
      ? config.backgroundImages.map(restoreOriginalImageUrl)
      : [],
  };
}

export function restoreProfileImageSources(profile: any) {
  return {
    ...profile,
    avatar: restoreOriginalImageUrl(profile?.avatar),
    friendLinks: Array.isArray(profile?.friendLinks)
      ? profile.friendLinks.map((friend) => ({ ...friend, avatar: restoreOriginalImageUrl(friend.avatar) }))
      : [],
  };
}

export function restorePostImageSource(post: any) {
  const restored = { ...post };
  if (Object.prototype.hasOwnProperty.call(restored, 'cover')) {
    restored.cover = restoreOriginalImageUrl(restored.cover);
  }
  return restored;
}

export function getImageCacheManifestPath() {
  return MANIFEST_PATH;
}

export async function readCachedImageBuffer(sourceUrl: any) {
  await initializeImageCache();
  const resolved = resolveCachedImageUrl(sourceUrl);
  if (resolved === sourceUrl) return null;
  const entry = manifest.entries[new URL(sourceUrl).href];
  return readFile(join(IMAGE_CACHE_FILES_DIR, (entry as any).fileName));
}
