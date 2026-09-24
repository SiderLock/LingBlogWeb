import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs-extra';
import { nanoid } from 'nanoid';
import axios from 'axios';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = join(__dirname, '..');
const DATA_DIR = join(ROOT_DIR, 'data');
const ANALYTICS_DIR = join(DATA_DIR, 'analytics');
const CACHE_DIR = join(DATA_DIR, 'cache');

const VISITORS_PATH = join(ANALYTICS_DIR, 'visitors.json');
const STATS_PATH = join(ANALYTICS_DIR, 'stats.json');
const GEO_CACHE_PATH = join(CACHE_DIR, 'ip-geo.json');
const ENABLE_GEO_LOOKUP = process.env.ENABLE_GEO_LOOKUP === 'true';
const TRUST_PROXY = process.env.TRUST_PROXY === 'true';
const STATS_FLUSH_INTERVAL_MS = 30_000;

// 常见爬虫/脚本工具的 UA 特征：这些请求只会污染访问统计
const BOT_UA_PATTERN = /bot|crawler|spider|slurp|curl|wget|python-requests|python-urllib|powershell|httpclient|okhttp|java\/|go-http-client|headlesschrome|libwww|scanner|uptime|monitor|preview/i;

// IP 地理位置缓存
let geoCache = {};
let analyticsWriteQueue = Promise.resolve();
// 全期累计访问量（访客记录只保留 30 天，总量靠该单调计数器保存）
let cumulativeVisits = 0;
// 统计重算节流：每次访问只写入 visitors.json，stats.json 最多每 30s 重算一次
let statsDirty = false;
let statsFlushHandle: ReturnType<typeof setTimeout> | null = null;

async function withAnalyticsLock(action: () => Promise<any>): Promise<any> {
  const run = analyticsWriteQueue.then(action, action);
  analyticsWriteQueue = run.catch(() => {});
  return run;
}

async function writeJSONAtomic(filePath: string, data: unknown): Promise<void> {
  const tempPath = `${filePath}.${process.pid}.${nanoid(6)}.tmp`;
  await fs.writeJSON(tempPath, data, { spaces: 2 });
  await fs.move(tempPath, filePath, { overwrite: true });
}

function unknownGeo(): Record<string, unknown> {
  return {
    country: 'Unknown',
    region: 'Unknown',
    city: 'Unknown',
    latitude: 0,
    longitude: 0,
  };
}

function normalizeIp(ip: string = 'Unknown'): string {
  const value = String(ip).split(',')[0].trim();
  return value.startsWith('::ffff:') ? value.slice(7) : value;
}

function isPrivateIp(ip: string): boolean {
  const normalized = normalizeIp(ip);
  if (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized.startsWith('192.168.') ||
    normalized.startsWith('10.') ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe80')
  ) {
    return true;
  }

  const octets = normalized.split('.').map(Number);
  return octets.length === 4 && octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31;
}

function localGeo(): Record<string, unknown> {
  return {
    country: 'Local',
    region: 'Local',
    city: 'Local',
    latitude: 0,
    longitude: 0,
  };
}

function getRequestIp(req: any): string {
  if (TRUST_PROXY) {
    const forwardedIp = req.headers['x-forwarded-for']?.split(',')[0].trim();
    if (forwardedIp) {
      return normalizeIp(forwardedIp);
    }
    if (req.headers['x-real-ip']) {
      return normalizeIp(req.headers['x-real-ip']);
    }
  }

  return normalizeIp(req.ip || req.socket.remoteAddress || 'Unknown');
}

function anonymizeIp(ip: string): string {
  const normalized = normalizeIp(ip);
  const octets = normalized.split('.');
  if (octets.length === 4 && octets.every((part) => /^\d+$/.test(part))) {
    return `${octets[0]}.${octets[1]}.${octets[2]}.0`;
  }

  const segments = normalized.split(':').filter(Boolean);
  if (segments.length > 2) {
    return `${segments.slice(0, 4).join(':')}::`;
  }

  return normalized;
}

function redactVisitorRecord(record: any): any {
  return {
    ...record,
    ip: anonymizeIp(record.ip),
  };
}

function isBotUserAgent(userAgent: string = ''): boolean {
  return BOT_UA_PATTERN.test(String(userAgent));
}

/**
 * 统计重算节流：标记脏数据，最多每 30s 重算并写入一次 stats.json
 */
function scheduleStatsFlush(): void {
  statsDirty = true;
  if (statsFlushHandle) return;
  statsFlushHandle = setTimeout(() => {
    statsFlushHandle = null;
    void flushStats();
  }, STATS_FLUSH_INTERVAL_MS);
  statsFlushHandle.unref?.();
}

