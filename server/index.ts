import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { fileTypeFromBuffer } from 'file-type';
import { dirname, join, extname, resolve, sep } from 'path';
import { fileURLToPath } from 'url';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { statSync } from 'node:fs';
import fs from 'fs-extra';
const {
  ensureDir,
  ensureFile,
  pathExists,
  readJSON,
  readFile,
  remove,
  writeFile,
} = fs;
import { nanoid } from 'nanoid';
import { initAnalytics, getStats, getVisitors, analyticsMiddleware } from './analytics.ts';
import {
  GITHUB_HEATMAP_SOURCE,
  IMAGE_CACHE_FILES_DIR,
  initializeImageCache,
  refreshImageCache,
  resolveCachedImageUrl,
  restoreConfigImageSources,
  restorePostImageSource,
  restoreProfileImageSources,
  rewriteConfigImages,
  rewritePostImage,
  rewriteProfileImages,
  startImageCacheScheduler,
} from './image-cache.ts';
import { validatePageCopy, validateProfilePayload } from './validation/page-copy.ts';
import { validatePostPayload, withoutPostContent } from './validation/posts.ts';
import { createBilibiliSourceResolver } from './music/bilibiliSource.ts';
import { createMusicMetadataRouter } from './music/router.ts';
import { createMusicMetadataService } from './music/service.ts';
import { createDailyMusicRefreshScheduler } from './music/scheduler.ts';
import {
  mergeTimelinePatch,
  normalizeTimelineDocument,
  validateTimelineDocument,
  validateTimelinePatch,
} from './validation/timeline.ts';
import {
  withFileLock,
  writeFileAtomic,
  writeJSONAtomic,
} from './fsAtomic.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = join(__dirname, '..');
const DATA_DIR = join(ROOT_DIR, 'data');
const CONTENT_DIR = join(ROOT_DIR, 'content');
const UPLOAD_DIR = join(ROOT_DIR, 'public', 'uploads'); // 图片上传目录
const DIST_DIR = join(ROOT_DIR, 'dist');

const CONFIG_PATH = join(DATA_DIR, 'config.json');
const PROFILE_PATH = join(DATA_DIR, 'profile.json');
const POSTS_PATH = join(DATA_DIR, 'posts.json');
const ADMIN_PATH = join(DATA_DIR, 'admin.json');
const TIMELINE_PATH = join(DATA_DIR, 'timeline.json');
const STEAM_PATH = join(DATA_DIR, 'steam.json');
const SITE_URL = (process.env.SITE_URL ?? 'http://localhost:5173').replace(/\/$/, '');

const TOKEN_TTL_MS = Number(process.env.ADMIN_TOKEN_TTL_MS ?? 1000 * 60 * 60 * 8);
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 8;
const activeTokens = new Map();
const loginAttempts = new Map();

const defaultConfig = {
  siteTitle: '翎巡の避风港',
  heroTitle: '未来之名的 Blog',
  heroSubtitle: '记录灵感、产品思考与技术探索',
  splashTagline: 'Interactive Web Odyssey',
  splashEnabled: true,
  homeSignatures: ['保持热爱，奔赴山海。', '代码改变世界', '创造属于未来的作品'],
  backgroundImages: [
    'https://images.unsplash.com/photo-1527443154391-507e9dc6c5cc?auto=format&fit=crop&w=1600&q=80',
    'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=1600&q=80',
    'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1600&q=80',
  ],
};

const defaultProfile = {
  displayName: '未来之名',
  title: 'Creative Technologist',
  bio: '将灵感化为交互式体验的数字创作者。',
  avatar: 'https://images.unsplash.com/photo-1544723795-3fb6469f5b39?auto=format&fit=crop&w=260&q=80',
  contacts: [
    { label: 'GitHub', icon: 'github', url: 'https://github.com/' },
    { label: 'LinkedIn', icon: 'linkedin', url: 'https://www.linkedin.com/' },
  ],
  friendLinks: [
    {
      id: nanoid(),
      name: 'PrimeVue',
      url: 'https://primevue.org',
      avatar: 'https://primevue.org/images/primevue-logo.svg',
      description: 'PrimeVue 组件库',
    },
  ],
};

const defaultPosts = [
  {
    slug: 'welcome',
    title: '欢迎来到我的博客',
    summary: '这是一篇示例文章，展示自动生成的博客版式。',
    tags: ['intro', 'design'],
    cover: 'https://images.unsplash.com/photo-1527443154391-507e9dc6c5cc?auto=format&fit=crop&w=1600&q=80',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    published: true,
  },
];

function hashPassword(password: any, salt: any = randomBytes(16).toString('hex')) {
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function timingSafeStringEqual(a: any = '', b: any = '') {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}

function verifyAdminPassword(password: any, admin: any) {
  if (admin.passwordHash) {
    const [salt, storedHash] = String(admin.passwordHash).split(':');
    if (!salt || !storedHash) {
      return false;
    }
    const candidate = hashPassword(password, salt);
    return timingSafeStringEqual(candidate, admin.passwordHash);
  }

  return timingSafeStringEqual(password, admin.password);
}

function getEnvAdmin() {
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD;

  if (!username || !password) {
    return null;
  }

  return { username, passwordHash: hashPassword(password) };
}

function stripMarkup(input: any = '') {
  return String(input)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[`*_~>#\-[\]\(\)!]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function countWords(input: any = '') {
  const text = stripMarkup(input);
  const cjkCount = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const latinCount = (text.replace(/[\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9]+(?:[-'][A-Za-z0-9]+)*/g) ?? []).length;
  return cjkCount + latinCount;
}

function escapeXml(input: any = '') {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function readPostContent(slug: any) {
  return readFile(join(CONTENT_DIR, `${slug}.md`), 'utf-8').catch(() => '');
}

function postRevision(post: object, content: string): string {
  return createHash('sha256').update(JSON.stringify([withoutPostContent(post), content])).digest('hex');
}

/**
 * 为文章元数据补充 wordCount / readingMinutes。
 * - 如果 posts.json 中已有预计算字段（列表接口），直接返回，不读文件
 * - 如果缺失（详情接口 / 迁移），读取 .md 计算
 */
async function enrichPostMeta(post: any, options: any = {}) {
  // 已有预计算字段 → 直接用，不读文件
  if (post.wordCount != null && post.readingMinutes != null && !options.includeSearchText) {
    return post;
  }

  const content = await readPostContent(post.slug);
  const wordCount = post.wordCount ?? countWords(content);
  const readingMinutes = post.readingMinutes ?? Math.max(1, Math.ceil(wordCount / 450));
  const enriched = {
    ...post,
    wordCount,
    readingMinutes,
  };

  if (options.includeSearchText) {
    enriched.searchText = stripMarkup(content).slice(0, 6000);
  }

  return enriched;
}

async function bootstrapStorage() {
  await ensureDir(DATA_DIR);
  await ensureDir(CONTENT_DIR);

  if (!(await pathExists(CONFIG_PATH))) {
    await writeJSONAtomic(CONFIG_PATH, defaultConfig);
  }

  if (!(await pathExists(PROFILE_PATH))) {
    await writeJSONAtomic(PROFILE_PATH, defaultProfile);
  }

  if (!(await pathExists(POSTS_PATH))) {
    await writeJSONAtomic(POSTS_PATH, defaultPosts);
    await ensureFile(join(CONTENT_DIR, `${defaultPosts[0].slug}.md`));
    await writeFileAtomic(
      join(CONTENT_DIR, `${defaultPosts[0].slug}.md`),
      `# 欢迎来到我的博客\n\n这是一个示例博客，用于展示自动生成的页面布局。你可以在管理后台更新这篇文章或删除它。`,
      'utf-8',
    );
  }

  if (!(await pathExists(ADMIN_PATH))) {
    const envAdmin = getEnvAdmin();
    if (envAdmin) {
      await writeJSONAtomic(ADMIN_PATH, envAdmin);
    } else {
      console.warn('Admin credentials are not configured. Create data/admin.json or set ADMIN_USERNAME and ADMIN_PASSWORD.');
    }
  }

  // 迁移：为缺少 wordCount/readingMinutes 的文章补充预计算字段
  try {
    const posts = await readPosts();
    let migrated = false;
    for (const post of posts) {
      if (post.wordCount == null || post.readingMinutes == null) {
        const content = await readPostContent(post.slug);
        post.wordCount = countWords(content);
        post.readingMinutes = Math.max(1, Math.ceil(post.wordCount / 450));
        migrated = true;
      }
    }
    if (migrated) {
      await writePosts(posts);
      console.log('[startup] 已为现有文章补充 wordCount/readingMinutes');
    }
  } catch (e) {
    console.warn('[startup] 文章字数迁移失败:', (e as any).message);
  }
}

