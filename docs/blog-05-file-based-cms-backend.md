# 文件式 CMS 后端设计：Express + JSON + Markdown，不需要数据库

> 如何用一个 1100 行的 Express 单文件实现完整的 CMS 后端——认证、CRUD、文件原子写入、图片上传、Steam API 代理。

## 为什么不用数据库？

个人博客的数据量很小：几十篇文章、几条友链、一份配置。引入数据库意味着：

- 需要安装和运维数据库进程
- 需要写迁移脚本
- 备份和迁移更复杂
- `git diff` 看不到数据变更

用文件存储：
- `data/posts.json` — 文章元数据数组
- `content/*.md` — 文章 Markdown 正文
- `data/config.json` — 站点配置
- `data/profile.json` — 个人信息
- `data/timeline.json` — 编年史事件
- `data/admin.json` — 管理员凭据（gitignored）

**备份就是 `git push`，迁移就是复制目录。**

## 原子写入

文件写入最大的风险是写到一半进程崩溃，导致文件损坏。解决方案是先写临时文件再 move：

```javascript
async function writeJSONAtomic(filePath, data) {
  return withFileLock(filePath, async () => {
    await ensureDir(dirname(filePath));
    const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    await writeJSON(tempPath, data, { spaces: 2 });
    await move(tempPath, filePath, { overwrite: true });
  });
}
```

**流程**：写 `.tmp` → `move()` 覆盖原文件。`move()` 是原子操作（在同一文件系统内），要么成功要么不变，不会出现写了一半的状态。

## 文件写锁

多个请求同时写同一个文件会导致数据丢失。用 Promise 链实现串行锁：

```javascript
const writeLocks = new Map();

async function withFileLock(filePath, action) {
  const previous = writeLocks.get(filePath) ?? Promise.resolve();
  let release;
  const current = new Promise((resolve) => { release = resolve; });
  writeLocks.set(filePath, current);
  await previous;        // 等前一个写完
  try {
    return await action();
  } finally {
    release();           // 释放锁
    if (writeLocks.get(filePath) === current) {
      writeLocks.delete(filePath);
    }
  }
}
```

**原理**：每个文件路径维护一个 Promise 链，后续请求 `await previous` 排队等待前一个完成。

## 认证：scrypt + Token

不用 bcrypt（额外依赖），用 Node.js 内置的 `scryptSync`：

```javascript
function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const computed = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return timingSafeEqual(computed, expected);
}
```

`timingSafeEqual` 防止时序攻击——攻击者无法通过比较耗时推断密码。

### Token 机制

登录后发 Token，存在内存 Map 中：

```javascript
const activeTokens = new Map(); // token → { expires }
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 小时

function createToken() {
  const token = randomBytes(32).toString('hex');
  activeTokens.set(token, { expires: Date.now() + TOKEN_TTL_MS });
  return token;
}
```

**代价**：进程重启后所有 Token 失效，用户需要重新登录。对个人站点来说完全可接受。

### 登录限流

```javascript
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 8;
const loginAttempts = new Map(); // IP → { count, firstAttempt }
```

每个 IP 15 分钟内最多 8 次尝试。超过后直接拒绝，不消耗 scrypt 计算资源。

## 博客 CRUD

### 创建文章

```javascript
app.post('/api/posts', isAuthenticated, async (req, res) => {
  const posts = await readPosts();
  const slug = `${slugify(req.body.title)}-${nanoid(6)}`;

  // 预计算字数和阅读时间
  const wordCount = countWords(req.body.content);
  const readingMinutes = Math.max(1, Math.round(wordCount / 300));

  const newPost = { ...req.body, slug, wordCount, readingMinutes,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };

  posts.unshift(newPost);
  await writePosts(posts);                    // 写元数据
  await writeFileAtomic(join(CONTENT_DIR, `${slug}.md`), req.body.content); // 写正文
  res.json(newPost);
});
```