async function flushStats(): Promise<void> {
  if (!statsDirty) return;
  statsDirty = false;
  try {
    const data = await fs.readJSON(VISITORS_PATH).catch(() => ({ records: [] }));
    await updateStats(data.records || []);
  } catch (error) {
    statsDirty = true;
    console.error('[Analytics] 刷新统计失败:', error);
  }
}

/**
 * 初始化访客统计目录和文件
 */
export async function initAnalytics(): Promise<void> {
  await fs.ensureDir(ANALYTICS_DIR);
  await fs.ensureDir(CACHE_DIR);
  
  if (!(await fs.pathExists(VISITORS_PATH))) {
    await writeJSONAtomic(VISITORS_PATH, { records: [] });
  }
  
  if (!(await fs.pathExists(STATS_PATH))) {
    await writeJSONAtomic(STATS_PATH, {
      lastUpdated: new Date().toISOString(),
      summary: {
        totalVisits: 0,
        uniqueVisitors: 0,
        last30Days: 0,
        cumulativeVisits: 0,
      },
      byRegion: {},
      byCountry: {},
      topPages: [],
    });
  }

  if (await fs.pathExists(STATS_PATH)) {
    const stats = await fs.readJSON(STATS_PATH).catch(() => null);
    // 优先读全期计数器；老数据回退为当前 30 天总量（首次升级时的合理种子）
    cumulativeVisits = Number(stats?.summary?.cumulativeVisits ?? stats?.summary?.totalVisits ?? 0) || 0;
  }
  
  if (await fs.pathExists(GEO_CACHE_PATH)) {
    geoCache = await fs.readJSON(GEO_CACHE_PATH);
  }
}

/**
 * 获取 IP 地理位置信息（带缓存）
 */
async function getGeoLocation(ip: string): Promise<Record<string, unknown>> {
  const normalizedIp = normalizeIp(ip);

  if (!ENABLE_GEO_LOOKUP) {
    return unknownGeo();
  }

  // 本地IP或私有IP直接返回
  if (isPrivateIp(normalizedIp)) {
    return localGeo();
  }
  
  // 检查缓存
  if (geoCache[normalizedIp]) {
    return geoCache[normalizedIp];
  }
  
  try {
    // 使用免费的 IP 地理位置 API
    // 选项1: ip-api.com (免费，无需密钥，每分钟45次请求)
    const response = await axios.get(`http://ip-api.com/json/${normalizedIp}?fields=status,country,regionName,city,lat,lon,timezone`, {
      timeout: 5000,
    });
    
    if (response.data && response.data.status === 'success') {
      const geo = {
        country: response.data.country || 'Unknown',
        region: response.data.regionName || 'Unknown',
        city: response.data.city || 'Unknown',
        latitude: response.data.lat || 0,
        longitude: response.data.lon || 0,
        timezone: response.data.timezone || 'UTC',
      };
      
      // 保存到缓存
      geoCache[normalizedIp] = geo;
      await writeJSONAtomic(GEO_CACHE_PATH, geoCache);
      
      return geo;
    }
  } catch (error) {
    console.error('[Analytics] 获取地理位置失败:', (error as any).message);
  }
  
  // 失败时返回默认值
  return unknownGeo();
}

/**
 * 记录访客信息
 */
export async function recordVisitor(req: any): Promise<any> {
  try {
    const ip = getRequestIp(req);
    const anonymizedIp = anonymizeIp(ip);
    
    // 获取地理位置
    const geo = await getGeoLocation(ip);
    
    // 创建访客记录
    const visitor = {
      id: nanoid(),
      ip: anonymizedIp,
      timestamp: new Date().toISOString(),
      userAgent: req.headers['user-agent'] || 'Unknown',
      path: req.path,
      referer: req.headers['referer'] || req.headers['referrer'] || 'Direct',
      geo,
    };

    await withAnalyticsLock(async () => {
      const data = await fs.readJSON(VISITORS_PATH).catch(() => ({ records: [] }));
      data.records.push(visitor);

      // 只保留最近30天的记录
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      data.records = data.records.filter((r) => new Date(r.timestamp) > thirtyDaysAgo);

      cumulativeVisits += 1;
      await writeJSONAtomic(VISITORS_PATH, data);
      scheduleStatsFlush();
    });

    return visitor;
  } catch (error) {
    console.error('[Analytics] 记录访客失败:', error);
    return null;
  }
}

/**
 * 更新统计数据
 */