async function readConfig() {
  return readJSON(CONFIG_PATH);
}

async function writeConfig(data: any) {
  return writeJSONAtomic(CONFIG_PATH, data);
}

async function readProfile() {
  return readJSON(PROFILE_PATH);
}

async function writeProfile(data: any) {
  return writeJSONAtomic(PROFILE_PATH, data);
}

async function readPosts() {
  return (await readJSON(POSTS_PATH)).map(withoutPostContent);
}

async function writePosts(data: any, locked = false) {
  return writeJSONAtomic(POSTS_PATH, data, { locked });
}

async function readTimeline() {
  if (!(await pathExists(TIMELINE_PATH))) {
    await writeJSONAtomic(TIMELINE_PATH, normalizeTimelineDocument([]));
  }
  return normalizeTimelineDocument(await readJSON(TIMELINE_PATH));
}

async function readSteam() {
  if (await pathExists(STEAM_PATH)) {
    return readJSON(STEAM_PATH);
  }
  // 环境变量兜底
  return {
    apiKey: process.env.STEAM_API_KEY ?? '',
    steamId: process.env.STEAM_ID ?? '',
  };
}

async function readAdmin() {
  if (await pathExists(ADMIN_PATH)) {
    const admin = await readJSON(ADMIN_PATH);
    if (admin.password && !admin.passwordHash) {
      const migrated = {
        username: admin.username,
        passwordHash: hashPassword(admin.password),
      };
      await writeJSONAtomic(ADMIN_PATH, migrated);
      return migrated;
    }
    return admin;
  }

  const envAdmin = getEnvAdmin();
  if (envAdmin) {
    return envAdmin;
  }

  const error = new Error('Admin credentials are not configured');
  (error as any).statusCode = 503;
  throw error;
}

function slugify(input: any) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u4e00-\u9fa5\s-]/g, '')
    .replace(/\s+/g, '-');
}

function getBearerToken(req: any) {
  const header = req.headers.authorization;
  if (!header) {
    return null;
  }
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return null;
  }
  return token;
}

function isAuthenticatedRequest(req: any) {
  const token = getBearerToken(req);
  if (!token) {
    return false;
  }

  const expiresAt = activeTokens.get(token);
  if (!expiresAt) {
    return false;
  }

  if (Date.now() > expiresAt) {
    activeTokens.delete(token);
    return false;
  }

  return true;
}

function requireAuth(req: any, res: any, next: any) {
  if (!isAuthenticatedRequest(req)) {
    return res.status(401).json({ message: '令牌无效或已过期' });
  }
  return next();
}