**关键设计**：元数据和正文分开存储。列表接口只读 `posts.json`，不读 `.md` 文件。只有详情接口才读 `.md`。

### Slug 生成

```javascript
function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}
```

中文标题会保留中文字符，只清理标点和空格。

### 更新文章

更新时如果标题变了，slug 也会变，需要把旧的 `.md` 文件重命名：

```javascript
if (newSlug !== oldSlug) {
  await move(
    join(CONTENT_DIR, `${oldSlug}.md`),
    join(CONTENT_DIR, `${newSlug}.md`)
  );
}
```

### 删除文章

删除文章时级联清理关联的图片：

```javascript
app.delete('/api/posts/:slug', isAuthenticated, async (req, res) => {
  // 找到正文中所有图片引用
  const content = await readFile(join(CONTENT_DIR, `${slug}.md`), 'utf-8');
  const imageUrls = content.match(/\/uploads\/[^)]+/g) || [];

  // 删除正文文件
  await remove(join(CONTENT_DIR, `${slug}.md`));

  // 删除关联图片
  for (const url of imageUrls) {
    const imgPath = join(ROOT_DIR, 'public', url);
    if (await pathExists(imgPath)) await remove(imgPath);
  }

  // 更新元数据
  posts = posts.filter(p => p.slug !== slug);
  await writePosts(posts);
});
```

## 图片上传

使用 Multer + file-type Magic Number 检测（防伪造 MIME）：

```javascript
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

app.post('/api/upload', isAuthenticated, upload.single('image'), async (req, res) => {
  const buffer = req.file.buffer;

  // Magic Number 检测真实文件类型
  const type = await fileTypeFromBuffer(buffer);
  const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  if (!type || !allowedTypes.includes(type.mime)) {
    return res.status(400).json({ message: '仅支持 JPEG/PNG/GIF/WebP' });
  }

  // 按年月分目录存储
  const now = new Date();
  const dir = join(UPLOAD_DIR, `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`);
  await ensureDir(dir);

  const filename = `${nanoid(12)}.${type.ext}`;
  await writeFile(join(dir, filename), buffer);
  res.json({ url: `/uploads/${now.getFullYear()}/${...}/${filename}` });
});
```

**安全要点**：
- 内存存储而非磁盘临时文件——上传完成后自己控制写入路径
- Magic Number 检测——不信任 `Content-Type` 头，用文件内容前几个字节判断真实类型
- nanoid 文件名——不使用用户提供的文件名，防止路径穿越

## RSS 和 Sitemap

两个端点都复用 `readPosts` 和 `readPostContent`：

```javascript
app.get('/rss.xml', async (req, res) => {
  const posts = await readPosts();
  const config = await readConfig();
  const items = posts.filter(p => p.published).slice(0, 20)
    .map(post => {
      const content = readPostContent(post.slug);
      return `<item>
        <title>${escapeXml(post.title)}</title>
        <link>${SITE_URL}/blog/${post.slug}</link>
        <description>${escapeXml(post.summary)}</description>
        <pubDate>${new Date(post.createdAt).toUTCString()}</pubDate>
      </item>`;
    }).join('');
  // ...
});
```

## 总结

文件式 CMS 的适用场景：

- **文章 < 1000 篇**——内存过滤完全够用
- **并发 < 100**——单进程 + 文件锁足够
- **数据可丢失**——个人博客不是银行，偶尔丢一篇草稿不致命

不适用场景：
- 需要事务（文章 + 标签 + 评论的关联操作）
- 需要全文搜索（文件系统没有索引）
- 高并发写入

**关键经验**：
1. **原子写入**：`.tmp` + `move()` 永远比直接写安全
2. **文件锁**：Promise 链是最简单的串行锁实现
3. **Magic Number**：不信任客户端的 Content-Type
4. **预计算**：wordCount/readingMinutes 在写入时算好，列表查询不需要读 `.md` 文件
5. **单文件**：1100 行的 Express 包含所有逻辑，比多文件路由更易维护
