# 博客编辑器改造 + 安全加固 设计文档

**日期**: 2026-06-26
**版本**: v1.0
**范围**: 第一轮 — 子系统 A（博客编辑器改造）+ 子系统 C（安全加固）
**后续**: 第二轮 — 子系统 B（Admin UI 体验增强）+ 子系统 D（数据层升级）

---

## 1. 背景与问题

### 核心矛盾：数据格式错位

前端 QuillEditor 输出 HTML 字符串，后端 API 却将其写入 `.md` 文件。这是一个架构级的逻辑冲突——HTML 内容以 Markdown 扩展名存储，丧失了 Markdown 的可读性和可移植性。

### 体验痛点

- **无自动保存**：编辑长文时浏览器崩溃或误触刷新，内容全部丢失
- **孤儿图片**：删除文章后服务器上的图片文件残留，随时间推移占用磁盘
- **上传体验粗糙**：`insertText('上传中...')` 占位文本体验差

### 安全漏洞

- **文件上传**：仅检查 MIME Type 和扩展名，可伪造请求头绕过
- **XSS 风险**：后端 `stripMarkup` 过于简单，content 原样存储

---

## 2. 设计决策

| 决策项 | 选择 | 理由 |
|---|---|---|
| 存储格式 | 前端换 Markdown 编辑器 | 完美契合 .md 存储，Markdown 可读可移植 |
| 编辑器选型 | Vditor | 功能最全：WYSIWYG + 即时渲染 + 分屏预览，内置 Mermaid/KaTeX，开箱即用 |
| 实施范围 | 编辑器改造 + 安全加固 | 核心矛盾 + 高危漏洞优先修复 |
| 自动保存 | localStorage 草稿 | 纯前端方案，零后端改动，15 秒 debounce |
| 媒体管理 | 级联清理 | 删除文章时正则提取图片 URL 并删除，新增孤儿检测接口 |
| 安全加固 | Magic Number 检测 | file-type 库检测文件头，不信任客户端 MIME |

---

## 3. 架构设计

### 3.1 编辑器组件改造

**改动文件**：

| 文件 | 改动类型 | 说明 |
|---|---|---|
| `src/components/admin/RichEditor.vue` | 重写 | QuillEditor → Vditor 封装 |
| `server/index.js` POST `/api/posts` | 修改 | 接收 Markdown 而非 HTML |
| `server/index.js` PUT `/api/posts/:slug` | 修改 | 同上 |
| `src/views/admin/AdminBlogView.vue` | 微调 | 适配新 emit 接口 |
| `package.json` | 新增依赖 | `vditor` |
| `package.json` | 移除依赖 | `@vueup/vue-quill`, `quill` |

**新 RichEditor.vue 设计**：

```
Props:
  - modelValue: string (HTML 字符串，向后兼容)
  - placeholder?: string

Emits:
  - update:modelValue (HTML 字符串)
  - update:markdown (Markdown 源码，用于存储)

内部:
  - Vditor 实例（动态 import，~500KB）
  - 模式切换：sv（分屏预览）/ ir（即时渲染）/ wysiwyg
  - 工具栏：标题、粗体、斜体、链接、图片、代码块、列表、Mermaid、KaTeX
  - 图片上传：复用 /api/upload，Vditor 原生上传 UI
```

**Vditor 配置**：

```ts
{
  mode: 'sv',           // 默认分屏预览
  toolbar: [...],       // 标准工具栏 + Mermaid + KaTeX
  upload: {
    url: '/api/upload',
    fieldName: 'image',
    max: 10 * 1024 * 1024,
    headers: { Authorization: `Bearer ${token}` },
    format: (files, responseText) => {
      // 适配现有 API 返回格式
    }
  },
  markdown: {
    mermaid: true,      // 启用 Mermaid 预览
    math: true          // 启用 KaTeX 预览
  },
  cache: { enable: false }  // 禁用 Vditor 内置缓存，使用自定义 auto-save
}
```

**AdminBlogView 适配**：

```ts
// 当前
const draft = ref({ content: '' })

// 改造后
const draft = ref({ content: '', markdown: '' })

// RichEditor emit 时同时更新两者
// POST/PUT 时发送 markdown 字段
// content 字段保留用于向后兼容
```

### 3.2 自动保存系统

**存储结构**：

```ts
// localStorage key
`draft:${slug}` → {
  content: string,    // HTML (编辑器恢复用)
  markdown: string,   // Markdown (存储用)
  savedAt: number,    // 时间戳
  title: string,
  summary: string
}
```

**触发机制**：

```
编辑器内容变化
  ↓ debounce 15 秒
localStorage.setItem(`draft:${slug}`, JSON.stringify(draft))
  ↓
状态栏显示 "已自动保存 HH:MM:SS"
```

**恢复机制**：

```
打开编辑器（新建或编辑已有文章）
  ↓
检查 localStorage 是否有 draft:${slug}
  ↓
有且 savedAt > 文章 updatedAt → 弹出 ConfirmDialog
  "发现未保存的草稿（保存于 14:30:25），是否恢复？"
  ↓
恢复 / 丢弃
```

**清理时机**：

- 手动保存成功 → 清除对应 slug 的草稿
- 取消编辑 → 清除草稿
- 切换到其他文章 → 保留旧草稿（防误操作）

**实现位置**：新建 `src/composables/useDraft.ts`