function clientKey(req: any) {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function loginRateLimit(req: any, res: any, next: any) {
  const key = clientKey(req);
  const now = Date.now();
  const record = loginAttempts.get(key) ?? { count: 0, resetAt: now + LOGIN_WINDOW_MS };

  if (now > record.resetAt) {
    record.count = 0;
    record.resetAt = now + LOGIN_WINDOW_MS;
  }

  if (record.count >= LOGIN_MAX_ATTEMPTS) {
    return res.status(429).json({ message: '登录尝试过多，请稍后再试' });
  }

  record.count += 1;
  loginAttempts.set(key, record);
  return next();
}

function clearLoginAttempts(req: any) {
  loginAttempts.delete(clientKey(req));
}

// Express 5 起，中间件与处理器返回的 rejected promise 会被自动转发给错误中间件
// （v4 不会，异步抛错会变成未处理的 rejection）。此前每个路由都要套一层
// asyncHandler 手动 .catch(next)，现在这层包装已全部删掉——共 21 处。
// 新增路由直接写 async 函数即可，不需要任何包装。

const app = express();
const PORT = process.env.PORT ?? 4000;

function queueImageCacheRefresh(context: any, ensureLatestSources: any = false) {
  let task = refreshImageCache();
  if (ensureLatestSources) {
    // 管理端写入可能与正在执行的扫描重叠；完成后再扫一次，确保新链接不会等到下个周期。
    task = task.then(() => refreshImageCache());
  }
  void task.catch((error) => {
    console.warn(`[image-cache] ${context}刷新失败:`, (error as any).message);
  });
}

if (process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}

// ========== 预压缩产物直发 ==========
// 构建时 vite-plugin-compression2 为每个 JS/CSS 生成了 .br 与 .gz（实测 .br 约为
// 原始体积的三分之一），但 express.static 不会自动使用它们——这些文件此前一个都没
// 送出去，每个资源都在按原始体积传输。这里在静态中间件之前挂一层协商转发。
//
// 只处理 DIST_DIR 下、扩展名在白名单内的 GET/HEAD；命中不了就 next() 交回
// express.static，不改变任何既有行为。
const PRECOMPRESSED_TYPES = new Set(['.js', '.mjs', '.css', '.svg', '.json', '.xml', '.txt', '.html', '.map']);
const PRECOMPRESSED_ENCODINGS = [
  { token: 'br', ext: '.br' },
  { token: 'gzip', ext: '.gz' },
];

function assetCacheControl(filePath: string): string {
  return /\.html(?:\.(?:br|gz))?$/i.test(filePath)
    ? 'no-cache, no-store, must-revalidate'
    : 'public, max-age=31536000, immutable';
}

function precompressedAssets(rootDir: any) {
  const root = resolve(rootDir);
  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    // 预压缩件自身不参与协商，避免自己找自己
    if (/\.(br|gz)$/i.test(req.path)) return next();
    const ext = extname(req.path).toLowerCase();
    if (!PRECOMPRESSED_TYPES.has(ext)) return next();

    // 告诉缓存/代理：这份响应随 Accept-Encoding 变化，别把 br 版本发给不支持它的客户端。
    // 用 res.vary 而不是 setHeader：前者会把 Accept-Encoding **追加**进已有的 Vary 列表。
    res.vary('Accept-Encoding');

    const target = resolve(root, `.${decodeURIComponent(req.path)}`);
    // 挡住 ../ 穿越：解析后的路径必须仍在 dist 内
    if (target !== root && !target.startsWith(root + sep)) return next();

    const available = PRECOMPRESSED_ENCODINGS.filter(({ ext: suffix }) => {
      try {
        return statSync(target + suffix).isFile();
      } catch {
        return false;
      }
    });
    // Express 的标准协商处理 q=0、权重与通配符；只把实际存在的编码交给它。
    const accepted = req.acceptsEncodings([...available.map(item => item.token), 'identity']);
    if (accepted === 'identity') return next();
    const selected = available.find(item => item.token === accepted);
    if (selected) {
      const { token, ext: suffix } = selected;

      // Content-Type 按**原始**扩展名推断。这里必须传扩展名而不是完整路径：
      // Express 的 res.type 只要看到字符串里有 '/' 就原样当 Content-Type 用，
      // 传 '/assets/x.js' 会把头部填成那串路径本身。
      res.type(ext);
      res.setHeader('Content-Encoding', token);
      res.setHeader('Cache-Control', assetCacheControl(target));
      // 交给 res.sendFile 而不是自己读文件流转发，三个原因：
      // ① send 只在 Content-Type 未设置时才去推断（见它的 type()），所以上面那行能生效；
      // ② 它自带 ETag / Last-Modified / Range 处理，比自己转发完整；
      // ③ 项目的作用域守卫（server/music/scopeGuard.js）把「在 server/ 下转发媒体流」
      //    列为违规，判据是流式转发的写法；自己转发会让 music:guard 失败、连带构建挂掉。
      //    这条规则扫的是**源码文本**，所以注释里写出那种写法同样会命中。
      return res.sendFile(target + suffix, (error) => {
        if (error && !res.headersSent) next(error);
      });
    }
    if (!accepted) {
      try { if (statSync(target).isFile()) return res.status(406).end(); } catch { /* 交给静态 404 */ }
    }
    next();
  };
}

// 静态文件托管放在 CORS 前面：入口不缓存，带 hash 的构建资源与唯一命名上传图片长缓存。
app.use(precompressedAssets(DIST_DIR));
app.use(express.static(DIST_DIR, {
  setHeaders: (res, filePath) => {
    res.setHeader('Cache-Control', assetCacheControl(filePath));
  },
}));
app.use('/uploads', express.static(UPLOAD_DIR, {
  maxAge: '1y',
  immutable: true,
}));
app.use('/media-cache', express.static(IMAGE_CACHE_FILES_DIR, {
  maxAge: '1y',
  immutable: true,
  setHeaders: (res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  },
}));

// 未配置时保留公共 API 开放口径；显式配置后只接受列表内来源。鉴权仍由 Token 执行。
const corsOrigins = (process.env.CORS_ORIGIN ?? '').split(',').map(origin => origin.trim()).filter(Boolean);
app.use(cors(corsOrigins.length ? {
  origin(origin, callback) {
    if (!origin || corsOrigins.includes(origin)) callback(null, true);
    else callback(new Error('Not allowed by CORS'));
  },
} : undefined));
app.use(express.json({ limit: '2mb' }));

// 配置 Multer 图片上传（memoryStorage + Magic Number 检测）
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB限制
});

// 允许的图片 MIME 类型
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

// 访客统计中间件（在所有路由之前）
app.use(analyticsMiddleware);

app.get('/api/status', (_req, res) => {
  res.json({ ok: true, version: '1.0.0' });
});

// 每日推荐：单一服务实例供路由与北京时间 06:00 定时快照调度共享。
const musicMetadataService = createMusicMetadataService();
const musicSourceResolver = createBilibiliSourceResolver();
app.use('/api/music', createMusicMetadataRouter({ service: musicMetadataService, sourceResolver: musicSourceResolver }));
createDailyMusicRefreshScheduler({ service: musicMetadataService }).start();
// 启动即预热当日声源缓存：前端首次打开队列时通常已就绪，不必等逐曲检索。
// 失败静默：/sources 请求路径自身具备补查与降级能力。
void musicMetadataService.getDaily()
  .then((document) => musicSourceResolver.resolveDocument(document))
  .catch(() => {});

app.get('/api/media/github-heatmap', (_req, res) => {
  const cachedUrl = resolveCachedImageUrl(GITHUB_HEATMAP_SOURCE);
  res.setHeader('Cache-Control', 'no-store');
  if (cachedUrl === GITHUB_HEATMAP_SOURCE) {
    queueImageCacheRefresh('热力图即时');
  }
  res.redirect(302, cachedUrl);
});

app.post('/api/auth/login', loginRateLimit, async (req, res) => {
  const { username, password } = req.body ?? {};
  if (!username || !password) {
    return res.status(400).json({ message: '缺少账号或密码' });
  }

  try {
    const admin = await readAdmin();
    if (username === admin.username && verifyAdminPassword(password, admin)) {
      const token = nanoid(32);
      activeTokens.set(token, Date.now() + TOKEN_TTL_MS);
      clearLoginAttempts(req);
      return res.json({ token });
    }
  } catch (error) {
    return res.status((error as any).statusCode ?? 500).json({ message: '后台账号尚未配置' });
  }

  return res.status(401).json({ message: '账号或密码错误' });
});

app.post('/api/auth/logout', (req, res) => {
  const token = getBearerToken(req);
  if (token) {
    activeTokens.delete(token);
  }
  res.json({ ok: true });
});

