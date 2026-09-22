# 弦迹 / StringTrace：从零搭建一个「不像模板」的个人主页

> 这不是一篇教程，而是一次完整的架构复盘——如何用 Vue 3 + Express 做一个有设计感、有交互感、且不需要数据库的个人网站。

## 为什么要再写一个个人主页？

市面上的个人主页方案大致两类：一是 Hugo/Hexo 静态生成器，功能完善但千篇一律；二是 Next.js/Nuxt 全栈框架，强大但对个人站点来说过重。我想要的是：

- **视觉有辨识度**——别人看到截图就知道这是我的站
- **交互有惊喜**——不是滚动 + 卡片的瀑布流，而是有「叙事感」的浏览体验
- **部署够简单**——不需要数据库，JSON + Markdown 文件就是全部数据
- **管理后台够用**——能在线编辑文章、管理配置，不需要每次改文件再 push

于是有了弦迹 / StringTrace。

## 技术选型

| 层 | 选型 | 理由 |
|---|---|---|
| 前端框架 | Vue 3 + TypeScript | Composition API + 类型安全 |
| UI 库 | PrimeVue 4 (Aura) | 组件丰富，主题可定制 |
| 构建工具 | Vite (Rolldown) | 极速 HMR，原生 ESM |
| 状态管理 | Pinia | 轻量，DevTools 友好 |
| 动画 | CSS Animations + @vueuse/motion | 不引入 GSAP，减少包体积 |
| 后端 | Express + fs-extra | 单文件 API，文件即数据库 |
| 编辑器 | Vditor (动态 import) | Markdown 所见即所得，按需加载 |
| 图标 | Lucide (lucide-vue-next) | 160+ 现代 SVG 图标 |

**没有用的东西**：数据库、ORM、GraphQL、Docker、CI/CD。个人站点不需要这些。

## 整体架构

```
┌─────────────────────────────────────────┐
│              浏览器 (SPA)                │
│  Vue 3 + Pinia + Vue Router             │
│  ┌─────────┐  ┌──────────┐  ┌────────┐ │
│  │  首页    │  │  博客     │  │ 后台   │ │
│  │ 5 轨道   │  │ 详情+列表 │  │ 编辑器 │ │
│  └─────────┘  └──────────┘  └────────┘ │
│         Vite Dev Proxy /api → :4000      │
└─────────────┬───────────────────────────┘
              │ HTTP (JSON)
┌─────────────┴───────────────────────────┐
│           Express API (:4000)            │
│  ┌────────┐ ┌────────┐ ┌─────────────┐ │
│  │ Auth    │ │ CRUD   │ │ Steam Proxy │ │
│  │ scrypt  │ │ JSON+MD│ │ API Cache   │ │
│  └────────┘ └────────┘ └─────────────┘ │
│         fs-extra 读写本地文件            │
└─────────────┬───────────────────────────┘
              │ 文件系统
┌─────────────┴───────────────────────────┐
│  data/*.json  content/*.md  public/     │
│  config.json  posts.json  profile.json  │
│  timeline.json  steam.json (gitignored) │
└─────────────────────────────────────────┘
```

### 前端分层

```
src/
├── components/
│   ├── home/        # 首页专用组件（黑胶唱片、Steam 终端、轨道指示器）
│   ├── blog/        # 博客详情页组件
│   ├── admin/       # 管理后台组件（RichEditor）
│   ├── common/      # 通用组件（AppIcon、CustomCursor）
│   └── ui/          # 自定义 Modern UI 组件库
├── composables/     # 组合式函数
│   ├── useVinylScroll.ts   # 滚动驱动唱片旋转
│   ├── useDraft.ts         # 编辑器自动保存
│   ├── useSpotlight.ts     # 鼠标跟随聚光灯
│   └── useSound.ts         # 音效系统
├── views/           # 页面级组件
├── stores/          # Pinia 状态
├── services/        # API 封装 + 时间工具
├── styles/          # 设计令牌 + 全局样式
├── data/            # 静态配置数据（tracks.ts）
└── types/           # TypeScript 类型定义
```

### 后端单文件

`server/index.js` 是一个约 1100 行的单文件，包含所有路由、中间件、认证逻辑和文件 I/O。对于个人站点来说，单文件比多文件路由更易维护——所有逻辑一目了然，不需要在文件之间跳转。

## 设计令牌系统

全站色彩、间距、圆角、阴影、缓动曲线全部通过 CSS 自定义属性统一管理：

```css
:root {
  /* 日照金山配色 */
  --color-primary: #f59e42;
  --color-secondary: #ff8a80;
  --color-accent: #ce93d8;

  /* 间距 */
  --spacing-xs: 0.25rem;   /* 4px */
  --spacing-md: 1rem;      /* 16px */
  --spacing-xl: 2rem;      /* 32px */

  /* 缓动曲线 — 全站只允许这 4 条 */
  --ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
  --ease-standard: cubic-bezier(0.4, 0, 0.2, 1);
}
```

**规则**：新代码强制使用设计令牌，不允许出现硬编码颜色值。这保证了全站视觉一致性。

## 智能主题系统

三模式主题切换（浅色/深色/自动）：

- `data-theme="dark"` 在 `<html>` 上 — 自定义 CSS 使用
- `.dark-theme` class 在 `<html>` 上 — PrimeVue 的 `darkModeSelector` 使用
- 自动模式根据北京时间 18:00–06:00 切换为深色

两个选择器必须同时工作，不能只用一个。

## 不用数据库的代价和收益

**代价**：
- 没有事务，需要自己实现文件写锁（`withFileLock` + `.tmp` + `move()` 原子写入）
- 没有索引，列表查询靠内存过滤（文章量 < 100 完全够用）
- 没有关系查询，文章和内容是分开存储的（`posts.json` 存元数据，`content/*.md` 存正文）

**收益**：
- 零运维成本，一个 Node 进程就跑起来了
- 数据即文件，`git diff` 就能看到所有变更
- 备份就是 `git push`，迁移就是复制目录
- 不需要 Docker、不需要数据库迁移脚本

## 性能策略

| 策略 | 实现 |
|---|---|
| 代码分割 | Vditor ~500KB 动态 import，Mermaid 按需加载 |
| 预计算 | 文章 wordCount/readingMinutes 在创建/更新时计算存入 JSON |
| 缓存 | Steam API 60 秒缓存，游戏详情 10 分钟缓存 |
| 视口动画暂停 | `useAnimationObserver` 视口外暂停极光/频谱/跑马灯 |
| 图片懒加载 | 博客正文图片 `loading="lazy"` |
| 移动端降级 | 隐藏极光、减小间距、关闭毛玻璃 |

## 总结

弦迹 / StringTrace 证明了一件事：个人网站不需要重武器。一个 Vue 3 + Express + 文件存储的方案，足够做出有设计感、有交互感、有辨识度的网站。关键不在于技术栈有多新，而在于：

1. **设计系统先行** — 令牌、缓动曲线、配色方案在写代码前就定好
2. **克制使用依赖** — 不引入 GSAP，CSS 动画 + @vueuse/motion 足够
3. **文件即数据** — 对个人站点来说，JSON + Markdown 比数据库更合适
4. **单文件后端** — 1100 行的 Express 包含所有逻辑，不需要微服务

在后续文章中，我会逐一拆解各个核心模块的实现细节。