async function updateStats(existingRecords: any[]): Promise<any> {
  try {
    const data = existingRecords ? null : await fs.readJSON(VISITORS_PATH);
    const records = existingRecords || data.records || [];
    
    // 计算统计
    const uniqueIPs = new Set(records.map((r) => anonymizeIp(r.ip)));
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const last30Days = records.filter(r => new Date(r.timestamp) > thirtyDaysAgo).length;
    
    // 按地区统计
    const byRegion = {};
    const byCountry = {};
    records.forEach(r => {
      if (r.geo) {
        const region = r.geo.region || 'Unknown';
        const country = r.geo.country || 'Unknown';
        byRegion[region] = (byRegion[region] || 0) + 1;
        byCountry[country] = (byCountry[country] || 0) + 1;
      }
    });
    
    // 页面访问统计
    const pageVisits = {};
    records.forEach(r => {
      const path = r.path || '/';
      pageVisits[path] = (pageVisits[path] || 0) + 1;
    });
    
    const topPages = Object.entries(pageVisits)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, 10)
      .map(([path, visits]) => ({ path, visits }));
    
    // 保存统计
    const stats = {
      lastUpdated: new Date().toISOString(),
      summary: {
        totalVisits: records.length,
        uniqueVisitors: uniqueIPs.size,
        last30Days,
        cumulativeVisits,
      },
      byRegion,
      byCountry,
      topPages,
    };
    
    await writeJSONAtomic(STATS_PATH, stats);
  } catch (error) {
    console.error('[Analytics] 更新统计失败:', error);
  }
}

/**
 * 获取统计数据
 */
export async function getStats(): Promise<any> {
  try {
    // 有未落盘的统计重算时先刷新，保证后台看到的数字尽量新
    if (statsDirty) await flushStats();
    return await fs.readJSON(STATS_PATH);
  } catch (error) {
    console.error('[Analytics] 读取统计失败:', error);
    return null;
  }
}

/**
 * 获取访客记录（支持分页）
 */
export async function getVisitors(options: any = {}): Promise<any> {
  const fallbackPage = Number(Number((options as any).page)) || 1;
  const fallbackLimit = Number(Number((options as any).limit)) || 50;

  try {
    const { page = fallbackPage, limit = fallbackLimit, startDate, endDate, q } = options;
    const data = await fs.readJSON(VISITORS_PATH);
    let records = data.records || [];

    // 日期过滤
    if (startDate) {
      records = records.filter(r => new Date(r.timestamp) >= new Date(startDate));
    }
    if (endDate) {
      records = records.filter(r => new Date(r.timestamp) <= new Date(endDate));
    }

    // 关键词过滤（IP / 页面 / 来源 / UA / 地理位置）
    if (q) {
      const term = String(q).toLowerCase();
      records = records.filter((r) =>
        [r.ip, r.path, r.referer, r.userAgent, r.geo?.country, r.geo?.region, r.geo?.city]
          .some((field) => typeof field === 'string' && field.toLowerCase().includes(term)),
      );
    }
    
    // 排序（最新的在前）
    records.sort((a, b) => new Date((b as any).timestamp).getTime() - new Date((a as any).timestamp).getTime());
    
    // 分页
    const start = (Number(page) - 1) * Number(limit);
    const end = start + Number(limit);
    const paginatedRecords = records.slice(start, end).map(redactVisitorRecord);
    
    return {
      records: paginatedRecords,
      total: records.length,
      page,
      limit,
      totalPages: Math.ceil(records.length / limit),
    };
  } catch (error) {
    console.error('[Analytics] 读取访客记录失败:', error);
    return { records: [], total: 0, page: fallbackPage, limit: fallbackLimit, totalPages: 0 };
  }
}

// 静态资源与机器可读端点：不计入页面访问
const SKIP_VISIT_PATH_PATTERN = /\.(js|css|png|jpg|jpeg|gif|svg|ico|woff|woff2|ttf|eot|otf|map|json|xml|txt|webmanifest|mp4|webm)$/i;

/**
 * Express 中间件：记录访客
 */
export function analyticsMiddleware(req: any, _res: any, next: any): void {
  // 只记录 GET 页面请求：排除 API、静态资源与常见爬虫/脚本 UA
  if (
    req.method === 'GET' &&
    !req.path.startsWith('/api/') &&
    !SKIP_VISIT_PATH_PATTERN.test(req.path) &&
    !isBotUserAgent(req.headers['user-agent'])
  ) {
    recordVisitor(req).catch(err => console.error('[Analytics] 中间件错误:', err));
  }
  next();
}