app.get('/api/config', async (_req, res) => {
  const config = await readConfig();
  res.json(rewriteConfigImages(config));
});

app.put('/api/config', requireAuth, async (req, res) => {
  const payload = req.body;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !Array.isArray(payload.backgroundImages)) {
    return res.status(400).json({ message: '配置格式不正确' });
  }
  const pageCopyResult = validatePageCopy(payload.pageCopy);
  if (!pageCopyResult.ok) {
    return res.status(400).json({ message: '页面文案格式不正确' });
  }
  const normalizedPayload = { ...payload };
  if (payload.pageCopy !== undefined) {
    normalizedPayload.pageCopy = pageCopyResult.value;
  }
  const sourcePayload = restoreConfigImageSources(normalizedPayload);
  await writeConfig(sourcePayload);
  queueImageCacheRefresh('站点配置更新后', true);
  res.json(rewriteConfigImages(sourcePayload));
});

app.get('/api/profile', async (_req, res) => {
  const profile = await readProfile();
  res.json(rewriteProfileImages(profile));
});

app.put('/api/profile', requireAuth, async (req, res) => {
  const validation = validateProfilePayload(req.body);
  if (!validation.ok) {
    return res.status(400).json({ message: '个人资料格式不正确' });
  }
  const payload = restoreProfileImageSources(validation.value);
  await writeProfile(payload);
  queueImageCacheRefresh('个人资料更新后', true);
  res.json(rewriteProfileImages(payload));
});

app.get('/api/posts', async (req, res) => {
  const { search } = req.query;
  const sourcePosts = (await readPosts()).filter((post) => post.published || isAuthenticatedRequest(req));

  // 列表接口：只用预计算字段，不读 .md 文件
  let posts = sourcePosts
    .map((post) => ({
      ...post,
      wordCount: post.wordCount ?? 0,
      readingMinutes: post.readingMinutes ?? 1,
    }))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  // 仅在搜索时读取正文生成 searchText
  if (search) {
    const term = String(search).toLowerCase();
    const enriched = await Promise.all(
      posts.map((post) => enrichPostMeta(post, { includeSearchText: true })),
    );
    posts = enriched.filter(
      (post) =>
        post.title.toLowerCase().includes(term) ||
        post.summary.toLowerCase().includes(term) ||
        post.tags.some((tag) => tag.toLowerCase().includes(term)) ||
        (post.searchText ?? '').toLowerCase().includes(term),
    );
  }

  res.json(posts.map(rewritePostImage));
});

app.get('/api/posts/:slug', async (req, res) => {
  await withFileLock(POSTS_PATH, async () => {
    const { slug } = req.params;
    const posts = await readPosts();
    const post = posts.find((item) => item.slug === slug);
    if (!post || (!post.published && !isAuthenticatedRequest(req))) {
      return res.status(404).json({ message: '未找到文章' });
    }
    const content = await readPostContent(slug);
    const enriched = await enrichPostMeta(post);
    res.json({ ...rewritePostImage(enriched), content, revision: postRevision(post, content) });
  });
});

app.get('/api/timeline', async (_req, res) => {
  const events = await readTimeline();
  const validation = validateTimelineDocument(events);
  if (!validation.ok) return res.status(500).json({ message: 'Timeline 数据校验失败', errors: validation.errors });
  res.json(validation.value);
});

app.put('/api/timeline', requireAuth, async (req, res) => {
  const result = await withFileLock(TIMELINE_PATH, async () => {
    const currentRaw = await readJSON(TIMELINE_PATH);
    const currentValidation = validateTimelineDocument(currentRaw);
    if (!currentValidation.ok) {
      return { status: 500, body: { message: 'Timeline 数据校验失败', errors: currentValidation.errors } };
    }
    const current = currentValidation.value;
    // Express 5 起未解析的请求体是 undefined（v4 里是 {}）。校验器能处理非对象，
    // 但下面要直接读 baseLastGitSyncAt，所以这里显式兜底，避免无 body 请求抛异常。
    const patchBody = req.body ?? {};
    const patchValidation = validateTimelinePatch(patchBody, current);
    if (!patchValidation.ok) {
      return { status: patchValidation.status ?? 400, body: { message: 'Timeline patch 格式不正确', errors: patchValidation.errors } };
    }
    if (patchBody.baseLastGitSyncAt !== current.meta.lastGitSyncAt) {
      return { status: 409, body: { message: 'Timeline Git 事实已更新，请重新载入后再保存', code: 'TIMELINE_FACT_CONFLICT' } };
    }
    const merged = mergeTimelinePatch(current, patchValidation.value);
    const mergedValidation = validateTimelineDocument(merged);
    if (!mergedValidation.ok) {
      return { status: 400, body: { message: 'Timeline patch 合并后校验失败', errors: mergedValidation.errors } };
    }
    await writeJSONAtomic(TIMELINE_PATH, mergedValidation.value, { locked: true });
    return { status: 200, body: mergedValidation.value };
  });
  res.status(result.status).json(result.body);
});

app.get('/sitemap.xml', async (_req, res) => {
  const posts = (await readPosts()).filter((post) => post.published);
  const urls = [
    { loc: `${SITE_URL}/`, priority: '1.0' },
    { loc: `${SITE_URL}/blog`, priority: '0.9' },
    { loc: `${SITE_URL}/timeline`, priority: '0.7' },
    ...posts.map((post) => ({
      loc: `${SITE_URL}/blog/${encodeURIComponent(post.slug)}`,
      lastmod: post.updatedAt ?? post.createdAt,
      priority: '0.8',
    })),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map(
      (url) =>
        `  <url>\n    <loc>${escapeXml(url.loc)}</loc>${url.lastmod ? `\n    <lastmod>${escapeXml(url.lastmod)}</lastmod>` : ''}\n    <priority>${url.priority}</priority>\n  </url>`,
    )
    .join('\n')}\n</urlset>\n`;

  res.type('application/xml').send(xml);
});

app.get('/rss.xml', async (_req, res) => {
  const config = await readConfig().catch(() => defaultConfig);
  const posts = (await readPosts())
    .filter((post) => post.published)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, 20);

  const items = await Promise.all(
    posts.map(async (post) => {
      const content = await readPostContent(post.slug);
      const link = `${SITE_URL}/blog/${encodeURIComponent(post.slug)}`;
      return `    <item>\n      <title>${escapeXml(post.title)}</title>\n      <link>${escapeXml(link)}</link>\n      <guid>${escapeXml(link)}</guid>\n      <pubDate>${new Date(post.createdAt).toUTCString()}</pubDate>\n      <description>${escapeXml(post.summary || stripMarkup(content).slice(0, 200))}</description>\n    </item>`;
    }),
  );

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n  <channel>\n    <title>${escapeXml(config.siteTitle)}</title>\n    <link>${escapeXml(SITE_URL)}</link>\n    <description>${escapeXml(config.heroSubtitle)}</description>\n${items.join('\n')}\n  </channel>\n</rss>\n`;

  res.type('application/rss+xml').send(xml);
});