```ts
export function useDraft(slug: Ref<string>) {
  const draft = ref<DraftData | null>(null)
  const lastSaved = ref<Date | null>(null)

  function saveDraft(data: DraftData) { ... }
  function loadDraft(): DraftData | null { ... }
  function clearDraft() { ... }
  function hasDraft(): boolean { ... }

  // 自动保存（debounce 15s）
  watch(draft, debounce(saveDraft, 15000), { deep: true })

  return { draft, lastSaved, saveDraft, loadDraft, clearDraft, hasDraft }
}
```

### 3.3 媒体管理与级联清理

**级联删除**（修改 `DELETE /api/posts/:slug`）：

```ts
// 1. 读取文章 content
const content = await readPostContent(slug)

// 2. 正则提取所有 /uploads/ 图片 URL
const imageUrls = content.match(/\/uploads\/[\w/.-]+\.\w+/g) || []

// 3. 删除文章文件 + posts.json 记录
await deletePost(slug)

// 4. 异步删除关联图片（不阻塞响应）
for (const url of imageUrls) {
  const filePath = join(PUBLIC_DIR, url)
  await fs.remove(filePath).catch(() => {})
}
```

**孤儿检测接口**（新增 `GET /api/media/orphans`）：

```ts
// 需要认证
app.get('/api/media/orphans', requireAuth, async (req, res) => {
  // 1. 扫描 public/uploads/ 下所有图片文件
  const allFiles = await glob('public/uploads/**/*.{jpg,jpeg,png,gif,webp}')

  // 2. 遍历所有文章 content，收集引用的图片路径
  const posts = await readPosts()
  const referenced = new Set()
  for (const post of posts) {
    const content = await readPostContent(post.slug)
    const urls = content.match(/\/uploads\/[\w/.-]+\.\w+/g) || []
    urls.forEach(url => referenced.add(url))
  }

  // 3. 返回差集
  const orphans = allFiles.filter(f => !referenced.has(f.replace('public', '')))
  res.json({ orphans, totalSize: orphans.reduce((s, f) => s + f.size, 0) })
})
```

### 3.4 安全加固

**Magic Number 检测**（修改 `server/index.js`）：

```ts
import { fileTypeFromBuffer } from 'file-type'

// 修改 multer fileFilter
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: async (_req, file, cb) => {
    // 1. 扩展名检查（保留）
    const allowedExt = /jpeg|jpg|png|gif|webp/
    if (!allowedExt.test(extname(file.originalname).toLowerCase())) {
      return cb(new Error('文件扩展名不允许'))
    }

    // 2. Magic Number 检测（新增）
    // 注意：需要在 multer storage 的 _handleFile 中读取 buffer
    // 或使用 memoryStorage 代替 diskStorage
  }
})

// 方案：改用 memoryStorage，上传后先检测再写入磁盘
const storage = multer.memoryStorage()
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
})

app.post('/api/upload', requireAuth, upload.single('image'), async (req, res) => {
  const buffer = req.file.buffer
  const type = await fileTypeFromBuffer(buffer)

  const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
  if (!type || !allowed.includes(type.mime)) {
    return res.status(400).json({ message: '文件类型不允许' })
  }

  // 检测通过，写入磁盘
  const filename = `${Date.now()}-${Math.random().toString(36).slice(2)}.${type.ext}`
  const dir = join(PUBLIC_DIR, 'uploads', ...getDatePath())
  await fs.ensureDir(dir)
  await writeFile(join(dir, filename), buffer)

  res.json({ url: `/uploads/${getDatePath().join('/')}/${filename}` })
})
```

**XSS 防护**：

- Vditor 输出 Markdown 源码，不含 HTML（除非用户手动写 HTML）
- BlogDetailView 的 `markdown-it` 渲染后已有 `DOMPurify.sanitize()` ✅
- 后端存储 Markdown 源码，不需要额外消毒
- 结论：已有防护足够，无需额外改动

---

## 4. 依赖变更

### 新增

| 包 | 用途 | 大小 |
|---|---|---|
| `vditor` | Markdown 编辑器 | ~500KB gzipped |
| `file-type` | Magic Number 文件类型检测 | ~50KB |

### 移除

| 包 | 原因 |
|---|---|
| `@vueup/vue-quill` | 被 Vditor 替代 |
| `quill` | 被 Vditor 替代 |

---

## 5. 不在本轮范围内

| 项目 | 原因 | 计划 |
|---|---|---|
| Admin UI 体验增强（路由守卫、表单校验、状态重置） | 独立子系统，与编辑器改造无依赖 | 第二轮 |
| 数据层升级（SQLite、分页、JWT） | 架构级重构，影响面最大 | 第二轮 |
| 完整媒体库 UI | 级联清理已解决核心问题 | 按需迭代 |

---

## 6. 验收标准

- [ ] Vditor 编辑器可正常加载，支持 WYSIWYG / 即时渲染 / 分屏预览三种模式
- [ ] 编辑器工具栏包含 Mermaid 和 KaTeX 按钮，编辑时可实时预览
- [ ] 图片拖拽/粘贴上传正常工作，复用现有 /api/upload 接口
- [ ] 自动保存：编辑 15 秒后 localStorage 自动保存，页面状态栏显示保存时间
- [ ] 草稿恢复：重新打开编辑器时检测到未保存草稿并提示恢复
- [ ] 保存成功后自动清除对应草稿
- [ ] 删除文章时关联图片被级联删除
- [ ] GET /api/media/orphans 返回未被引用的图片列表
- [ ] 文件上传 Magic Number 检测生效，伪造 MIME 的恶意文件被拒绝
- [ ] vue-tsc -b 类型检查通过
- [ ] npm run build 构建成功
