import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { dirname, join, extname } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs-extra';
const {
  ensureDir,
  ensureFile,
  pathExists,
  readJSON,
  readFile,
  remove,
  writeFile,
  writeJSON,
} = fs;
import { nanoid } from 'nanoid';
import { initAnalytics, getStats, getVisitors, analyticsMiddleware } from './analytics.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = join(__dirname, '..');
const DATA_DIR = join(ROOT_DIR, 'data');
const CONTENT_DIR = join(ROOT_DIR, 'content');
const UPLOAD_DIR = join(ROOT_DIR, 'public', 'uploads'); // 图片上传目录

const CONFIG_PATH = join(DATA_DIR, 'config.json');
const PROFILE_PATH = join(DATA_DIR, 'profile.json');
const POSTS_PATH = join(DATA_DIR, 'posts.json');
const ADMIN_PATH = join(DATA_DIR, 'admin.json');
const TIMELINE_PATH = join(DATA_DIR, 'timeline.json');
const SITE_URL = (process.env.SITE_URL ?? 'http://localhost:5173').replace(/\/$/, '');

const activeTokens = new Set();

const defaultConfig = {
  siteTitle: 'Nebula Nexus',
  heroTitle: '未来之名的 Blog',
  heroSubtitle: '记录灵感、产品思考与技术探索',
  heroButtonLabel: '展开更多',
  splashTagline: 'Interactive Web Odyssey',
  splashEnabled: true,
  homeSignature: '保持热爱，奔赴山海。',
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
    { label: 'GitHub', icon: 'pi pi-github', url: 'https://github.com/' },
    { label: 'LinkedIn', icon: 'pi pi-linkedin', url: 'https://www.linkedin.com/' },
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
    slug: 'welcome-to-nebula',
    title: '欢迎来到星云日志',
    summary: '这是一篇示例文章，展示自动生成的博客版式。',
    tags: ['intro', 'design'],
    cover: 'https://images.unsplash.com/photo-1527443154391-507e9dc6c5cc?auto=format&fit=crop&w=1600&q=80',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    published: true,
  },
];

function getEnvAdmin() {
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD;

  if (!username || !password) {
    return null;
  }

  return { username, password };
}

function stripMarkup(input = '') {
  return String(input)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[`*_~>#\-[\]\(\)!]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function countWords(input = '') {
  const text = stripMarkup(input);
  const cjkCount = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const latinCount = (text.replace(/[\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9]+(?:[-'][A-Za-z0-9]+)*/g) ?? []).length;
  return cjkCount + latinCount;
}

function escapeXml(input = '') {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function readPostContent(slug) {
  return readFile(join(CONTENT_DIR, `${slug}.md`), 'utf-8').catch(() => '');
}

async function enrichPostMeta(post, options = {}) {
  const content = await readPostContent(post.slug);
  const wordCount = countWords(content);
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 450));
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
    await writeJSON(CONFIG_PATH, defaultConfig, { spaces: 2 });
  }

  if (!(await pathExists(PROFILE_PATH))) {
    await writeJSON(PROFILE_PATH, defaultProfile, { spaces: 2 });
  }

  if (!(await pathExists(POSTS_PATH))) {
    await writeJSON(POSTS_PATH, defaultPosts, { spaces: 2 });
    await ensureFile(join(CONTENT_DIR, `${defaultPosts[0].slug}.md`));
    await writeFile(
      join(CONTENT_DIR, `${defaultPosts[0].slug}.md`),
      `# 欢迎来到星云日志\n\n这是一个示例博客，用于展示自动生成的页面布局。你可以在管理后台更新这篇文章或删除它。`,
      'utf-8',
    );
  }

  if (!(await pathExists(ADMIN_PATH))) {
    const envAdmin = getEnvAdmin();
    if (envAdmin) {
      await writeJSON(ADMIN_PATH, envAdmin, { spaces: 2 });
    } else {
      console.warn('Admin credentials are not configured. Create data/admin.json or set ADMIN_USERNAME and ADMIN_PASSWORD.');
    }
  }
}

async function readConfig() {
  return readJSON(CONFIG_PATH);
}

async function writeConfig(data) {
  return writeJSON(CONFIG_PATH, data, { spaces: 2 });
}

async function readProfile() {
  return readJSON(PROFILE_PATH);
}

async function writeProfile(data) {
  return writeJSON(PROFILE_PATH, data, { spaces: 2 });
}

async function readPosts() {
  return readJSON(POSTS_PATH);
}

async function writePosts(data) {
  return writeJSON(POSTS_PATH, data, { spaces: 2 });
}