// robots.txt：此前没有这条路由，请求会被下面的 Vue History 兜底当成前端路由，
// 返回 200 + text/html 的 index.html——爬虫拿到一坨 HTML 当 robots 解析。
app.get('/robots.txt', (_req, res) => {
  const lines = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin-guanli',
    'Disallow: /api/',
    '',
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
  ];
  res.type('text/plain').send(lines.join('\n'));
});

app.post('/api/posts', requireAuth, async (req, res) => {
  await withFileLock(POSTS_PATH, async () => {
    const validation = validatePostPayload(req.body, true);
    if (!validation.ok) return res.status(400).json({ message: validation.message });
    const payload = restorePostImageSource(validation.value);
    const posts = await readPosts();

    // 优化文件命名：使用时间戳+随机ID，避免暴露标题敏感信息
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19); // YYYY-MM-DDTHH-MM-SS
    const randomId = nanoid(8); // 8位随机ID
    const slug = payload.slug ? slugify(payload.slug) : `${timestamp}_${randomId}`;
    if (!slug) {
      return res.status(400).json({ message: 'slug 不能为空' });
    }

    if (posts.some((post) => post.slug === slug)) {
      return res.status(409).json({ message: 'slug 已存在，请更换标题或自定义 slug' });
    }
    const now = new Date().toISOString();
    const content = payload.content ?? '';
    const wordCount = countWords(content);
    const readingMinutes = Math.max(1, Math.ceil(wordCount / 450));
    const meta = {
      slug,
      title: payload.title,
      summary: payload.summary ?? '',
      tags: payload.tags ?? [],
      cover: payload.cover ?? '',
      createdAt: now,
      updatedAt: now,
      published: payload.published ?? true,
      wordCount,
      readingMinutes,
    };
    posts.push(meta);
    await writeFileAtomic(join(CONTENT_DIR, `${slug}.md`), content, 'utf-8');
    await writePosts(posts, true);
    queueImageCacheRefresh('博客创建后', true);
    res.status(201).json(rewritePostImage(meta));
  });
});

app.put('/api/posts/:slug', requireAuth, async (req, res) => {
  await withFileLock(POSTS_PATH, async () => {
    const { slug } = req.params;
    const validation = validatePostPayload(req.body, false);
    if (!validation.ok) return res.status(400).json({ message: validation.message });
    const payload = restorePostImageSource(validation.value);
    const posts = await readPosts();
    const index = posts.findIndex((post) => post.slug === slug);
    if (index === -1) {
      return res.status(404).json({ message: '文章不存在' });
    }
    const current = posts[index];
    // 发布开关等局部命令保留原语义；整篇正文写入必须基于明确的读取版本。
    const revision = req.body.revision;
    if (payload.content !== undefined && revision === undefined) {
      return res.status(428).json({ message: '请重新载入文章后再保存；当前编辑已保留。' });
    }
    if (revision !== undefined) {
      if (typeof revision !== 'string' || !/^[a-f0-9]{64}$/.test(revision)) {
        return res.status(400).json({ message: '文章版本格式不正确，请重新载入。' });
      }
      if (revision !== postRevision(current, await readPostContent(slug))) {
        return res.status(409).json({ code: 'POST_REVISION_CONFLICT', message: '文章已在其他页面更新，本次未覆盖；请载入最新版本后合并修改。' });
      }
    }
    const newSlug = payload.slug ? slugify(payload.slug) : slug;
    if (!newSlug) {
      return res.status(400).json({ message: 'slug 不能为空' });
    }
    if (newSlug !== slug && posts.some((post) => post.slug === newSlug)) {
      return res.status(409).json({ message: 'slug 已存在，请更换标题或自定义 slug' });
    }
    const updated = {
      ...current,
      ...withoutPostContent(payload),
      slug: newSlug,
      updatedAt: new Date().toISOString(),
    };

    // 如果内容有变化，重新计算字数
    if (payload.content !== undefined) {
      const wordCount = countWords(payload.content);
      updated.wordCount = wordCount;
      updated.readingMinutes = Math.max(1, Math.ceil(wordCount / 450));
    }

    posts[index] = updated;
    const oldPath = join(CONTENT_DIR, `${slug}.md`);
    const newPath = join(CONTENT_DIR, `${newSlug}.md`);
    if (payload.content !== undefined) {
      await writeFileAtomic(newPath, payload.content, 'utf-8');
    } else if (newSlug !== slug) {
      const existingContent = await readFile(oldPath, 'utf-8').catch(() => '');
      await writeFileAtomic(newPath, existingContent, 'utf-8');
    }
    await writePosts(posts, true);
    if (newSlug !== slug && (await pathExists(oldPath))) {
      await remove(oldPath);
    }
    queueImageCacheRefresh('博客更新后', true);
    res.json(rewritePostImage(updated));
  });
});

// ========== 图片上传 API（Magic Number 检测） ==========
app.post('/api/upload', requireAuth, upload.single('image'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: '未选择文件' });
  }

  // Magic Number 检测：读取文件头判断真实类型
  const type = await fileTypeFromBuffer(req.file.buffer);
  if (!type || !ALLOWED_IMAGE_TYPES.includes(type.mime)) {
    return res.status(400).json({ message: '文件类型不允许（仅支持 jpeg, png, gif, webp）' });
  }

  // 按日期分类存储
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const datePath = join(UPLOAD_DIR, String(year), month);
  await ensureDir(datePath);

  const timestamp = Date.now();
  const randomId = nanoid(8);
  const filename = `${timestamp}_${randomId}.${type.ext}`;
  const filePath = join(datePath, filename);
  await writeFile(filePath, req.file.buffer);

  const relativePath = `${year}/${month}/${filename}`;
  const fileUrl = `/uploads/${relativePath}`;

  res.json({
    url: fileUrl,
    filename,
    size: req.file.size,
    mimetype: type.mime,
  });
});

