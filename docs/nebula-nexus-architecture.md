# Nebula Nexus：从零搭建一个文件式 CMS 个人站

> 本文记录了 Nebula Nexus 个人站点的整体架构设计——一个不用数据库、不用 Headless CMS、纯文件存储的 Vue 3 + Express 全栈项目。

## 为什么选择文件存储？

大多数个人站点会选 WordPress、Ghost 或 Headless CMS（Strapi、Sanity）。但当你的需求只是「写博客 + 管理几个配置 + 展示个人信息」时，部署一个数据库显得过重。

Nebula Nexus 的数据层是这样的：

| 文件 | 用途 | 格式 |
|------|------|------|
| `data/config.json` | 站点配置、Hero 文案、背景图 | JSON |
| `data/profile.json` | 个人资料、联系方式、友链 | JSON |
| `data/posts.json` | 博客文章元数据（标题、标签、时间） | JSON |
| `content/*.md` | 博客正文 | Markdown |
| `data/timeline.json` | 网站编年史 | JSON |
| `data/admin.json` | 管理员凭证（scrypt 哈希） | JSON (gitignored) |
| `data/steam.json` | Steam API 配置 | JSON (gitignored) |

没有数据库迁移、没有 ORM、没有连接池。`git pull` 就是部署，`cat data/posts.json` 就是调试。

## 前端架构

```
src/
├── components/
│   ├── home/          # 首页组件（HeroSection, SteamBento, KaomojiPop...）
│   ├── blog/          # 博客组件（ReadingPod, TagCloud, StatsPanel...）
│   ├── admin/         # 管理后台（RichEditor...）
│   ├── common/        # 通用组件（CustomCursor, AppIcon, ThemeToggle...）
│   ├── layout/        # 布局组件（SiteTopBar, PageLayout）
│   └── ui/            # 自定义 UI 组件库（ModernCard, ModernButton...）
├── composables/       # 组合式函数
│   ├── useVinylScroll.ts     # 滚动驱动唱片旋转
│   ├── useScrollDrivenStyle.ts # 绕过 Vue 响应式的滚动动画
│   ├── useDraft.ts           # 编辑器自动保存
│   ├── useSpotlight.ts       # 鼠标跟随聚光灯
│   ├── useSound.ts           # Howler 音效管理
│   ├── useFocusMode.ts       # 博客聚焦模式
│   ├── useAnimationObserver.ts # IntersectionObserver 动画
│   └── useScrollReveal.ts    # 滚动揭示
├── views/             # 页面级组件（含 blog/ 和 admin/ 子目录）
├── stores/            # Pinia 状态管理（4 个 store）
├── services/          # API 封装（api, time, seo, adminToken, weather）
├── styles/            # 设计令牌 + 全局样式
└── data/              # 前端静态配置
```

技术栈选择：

- **Vue 3 + TypeScript** — Composition API + `<script setup>`
- **PrimeVue 4** — UI 组件库（Aura 主题）
- **Pinia** — 状态管理（4 个 store：app 全局数据、auth 认证、theme 主题、reading 阅读偏好）
- **Vue Router** — 路由管理
- **@vueuse/core** — 工具函数（`useScroll`、`useWindowSize` 等）
- **@vueuse/motion** — 动画（无 GSAP 依赖）
- **Howler 2** — 音效系统
- **highlight.js** — 代码高亮
- **DOMPurify** — XSS 过滤
- **KaTeX** — 数学公式渲染
- **Mermaid 11** — 图表渲染
- **Tiptap 3** — 富文本编辑器（管理后台，Slash 命令 + Callout 节点）
- **Vite (Rolldown)** — 构建工具

## 后端架构

后端是一个单文件 Express 应用（`server/index.js`，约 1140 行），负责：

1. **文件读写** — 所有数据通过 `fs-extra` 读写 JSON/MD 文件
2. **认证** — scrypt 密码哈希 + 内存 Token（8h TTL）+ 登录速率限制
3. **图片上传** — Multer + file-type Magic Number 检测
4. **Steam 代理** — 调用 Steam Web API 获取在线状态、游戏详情、成就
5. **SEO** — 自动生成 `sitemap.xml` 和 `rss.xml`
6. **分析** — 访客统计中间件

### 原子写入

文件写入采用原子模式，避免并发写入导致数据损坏：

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

先写入 `.tmp` 临时文件，再 `move()` 覆盖目标文件。配合 `withFileLock` 的 Promise 链保证同一文件的写入串行化。

## 设计系统

项目使用「日照金山」配色方案——灵感来自莫奈印象派风格：

```css
:root {
  --color-primary: #f59e42;       /* 金山橙 */
  --color-secondary: #ff8a80;     /* 晨曦粉 */
  --color-accent: #ce93d8;        /* 霞光紫 */
  --color-mint: #81d4fa;          /* 晨雾蓝 */
  
  --ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
  --ease-standard: cubic-bezier(0.4, 0, 0.2, 1);
}
```

全站只允许 3 条缓动曲线，所有动画强制使用 CSS 变量。暗色模式通过 `data-theme="dark"` + `.dark-theme` 双选择器实现。

## 主题系统

支持三种模式：浅色、深色、自动。自动模式根据北京时间智能切换：

```typescript
// 18:00 - 次日 6:00 为深色
const hour = new Date().getHours();
const isDark = hour >= 18 || hour < 6;
```

管理后台路由强制浅色（因为 Tiptap 编辑器深色模式有渲染问题），离开时恢复用户偏好。

## 总结

这个架构适合：
- 个人博客 + 简单管理后台
- 不想维护数据库的开发者
- 需要完整源码控制（包括内容数据）
- 部署在低配 VPS 上（内存占用 < 100MB）

不适合：
- 多用户协作编辑
- 高并发写入场景
- 需要复杂查询的数据结构

在后续文章中，我会分别深入介绍首页黑胶唱片交互、Steam 状态终端条、编辑器优化和后端文件式 CMS 的具体实现。