async function readTimeline() {
  if (!(await pathExists(TIMELINE_PATH))) {
    await writeJSON(TIMELINE_PATH, [], { spaces: 2 });
  }
  return readJSON(TIMELINE_PATH);
}

async function readAdmin() {
  if (await pathExists(ADMIN_PATH)) {
    return readJSON(ADMIN_PATH);
  }

  const envAdmin = getEnvAdmin();
  if (envAdmin) {
    return envAdmin;
  }

  const error = new Error('Admin credentials are not configured');
  error.statusCode = 503;
  throw error;
}

function slugify(input) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u4e00-\u9fa5\s-]/g, '')
    .replace(/\s+/g, '-');
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header) {
    return res.status(401).json({ message: '缺少身份令牌' });
  }
  const [, token] = header.split(' ');
  if (!token || !activeTokens.has(token)) {
    return res.status(401).json({ message: '令牌无效或已过期' });
  }
  return next();
}

const app = express();
const PORT = process.env.PORT ?? 4000;

// 配置 Multer 图片上传
// 按日期分类存储：uploads/YYYY/MM/timestamp_randomid.ext
const storage = multer.diskStorage({
  destination: async (_req, _file, cb) => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const datePath = join(UPLOAD_DIR, String(year), month);
    await ensureDir(datePath);
    cb(null, datePath);
  },
  filename: (_req, file, cb) => {
    const timestamp = Date.now();
    const randomId = nanoid(8);
    const ext = extname(file.originalname);
    cb(null, `${timestamp}_${randomId}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB限制
  fileFilter: (_req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const mimeType = allowedTypes.test(file.mimetype);
    const extName = allowedTypes.test(extname(file.originalname).toLowerCase());
    if (mimeType && extName) {
      return cb(null, true);
    }
    cb(new Error('只允许上传图片文件 (jpeg, jpg, png, gif, webp)'));
  }
});

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(UPLOAD_DIR)); // 静态文件服务

// 访客统计中间件（在所有路由之前）
app.use(analyticsMiddleware);

app.get('/api/status', (_req, res) => {
  res.json({ ok: true, version: '1.0.0' });
});

app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body ?? {};
  if (!username || !password) {
    return res.status(400).json({ message: '缺少账号或密码' });
  }

  try {
    const admin = await readAdmin();
    if (username === admin.username && password === admin.password) {
      const token = nanoid();
      activeTokens.add(token);
      return res.json({ token });
    }
  } catch (error) {
    return res.status(error.statusCode ?? 500).json({ message: '后台账号尚未配置' });
  }

  return res.status(401).json({ message: '账号或密码错误' });
});

app.post('/api/auth/logout', (req, res) => {
  const header = req.headers.authorization;
  if (header) {
    const [, token] = header.split(' ');
    activeTokens.delete(token);
  }
  res.json({ ok: true });
});

app.get('/api/config', async (_req, res) => {
  const config = await readConfig();
  res.json(config);
});

app.put('/api/config', requireAuth, async (req, res) => {
  const payload = req.body;
  if (!payload || !Array.isArray(payload.backgroundImages)) {
    return res.status(400).json({ message: '配置格式不正确' });
  }
  await writeConfig(payload);
  res.json(payload);
});

app.get('/api/profile', async (_req, res) => {
  const profile = await readProfile();
  res.json(profile);
});

app.put('/api/profile', requireAuth, async (req, res) => {
  const payload = req.body;
  await writeProfile(payload);
  res.json(payload);
});

app.get('/api/posts', async (req, res) => {
  const { search } = req.query;
  let posts = await Promise.all((await readPosts()).map((post) => enrichPostMeta(post, { includeSearchText: true })));
  posts = posts.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  if (search) {
    const term = String(search).toLowerCase();
    posts = posts.filter(
      (post) =>
        post.title.toLowerCase().includes(term) ||
        post.summary.toLowerCase().includes(term) ||
        post.tags.some((tag) => tag.toLowerCase().includes(term)) ||
        post.searchText.toLowerCase().includes(term),
    );
  }
  res.json(posts);
});

app.get('/api/posts/:slug', async (req, res) => {
  const { slug } = req.params;
  const posts = await readPosts();
  const post = posts.find((item) => item.slug === slug);
  if (!post) {
    return res.status(404).json({ message: '未找到文章' });
  }
  const content = await readPostContent(slug);
  const enriched = await enrichPostMeta(post);
  res.json({ ...enriched, content });
});

app.get('/api/timeline', async (_req, res) => {
  const events = await readTimeline();
  res.json(events);
});

app.put('/api/timeline', requireAuth, async (req, res) => {
  const events = req.body;
  if (!Array.isArray(events)) {
    return res.status(400).json({ message: 'Timeline 格式不正确' });
  }
  await writeJSON(TIMELINE_PATH, events, { spaces: 2 });
  res.json(events);
});

app.get('/sitemap.xml', async (_req, res) => {
  const posts = (await readPosts()).filter((post) => post.published);
  const urls = [
    { loc: `${SITE_URL}/`, priority: '1.0' },
    { loc: `${SITE_URL}/blog`, priority: '0.9' },
    { loc: `${SITE_URL}/timeline`, priority: '0.7' },
    { loc: `${SITE_URL}/contact`, priority: '0.6' },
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

app.post('/api/posts', requireAuth, async (req, res) => {
  const payload = req.body;
  if (!payload?.title) {
    return res.status(400).json({ message: '标题不能为空' });
  }
  const posts = await readPosts();
  
  // 优化文件命名：使用时间戳+随机ID，避免暴露标题敏感信息
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19); // YYYY-MM-DDTHH-MM-SS
  const randomId = nanoid(8); // 8位随机ID
  const slug = payload.slug ? slugify(payload.slug) : `${timestamp}_${randomId}`;
  
  if (posts.some((post) => post.slug === slug)) {
    return res.status(409).json({ message: 'slug 已存在，请更换标题或自定义 slug' });
  }
  const now = new Date().toISOString();
  const meta = {
    slug,
    title: payload.title,
    summary: payload.summary ?? '',
    tags: payload.tags ?? [],
    cover: payload.cover ?? '',
    createdAt: now,
    updatedAt: now,
    published: payload.published ?? true,
  };
  posts.push(meta);
  await writePosts(posts);
  await writeFile(join(CONTENT_DIR, `${slug}.md`), payload.content ?? '', 'utf-8');
  res.status(201).json(meta);
});

app.put('/api/posts/:slug', requireAuth, async (req, res) => {
  const { slug } = req.params;
  const payload = req.body;
  const posts = await readPosts();
  const index = posts.findIndex((post) => post.slug === slug);
  if (index === -1) {
    return res.status(404).json({ message: '文章不存在' });
  }
  const current = posts[index];
  const newSlug = payload.slug ? slugify(payload.slug) : slug;
  const updated = {
    ...current,
    ...payload,
    slug: newSlug,
    updatedAt: new Date().toISOString(),
  };

  posts[index] = updated;
  await writePosts(posts);
  const oldPath = join(CONTENT_DIR, `${slug}.md`);
  const newPath = join(CONTENT_DIR, `${newSlug}.md`);
  if (payload.content !== undefined) {
    await writeFile(newPath, payload.content, 'utf-8');
  } else if (newSlug !== slug) {
    const existingContent = await readFile(oldPath, 'utf-8').catch(() => '');
    await writeFile(newPath, existingContent, 'utf-8');
  }
  if (newSlug !== slug && (await pathExists(oldPath))) {
    await remove(oldPath);
  }
  res.json(updated);
});

// ========== 图片上传 API ==========
app.post('/api/upload', requireAuth, upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: '未选择文件' });
  }
  
  // 返回相对路径，前端可以拼接完整URL
  const relativePath = req.file.path
    .replace(/\\/g, '/') // Windows路径转换
    .split('/public/')[1]; // 提取public后的路径
  
  const fileUrl = `/uploads/${relativePath.replace('uploads/', '')}`;
  
  res.json({
    url: fileUrl,
    filename: req.file.filename,
    size: req.file.size,
    mimetype: req.file.mimetype
  });
});

app.delete('/api/posts/:slug', requireAuth, async (req, res) => {
  const { slug } = req.params;
  const posts = await readPosts();
  const filtered = posts.filter((post) => post.slug !== slug);
  if (filtered.length === posts.length) {
    return res.status(404).json({ message: '文章不存在' });
  }
  await writePosts(filtered);
  const filePath = join(CONTENT_DIR, `${slug}.md`);
  if (await pathExists(filePath)) {
    await remove(filePath);
  }
  res.json({ ok: true });
});

// ========== 访客统计 API ==========
app.get('/api/analytics/stats', requireAuth, async (_req, res) => {
  const stats = await getStats();
  res.json(stats || {});
});

app.get('/api/analytics/visitors', requireAuth, async (req, res) => {
  const { page = 1, limit = 50, startDate, endDate } = req.query;
  const result = await getVisitors({
    page: parseInt(page),
    limit: parseInt(limit),
    startDate,
    endDate,
  });
  res.json(result);
});

// 初始化并启动服务器
Promise.all([bootstrapStorage(), initAnalytics()]).then(() => {
  app.listen(PORT, () => {
    console.log(`🚀 API server running at http://localhost:${PORT}`);
  });
});