app.delete('/api/posts/:slug', requireAuth, async (req, res) => {
  await withFileLock(POSTS_PATH, async () => {
    const { slug } = req.params;
    const posts = await readPosts();
    const filtered = posts.filter((post) => post.slug !== slug);
    if (filtered.length === posts.length) {
      return res.status(404).json({ message: '文章不存在' });
    }

    // 级联清理：提取文章中引用的图片并删除
    const filePath = join(CONTENT_DIR, `${slug}.md`);
    try {
      if (await pathExists(filePath)) {
        const content = await readFile(filePath, 'utf-8');
        const imageUrls = content.match(/\/uploads\/[\w/.-]+\.\w+/g) || [];
        for (const url of imageUrls) {
          const imgPath = join(ROOT_DIR, 'public', url);
          if (await pathExists(imgPath)) {
            await remove(imgPath).catch(() => {});
          }
        }
      }
    } catch (e) {
      console.warn('[server] 级联清理图片失败:', (e as any).message);
    }

    await writePosts(filtered, true);

    // 级联清理：个人资料的"详细介绍文章"指向被删文章时解除引用，
    // 避免悬空 slug 长期留在 profile.json（首页按钮另有 publishedPosts 解析兜底）
    try {
      await withFileLock(PROFILE_PATH, async () => {
        const profile = await readProfile();
        if (profile && profile.aboutPostSlug === slug) {
          profile.aboutPostSlug = '';
          await writeJSONAtomic(PROFILE_PATH, profile, { locked: true });
        }
      });
    } catch (e) {
      console.warn('[server] 清理个人资料文章引用失败:', (e as any).message);
    }

    if (await pathExists(filePath)) {
      await remove(filePath);
    }
    res.json({ ok: true });
  });
});

// ========== 孤儿图片检测 API ==========
app.get('/api/media/orphans', requireAuth, async (_req, res) => {
  // 1. 扫描 public/uploads/ 下所有图片文件
  const allFiles: any[] = [];
  if (await pathExists(UPLOAD_DIR)) {
    const walk = async (dir) => {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(fullPath);
        } else if (/\.(jpg|jpeg|png|gif|webp)$/i.test(entry.name)) {
          const stat = await fs.stat(fullPath);
          allFiles.push({
            path: fullPath.replace(join(ROOT_DIR, 'public'), '').replace(/\\/g, '/'),
            size: stat.size,
          });
        }
      }
    };
    await walk(UPLOAD_DIR);
  }

  // 2. 遍历所有文章 content，收集引用的图片路径
  const posts = await readPosts();
  const referenced = new Set();
  for (const post of posts) {
    const contentPath = join(CONTENT_DIR, `${post.slug}.md`);
    if (await pathExists(contentPath)) {
      const content = await readFile(contentPath, 'utf-8');
      const urls = content.match(/\/uploads\/[\w/.-]+\.\w+/g) || [];
      urls.forEach((url) => referenced.add(url));
    }
  }

  // 3. 返回差集
  const orphans = allFiles.filter((f: any) => !referenced.has(f.path));
  const totalSize = orphans.reduce((s: number, f: any) => s + f.size, 0);

  res.json({
    orphans: orphans.map((f: any) => f.path),
    count: orphans.length,
    totalSize,
  });
});

// ========== 访客统计 API ==========
app.get('/api/analytics/stats', requireAuth, async (_req, res) => {
  const stats = await getStats();
  res.json(stats || {});
});

app.get('/api/analytics/visitors', requireAuth, async (req, res) => {
  const { page = 1, limit = 50, startDate, endDate, q } = req.query;
  const pageNumber = Math.max(1, Number.parseInt(String(page), 10) || 1);
  const limitNumber = Math.min(200, Math.max(1, Number.parseInt(String(limit), 10) || 50));
  const result = await getVisitors({
    page: pageNumber,
    limit: limitNumber,
    startDate,
    endDate,
    q,
  });
  res.json(result);
});

// ===== Steam 实时状态代理 =====
import { ProxyAgent, setGlobalDispatcher } from 'undici';

// 本地开发环境可能需要代理访问 Steam API
const STEAM_PROXY = process.env.STEAM_PROXY ?? process.env.HTTPS_PROXY ?? process.env.https_proxy ?? '';
if (STEAM_PROXY) {
  setGlobalDispatcher(new ProxyAgent(STEAM_PROXY));
  console.log(`[Steam] 使用代理: ${STEAM_PROXY}`);
}

let steamCache: any = null; // { data, ts }
const STEAM_CACHE_TTL = 60_000; // 60 秒缓存
let steamPrivacyWarn = false; // 隐私警告只输出一次

// 已拥有的游戏缓存（含 playtime_forever，5 分钟刷新一次）
let ownedGamesCache: any = null; // { games: [{appid, playtime_forever}], ts }
const OWNED_GAMES_CACHE_TTL = 300_000; // 5 分钟

// 游戏详情缓存（Steam Store API，10 分钟刷新一次）
let gameDetailsCache = new Map(); // appId → { data, ts }
const GAME_DETAILS_CACHE_TTL = 600_000; // 10 分钟

/** 从 GetOwnedGames 获取指定游戏的总游玩时长（分钟） */
async function fetchGamePlaytime(apiKey: any, steamId: any, appId: any) {
  if (!appId) return 0;
  const now = Date.now();

  // 命中缓存直接查找
  if (ownedGamesCache && now - (ownedGamesCache as any).ts < OWNED_GAMES_CACHE_TTL) {
    const game = (ownedGamesCache as any).games.find((g: any) => g.appid === appId);
    return game ? game.playtime_forever : 0;
  }

  try {
    const url = `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${apiKey}&steamid=${steamId}&format=json&include_appinfo=false`;
    const resp = await fetch(url);
    if (!resp.ok) return 0;
    const json: any = await resp.json();
    const games = json?.response?.games || [];
    ownedGamesCache = { games, ts: now };
    const game = games.find((g) => g.appid === appId);
    return game ? game.playtime_forever : 0;
  } catch {
    return 0;
  }
}

// 成就缓存（5 分钟）
let achievementsCache = new Map(); // appId → { data, ts }
const ACHIEVEMENTS_CACHE_TTL = 300_000;

/** 从 GetUserStatsForGame 获取成就进度 */
async function fetchGameAchievements(apiKey: any, steamId: any, appId: any) {
  if (!appId) return null;
  const now = Date.now();

  const cached = achievementsCache.get(appId);
  if (cached && now - cached.ts < ACHIEVEMENTS_CACHE_TTL) {
    return cached.data;
  }

  try {
    const url = `https://api.steampowered.com/ISteamUserStats/GetUserStatsForGame/v2/?key=${apiKey}&steamid=${steamId}&appid=${appId}`;
    const resp = await fetch(url);
    if (!resp.ok) {
      // 403 或 400 = 该游戏无成就或未公开
      return null;
    }
    const json: any = await resp.json();
    const achievements = (json as any)?.playerstats?.achievements;
    if (!achievements || !Array.isArray(achievements)) return null;

    // 统计已解锁的成就数
    const unlocked = achievements.filter((a) => a.achieved === 1).length;
    const total = achievements.length;

    const data = { unlocked, total };
    achievementsCache.set(appId, { data, ts: now });
    return data;
  } catch {
    return null;
  }
}

/** 从 Steam Store API 获取游戏详情（描述、类型、开发商等，无需 API Key） */
async function fetchGameDetails(appId: any) {
  if (!appId) return null;
  const now = Date.now();

  // 命中缓存
  const cached = gameDetailsCache.get(appId);
  if (cached && now - cached.ts < GAME_DETAILS_CACHE_TTL) {
    return cached.data;
  }

  // Steam Store API 对数据中心 IP 经常返回 success=false
  // 改用 SteamSpy API（不限 IP）+ Steam CDN 图片
  try {
    const [storeResp, spyResp] = await Promise.all([
      fetch(`https://store.steampowered.com/api/appdetails?appids=${appId}&l=schinese`, {
        headers: {
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
      }).catch(() => null),
      fetch(`https://steamspy.com/api.php?request=appdetails&appid=${appId}`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
      }).catch(() => null),
    ]);

    let details = {
      shortDescription: '',
      headerImage: '',
      developers: [],
      publishers: [],
      genres: [],
      releaseDate: '',
      price: '',
    };

    // 优先用 Steam Store API
    if (storeResp && storeResp.ok) {
      const json = await storeResp.json();
      const entry = json?.[String(appId)] || json?.[appId];
      if (entry?.success && entry?.data) {
        const info = entry.data;
        details = {
          shortDescription: info.short_description || '',
          headerImage: info.header_image || '',
          developers: info.developers || [],
          publishers: info.publishers || [],
          genres: (info.genres || []).map((g) => g.description),
          releaseDate: info.release_date?.date || '',
          price: info.is_free ? '免费' : (info.price_overview?.final_formatted || ''),
        };
        console.log('[Steam] Store API 字段: desc=', details.shortDescription?.slice(0, 30) || '(空)', '| img=', details.headerImage ? 'OK' : '(空)', '| genres=', details.genres.length, '| dev=', details.developers.join(','));
      } else {
        console.log('[Steam] Store API success=', entry?.success, '无 data');
      }
    }

    // 如果 Steam Store API 失败，用 SteamSpy 补充
    if (!details.shortDescription && spyResp && spyResp.ok) {
      const spy: any = await spyResp.json();
      if (spy) {
        details.shortDescription = (spy as any).short_description || (spy as any).developer || '';
        details.developers = spy.developer ? spy.developer.split(',').map((s) => s.trim()) : [];
        details.publishers = (spy as any).publisher ? spy.publisher.split(',').map((s) => s.trim()) : [];
        details.genres = (spy as any).genre ? spy.genre.split(',').map((s) => s.trim()).filter(Boolean) : [];
        details.headerImage = `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/capsule_616x353.jpg`;
        if ((spy as any).price) {
          details.price = spy.price === '0' ? '免费' : spy.price;
        }
      }
    }

    // 至少有描述或图片才缓存
    if (details.shortDescription || details.headerImage) {
      gameDetailsCache.set(appId, { data: details, ts: now });
      console.log('[Steam] gameDetails 获取成功 (appId:', appId, ') 来源:', storeResp?.ok ? 'store' : 'steamspy');
      return details;
    }

    console.error('[Steam] gameDetails 全部失败, appId:', appId);
    return null;
  } catch (err) {
    console.error('[Steam] fetchGameDetails 异常:', (err as any).message);
    return null;
  }
}

app.get('/api/steam-status', async (_req, res) => {
  const steamConfig = await readSteam();
  const apiKey = steamConfig.apiKey;
  const steamId = steamConfig.steamId;

  // 未配置 Steam 密钥时返回离线兜底
  if (!apiKey || !steamId) {
    return res.json({ status: 'offline', gameInfo: null, lastSeen: null });
  }

  // 命中缓存直接返回
  const now = Date.now();
  if (steamCache && now - steamCache.ts < STEAM_CACHE_TTL) {
    return res.json(steamCache.data);
  }

  try {
    const url = `https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key=${apiKey}&steamids=${steamId}`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`Steam API ${resp.status}`);
    const json: any = await resp.json();
    const player = json?.response?.players?.[0];

    if (!player) {
      const data = { status: 'offline', gameInfo: null, lastSeen: null };
      steamCache = { data, ts: now };
      return res.json(data);
    }

    // personastate: 0=Offline, 1=Online, 2=Busy, 3=Away, 4=Snooze, 5/6=Trade/Play
    const isOnline = player.personastate > 0;
    const gameName = player.gameextrainfo || '';
    // FlowTrak 系列（含 Demo）不展示为游玩中，降级为在线
    const isHiddenGame = gameName.toLowerCase().includes('flowtrak');
    const isPlaying = !!gameName && !isHiddenGame;

    // 诊断日志：帮助排查"启动游戏但显示 online"的问题
    console.log('[Steam] personastate:', player.personastate, '| gameextrainfo:', player.gameextrainfo || '(空)', '| gameid:', player.gameid || '(空)', '| → isPlaying:', isPlaying, '| isOnline:', isOnline);

    // 如果 gameextrainfo 为空但 personastate 显示在线，提示可能是隐私设置问题
    if (isOnline && !gameName && !steamPrivacyWarn) {
      console.warn('[Steam] 用户在线但 gameextrainfo 为空 — 请检查 Steam 隐私设置：个人资料 → 隐私设置 → 游戏详情 = 公开');
      steamPrivacyWarn = true; // 每次进程启动只警告一次
    }

    let data;
    if (isPlaying) {
      // 正在玩游戏 — 获取封面 + 真实时长 + 游戏详情
      const gameId = parseInt(player.gameid);
      let capsuleUrl = '';
      if (gameId) {
        capsuleUrl = `https://cdn.akamai.steamstatic.com/steam/apps/${gameId}/capsule_616x353.jpg`;
      }
      // 并行获取游玩时长、游戏详情、成就
      const [playtimeMinutes, gameDetails, achievements] = await Promise.all([
        fetchGamePlaytime(apiKey, steamId, gameId),
        fetchGameDetails(gameId),
        fetchGameAchievements(apiKey, steamId, gameId),
      ]);
      console.log('[Steam] gameId:', gameId, '| playtime:', playtimeMinutes, 'min | gameDetails:', gameDetails ? 'OK' : 'NULL', '| achievements:', achievements ? `${achievements.unlocked}/${achievements.total}` : '无');
      data = {
        status: 'playing',
        gameInfo: {
          name: player.gameextrainfo,
          playtime: playtimeMinutes, // 分钟
          capsuleUrl,
        },
        gameDetails,
        achievements,
        lastSeen: null,
      };
    } else if (isOnline) {
      data = {
        status: 'online',
        gameInfo: null,
        lastSeen: null,
      };
    } else {
      // 离线 — 计算 lastSeen
      let lastSeen: any = null;
      if (player.lastlogoff) {
        const diff = Math.floor((now / 1000 - player.lastlogoff) / 60); // 分钟
        if (diff < 60) lastSeen = `${diff} min ago`;
        else if (diff < 1440) lastSeen = `${Math.floor(diff / 60)} hr ago`;
        else lastSeen = `${Math.floor(diff / 1440)} days ago`;
      }
      data = { status: 'offline', gameInfo: null, lastSeen };
    }

    steamCache = { data, ts: now };
    res.json(data);
  } catch (error) {
    console.error('[Steam] 状态获取失败:', (error as any).message);
    // 降级返回离线
    res.json({ status: 'offline', gameInfo: null, lastSeen: null });
  }
});


// ========== 前端静态文件托管 + Vue History 路由兜底 ==========
// 社交分享卡片：微信 / QQ / Twitter / Discord 等抓取器不执行 JS，
// 读不到前端 setPageMeta 运行时写的 og:*，只看得到 index.html 里的静态标签。
// 静态标签是全站兜底值，博客详情必须在这里换成本文的值，
// 否则每条分享出去的链接都是同一张卡、且没有封面图。
let indexHtmlCache = { html: null, mtimeMs: 0 };

async function readIndexHtml() {
  const file = join(DIST_DIR, 'index.html');
  const stat = await fs.stat(file).catch(() => null);
  if (!stat) return null;
  if (indexHtmlCache.html && indexHtmlCache.mtimeMs === stat.mtimeMs) return indexHtmlCache.html;
  const html = await readFile(file, 'utf8');
  indexHtmlCache = { html, mtimeMs: stat.mtimeMs };
  return html;
}

/** 绝对化分享用图片地址：data/ 里既可能存外链，也可能存 /uploads 相对路径 */
function toAbsoluteAssetUrl(value: any) {
  if (!value) return '';
  try {
    return new URL(value, `${SITE_URL}/`).href;
  } catch {
    return '';
  }
}

/** 把 index.html 里的一处 <meta> 内容替换掉；属性名同样转义，避免内容逃逸出标签 */
function replaceMetaContent(html: any, selector: any, content: any) {
  const escaped = escapeXml(content);
  const pattern = new RegExp(`(<meta\\s+${selector}\\s+content=")[^"]*(")`, 'i');
  return pattern.test(html) ? html.replace(pattern, `$1${escaped}$2`) : html;
}

function injectPostMeta(html: any, post: any, config: any) {
  const siteName = config.siteTitle || defaultConfig.siteTitle;
  const fallbackDescription = config.heroSubtitle || defaultConfig.heroSubtitle;
  const title = `${post.title} | ${siteName}`;
  const description = (post.summary || '').trim() || fallbackDescription;
  const url = `${SITE_URL}/blog/${encodeURIComponent(post.slug)}`;
  const image = toAbsoluteAssetUrl(post.cover);

  let output = html;
  output = output.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeXml(title)}</title>`);
  output = replaceMetaContent(output, 'name="description"', description);
  output = replaceMetaContent(output, 'property="og:title"', title);
  output = replaceMetaContent(output, 'property="og:description"', description);
  output = replaceMetaContent(output, 'property="og:type"', 'article');
  output = replaceMetaContent(output, 'name="twitter:title"', title);
  output = replaceMetaContent(output, 'name="twitter:description"', description);
  if (image) {
    output = replaceMetaContent(output, 'property="og:image"', image);
    output = replaceMetaContent(output, 'name="twitter:image"', image);
  }
  output = output.replace(
    /(<meta\s+name="twitter:card"\s+content=")[^"]*(")/i,
    `$1${image ? 'summary_large_image' : 'summary'}$2`,
  );
  return output.replace(
    '</head>',
    `  <meta property="og:url" content="${escapeXml(url)}" />\n    <link rel="canonical" href="${escapeXml(url)}" />\n  </head>`,
  );
}

// History 路由兜底：API 与静态媒体缺失时不返回 HTML，避免浏览器把错误页当图片。
// Express 5 起通配符必须命名（path-to-regexp v8）：旧的 '*' 会直接抛错、服务起不来。
// 用 '/{*splat}' 而不是 '/*splat'——后者不匹配根路径 '/'，首页就没人兜了。
app.use('/api', (_req, res) => res.status(404).json({ message: '接口不存在' }));

app.get('/{*splat}', async (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/media-cache')) {
    return next();
  }

  const blogMatch = /^\/blog\/([^/]+)\/?$/.exec(req.path);
  res.setHeader('Cache-Control', assetCacheControl('index.html'));
  if (blogMatch) {
    let slug: string;
    try { slug = decodeURIComponent(blogMatch[1]); }
    catch { return res.status(400).type('text').send('地址编码不正确'); }
    const post = (await readPosts()).find(
      (item) => item.published && item.slug === slug,
    );
    const html = await readIndexHtml();
    if (post && html) {
      const config = await readConfig().catch(() => defaultConfig);
      return res.type('html').send(injectPostMeta(html, post, config));
    }
    return res.status(404).sendFile(join(DIST_DIR, 'index.html'));
  }

  const pagePath = req.path.replace(/\/+$/, '') || '/';
  const knownPage = ['/', '/blog', '/timeline'].includes(pagePath)
    || /^\/admin-guanli(?:\/login|\/blog\/new|\/blog\/[^/]+\/edit|\/page-copy|\/timeline|\/analytics)?$/.test(pagePath);
  res.status(knownPage ? 200 : 404).sendFile(join(DIST_DIR, 'index.html'));
});

app.use((error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const message = (error as any).message === 'Not allowed by CORS'
    ? '跨域来源未被允许'
    : (error as any).message || '服务器内部错误';
  const statusCode = (error as any).statusCode ?? error.status ?? ((error as any).message === 'Not allowed by CORS' ? 403 : 500);

  if (statusCode >= 500) {
    console.error('[API] 请求处理失败:', error);
  }

  res.status(statusCode).json({ message });
});

// 图片缓存属于性能增强，初始化失败时回退远程地址，不能阻断主站启动。
const imageCacheInitialization = initializeImageCache().catch((error) => {
  console.warn('[image-cache] 初始化失败，暂时使用远程图片:', (error as any).message);
});

// 初始化并启动服务器
Promise.all([bootstrapStorage(), initAnalytics(), imageCacheInitialization]).then(() => {
  app.listen(PORT, () => {
    console.log(`🚀 API server running at http://localhost:${PORT}`);
    startImageCacheScheduler();
  });
});
