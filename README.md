# 弦迹 / StringTrace · 交互式个人站点

基于 **Vue 3 + PrimeVue 4 + Vite** 的互动式个人主页与博客系统，配套文件存储的管理后台。首页采用**整屏轨道切换**交互（弦上中枢 + 极光色场），配合颜文字与玻璃拟态视觉，适合需要快速搭建设计感个人站的场景。

## ✨ 功能亮点

- **整屏轨道首页**：5 个整屏轨道切换（欢迎 → 档案 → 博客 → 友链 → 编年史），滚轮/滑动手势驱动，左侧弦线与轨道中枢随轨切换，右下角快捷舱可直达任一轨。
- **Steam 状态舱**：SteamBento 组件展示 Steam 在线状态、当前游戏、成就详情。
- **音乐系统**：顶栏每日推荐胶囊（网易云音乐，按北京时间每日 06:00 定时快照）+ 常驻迷你黑胶甲板播放器，网易主声源 + B 站回退声源，队列抽屉管理播放列表。
- **开屏动画**：SplashScreen 打字特效 + 粒子动画，1 小时冷却避免重复播放。
- **智能主题系统**：
  - 支持深色/浅色/自动三种模式，全局主题状态管理
  - 自动模式根据**北京时间**智能切换（18:00-次日6:00为深色，其他时间为浅色）
  - 深色模式下所有卡片、组件自动适配深色样式
- **沉浸式阅读**：博客详情页提供阅读模式、字体大小与行间距调节，滚动进度条指示。
- **聚焦模式**：博客阅读时鼠标停留 3 秒触发聚焦，隐藏干扰元素。
- **卡片光泽扫过**：悬停卡片时光泽从左扫到右。
- **聚光灯效果**：卡片跟随鼠标的光晕效果，与光泽扫过叠加增强层次感。
- **自定义光标**：增强桌面端光标体验，与站点主题风格统一。
- **流体字号**：使用 `clamp()` 实现 375px-1920px 范围内字号平滑缩放。
- **图表与公式**：博客渲染支持 Mermaid 流程图与 KaTeX 数学公式，均按需动态加载（检测到标记才拉取，不阻塞首屏）。
- **滚动揭示**：IntersectionObserver 驱动的元素入场动画，滚动到视口时触发。
- **博客系统**：详情页渲染 Markdown 正文，代码块增强（mac 圆点语言标签、复制按钮、highlight.js 高亮）。
- **富文本编辑**：管理后台集成 Tiptap 3 所见即所得编辑器，支持 Slash 命令菜单 + Callout 自定义节点。
- **草稿自动保存**：编辑器 15 秒防抖自动保存到 localStorage，不怕丢失。
- **Git-Branch 编年史**：版本卡分组的时间线（一卡 = 一个 release，schema v2：releases + entries 双层），类型徽章色板、幽灵版本号、弹簧指示器与滚动级联显现，配合 GitHub 贡献热力图。
- **管理后台**：提供主页配置、个人资料、友链、博客、页面文案与编年史的文件式 CRUD 操作，附带访问分析看板。
- **远程图片缓存**：后台校验并缓存首页背景、头像、博客封面与 GitHub 热力图，失败保留原图，按内容哈希提供长期浏览器缓存。
- **页面切换编排**：SceneTransitionCoordinator 按场景（首页/公共页/后台）驱动非对称节奏的方向感知转场，博客封面走 View Transitions 形变。

## 🧱 技术栈

- **前端框架**：Vue 3.5、TypeScript、PrimeVue 4.4 (Aura)、Pinia 3、Vue Router 5。
- **动画与交互**：CSS Animations + `motion` (WAAPI) + Lenis（首页物理滚动）（无 GSAP 依赖）。
- **富文本编辑**：Tiptap 3，管理后台所见即所得编辑器 + Slash 命令 + Callout 节点。
- **图表与公式**：Mermaid 11 流程图 + KaTeX 数学公式（按需动态加载）+ highlight.js 代码高亮。
- **Markdown 渲染**：markdown-it + DOMPurify（XSS 过滤）+ @traptitech/markdown-it-katex。
- **后台**：Node.js (Express 4)、fs-extra、nanoid、multer 2 —— 所有数据持久化到 `data/*.json` 与 `content/*.md`。
- **工具**：Vite 8 (Rolldown)、dayjs、Fuse.js (本地搜索)、axios。

## 🚀 快速开始

```bash
npm install          # 安装依赖
npm run dev:full     # 同时启动前端与文件式 API 服务

# 或者独立运行
npm run server       # 仅启动 Express 接口（默认 http://localhost:4000）
npm run dev:client   # 仅启动 Vite 开发服务器

npm run build        # TypeScript + 生产构建
npm run preview      # 查看生产构建预览
npm run image-cache:refresh           # 仅刷新已过期图片
npm run image-cache:refresh -- --force # 强制检查全部远程图片
```

管理后台账号不会提交到仓库。首次本地运行前，请创建 `data/admin.json`，或设置 `ADMIN_USERNAME` 与 `ADMIN_PASSWORD` 环境变量后启动服务。

### 在 Linux / WSL 上运行

项目可以在 Linux 上直接跑，不需要额外配置。有两点值得先知道：

**1. 放在 WSL 挂载的 Windows 盘（`/mnt/c`、`/mnt/e` …）上时会自动切轮询监听。** 这类 DrvFs 挂载点不把 inotify 事件跨层传上来，Vite 与 nodemon 的文件监听会**静默失效**——改完代码浏览器仍拿旧模块、后端也不重启，看起来像"改了没生效"。两个开发进程都已内置检测并改为轮询（启动时会打印 `[dev-server] 检测到 WSL 挂载盘（DrvFs）…`）。原生 Linux 与 Windows 上保持事件监听，不付轮询的 CPU；需要强制时可设 `DEV_FORCE_POLLING=1` 或 `=0`。

> 代价提示：Express 首启在 DrvFs 上约需 40–60 秒（Windows 盘的文件 I/O 慢），端口一时没起来属正常，不是启动失败。

**2. 服务器时区随意。** 每日推荐快照的"北京时间 06:00"是拿 `Date.UTC` 构造的，不依赖本地 `getHours`，所以机器时区设成 UTC 也不会错点。

常用后台环境变量：

- `SITE_URL`：站点公开访问地址，用于 SEO、RSS 与 Sitemap。
- `CORS_ORIGIN`：允许访问 API 的前端来源，多个来源用英文逗号分隔。
- `ADMIN_TOKEN_TTL_MS`：后台登录 Token 有效期，默认 8 小时。
- `TRUST_PROXY=true`：部署在反向代理后方时开启。
- `ENABLE_GEO_LOOKUP=true`：开启外部 IP 地理位置查询；默认关闭。
- `IMAGE_CACHE_ENABLED=false`：关闭服务进程内的图片缓存定时扫描；默认开启。
- `IMAGE_CACHE_SCAN_INTERVAL_MS`：缓存清单扫描间隔，默认 6 小时；不同图片仍按各自 TTL 判断是否回源。
- `IMAGE_CACHE_REQUEST_TIMEOUT_MS`：单张远程图片请求超时，默认 20 秒。
- `IMAGE_CACHE_MAX_BYTES`：单张缓存图片大小上限，默认 8MB。

## 📂 目录概览

- `src/`
  - `components/home/` — 首页轨道组件
    - `HeroSection.vue`：Hero 打字标题 + 轮播背景
    - `SteamBento.vue`：Steam 在线状态与成就展示
    - `ProfileBanner.vue`：个人简介横幅
    - `BlogPreviewPanel.vue`：博客预览卡片
    - `FriendCapsule.vue`：友链胶囊
    - `HomeChroniclePreview.vue`：编年史预览卡
    - `GithubHeatmap.vue`：GitHub 贡献热力图（12 小时缓存同步）
    - `KaomojiPop.vue`：颜文字弹出动画
    - `TrackIndicator.vue`：轨道指示器
    - `SplashScreen.vue`：开屏动画（打字 + 粒子）
    - `FloatingNavPod.vue`：悬浮导航胶囊
    - `KineticString.vue`：动态字符串特效
    - `MiniChangelog.vue`：迷你更新日志
    - `HomeHighlights.vue`：首页高亮区域
    - `ProfileSidebar.vue`：个人资料侧栏
  - `components/blog/` — 博客相关组件
    - `ReadingPod.vue`：阅读浮窗（进度环 + 移动端目录面板）
    - `BlogTocSidebar.vue`：桌面端目录侧栏
    - `BlogPostNav.vue`：上一篇/下一篇导航
    - `BlogRelatedPosts.vue`：相关文章卡片
  - `components/chronicle/` — 编年史组件
    - `ClassicTimelineBoard.vue`：版本卡时间板
    - `ReleaseDetail.vue`：版本详情（git log 视图）
    - `TimelineEventCard.vue`、`TimelineEventDetail.vue`：事件卡片与详情
    - `ScoreTimeline.vue`、`ArchiveCover.vue`：首页预览谱面与封面
  - `components/admin/` — 管理后台组件
    - `RichEditor.vue`：Tiptap 封装的富文本编辑器
    - `EditorToolbar.vue`、`EditorBubbleMenu.vue`、`SlashCommand.vue`、`LinkEditorPopover.vue`
  - `components/common/` — 通用组件
    - `AppIcon.vue`、`CustomCursor.vue`、`FeatherLogo.vue`
    - `CardCarousel.vue`、`PageDecorations.vue`、`ThemeToggle.vue`、`FocusModeToggle.vue`
    - `ScrollProgress.vue`、`MobileWarningDialog.vue`
  - `components/layout/` — 布局组件
    - `SceneShell.vue`、`SceneBackground.vue`：持久场景壳与背景（页面切换的载体）
    - `SiteTopBar.vue`、`AdminTopBar.vue`：顶栏
    - `MusicDailyPill.vue`：每日推荐音乐胶囊
    - `PageLayout.vue`
  - `components/ui/` — PrimeVue 扩展组件
    - `ModernButton.vue`、`ModernCard.vue`、`ModernInput.vue`
    - `ModernAvatar.vue`、`ModernBadge.vue`、`ModernTooltip.vue`、`ModernLoader.vue`
  - `composables/` — Vue 组合式函数
    - `useLenis.ts`：首页 Lenis 物理滚动引擎封装
    - `useKineticScroll.ts`：离散轨道吸附 + 唱片旋转驱动
    - `useSceneTransition.ts`：场景切换编排（对接 SceneTransitionCoordinator）
    - `useViewTransition.ts`：View Transitions 封装（含博客封面形变）
    - `useMermaidRenderer.ts`：Mermaid 懒加载/主题重绘
    - `useArticleToc.ts`：文章目录与活跃章节追踪
    - `useFocusMode.ts`：博客聚焦模式（3 秒停留触发）
    - `useDraft.ts`：草稿自动保存（15 秒防抖 -> localStorage）
    - `useSpotlight.ts`：鼠标聚光灯效果
    - `useRoughNotation.ts`：手绘标注
    - `useAnimationObserver.ts`：IntersectionObserver 动画
   - `data/` — 静态配置数据
    - `tracks.ts`：5 轨道配置（标题、颜文字、颜色）
    - `pageCopy.ts`：页面文案默认值与类型
    - `homeMedia.ts`：首页媒体地址常量
  - `stores/` — Pinia 状态管理（app、auth、theme、reading、scene、focusMode）
  - `services/` — 服务封装
    - `api.ts`：REST API 调用封装
    - `markdownRenderer.ts`：博客 Markdown 渲染管线（markdown-it + KaTeX/hljs 懒加载 + DOMPurify）
    - `time.ts`：时间工具
    - `adminToken.ts`：管理后台 Token 管理
    - `seo.ts`：SEO 工具
  - `router/index.ts`：Vue Router 路由配置
  - `styles/`：全局主题与动效样式（design-tokens.css、main.css）
  - `views/` — 页面视图
    - `HomeView.vue`：首页（编排 5 个整屏轨道 + 滚轮/触摸手势）
    - `blog/BlogListView.vue`：博客列表
    - `blog/BlogDetailView.vue`：博客详情
    - `TimelineView.vue`：Git-Branch 编年史
    - `NotFoundView.vue`：404 页面
    - `admin/AdminLoginView.vue`：后台登录
    - `admin/AdminDashboardView.vue`：后台控制台
    - `admin/AdminBlogEditorView.vue`：博客编辑
    - `admin/AdminPageCopyEditor.vue`：页面文案编辑
    - `admin/AdminTimelineEditor.vue`：编年史编辑
    - `admin/AdminAnalyticsView.vue`：访问分析
- `server/`
  - `index.js`：Express 文件存储 API 与静态资源入口
  - `analytics.js`：访客统计服务
  - `image-cache.js`：远程图片校验、条件请求、原子落盘与缓存地址改写
  - `refresh-image-cache.js`：手动刷新缓存的命令入口
  - `music/`：音乐元数据、能力门禁与每日推荐管线
  - `validation/`：请求体校验（个人资料/页面文案）
- `data/`：站点配置、个人信息、友链、文章元数据
- `content/`：Markdown 文章正文

## 🗺 路由一览

| 路径 | 页面 |
|---|---|
| `/` | 首页（5 个整屏轨道） |
| `/blog` | 博客列表页 |
| `/blog/:slug` | 博客详情页 |
| `/timeline` | Git-Branch 编年史 |
| `/admin-guanli/login` | 管理后台登录 |
| `/admin-guanli` | 管理后台控制台 |
| `/admin-guanli/blog/new` | 新建博客 |
| `/admin-guanli/blog/:slug/edit` | 编辑博客 |
| `/admin-guanli/page-copy` | 页面文案编辑 |
| `/admin-guanli/timeline` | 编年史编辑 |
| `/admin-guanli/analytics` | 访问分析 |

## 🗂 文件存储结构

- `data/config.json`：站点文案、轮播图、开屏配置。
- `data/profile.json`：头像、简介、联系方式、友链。
- `data/posts.json`：博客元数据（slug、标签、时间戳、是否发布）。
- `data/timeline.json`：网站编年史与版本里程碑（schema v2：meta + releases + entries）。
- `data/steam.json`：Steam API 配置（apiKey + steamId），本地私有文件，不提交到仓库。
- `data/music-capability.json`：网易云音乐可播能力门禁快照（`npm run music:capability` 生成）。
- `data/ncm-api.json`：自托管 api-enhanced 服务配置（baseUrl + cookie + playlistId），本地私有文件，不提交到仓库；模板见 `data/ncm-api.example.json`。
- `content/<slug>.md`：对应文章正文 Markdown。
- `data/admin.json`：管理后台账号信息，本地私有文件，不提交到仓库。
- `data/analytics/*.json`：访客统计运行数据，本地私有文件，不提交到仓库。
- `data/cache/image-cache/`：远程图片缓存文件与清单，运行时生成且不提交到仓库。

所有写入操作均通过后台接口完成，前端管理面板会自动刷新 Pinia 状态并更新视图。

## 🎵 首页轨道交互

首页是**整屏轨道切换**，不是左右分栏（旧版的黑胶唱片布局已下线，模板与样式中已无 `vinyl`）：

**布局结构**：
- **整体**：`.home-layout` 撑满 `100dvh` 并 `overflow: hidden`；底下的 `.aurora-bg`（三个色球 + 每轨一层色场）由 `useAuroraScroll` 跟随滚动写入位置
- **左侧弦线与中枢**：`KineticString` 是 `position: fixed; left: 8%` 的 1px 弦线，弦上挂着轨道中枢（指示点 + 轨道名 + 序号）。切轨时中枢文字有一次 glitch 闪变
- **右侧滚动列**：`.scroll-container` 占 `right: 0; width: 86%`，5 个轨道顺序排列，Lenis 物理滚动 + JS 离散轨道吸附（已移除 CSS scroll-snap）。**这是页面唯一的滚动体**，`document` 本身不滚动——所以方向键 / PageDown / 空格在首页不切轨，纯键盘用户走右下角快捷舱

| 轨道 | 颜文字 | 内容 |
|---|---|---|
| 0 欢迎 | (｡･ω･｡) | 打字标题 + 副标题 + 签名 + CTA + 底部签名跑马灯 |
| 1 档案 | (´・ω・`) | 头像、名称、简介、联系方式、"阅读完整介绍"跳转 |
| 2 博客 | (￣▽￣) | 最新文章卡片轮播 |
| 3 友链 | (＾▽＾) | 友链卡片轮播 |
| 4 编年史 | (｡•̀ᴗ-)✧ | 编年史入口卡片 + 摘要 |

**无限循环**：底部追加克隆 Hero 轨道，触底时 `lenis.scrollTo(0)` 平滑回弹。

**深链接**：`#welcome` / `#profile` / `#blog` / `#friends` / `#chronicle` 可直接打开对应轨道，但只在**首次导航**时生效；同一文档内改 hash 不会触发恢复。

**顶栏 + 标题飞行**：离开轨道 0 时，Hero 标题从屏幕中心 FLIP 飞行到顶栏位置并缩小，顶栏淡入；回滚时反向飞回。

## 🌳 Git-Branch 编年史

时间线页面采用 Git 风格可视化设计，把站点迭代史呈现为版本卡列表（一卡 = 一个 release）：

**核心特性**：
- **双层叙事**：每张卡的机器行（类型徽章 · commit hash · 分支 · 版本 · 日期）+ 人话层（标题/摘要），范式见 `docs/TIMELINE_PARADIGM.md`
- **类型色板**：feature 绿 / fix 红 / perf 青 / optimization 黄 / update 蓝 / launch 紫 / milestone 橙，颜色只出现在轴节点、卡片左缘条、类型徽章与 hash 四处
- **版本分组**：数据按 release 归组、semver 倒序；MINOR/MAJOR 卡带主题色渐变底，最新版本卡为实心焦点锚
- **滚动级联**：卡片进入视口才浮现，同批按 60ms 错峰；点击卡片有 lifting 离场，详情页提交行按 50ms 错峰浮现
- **GitHub 热力图**：每 12 小时同步 GitHub 贡献数据（ghchart.rshah.org）

**视觉设计**：
- 左侧轴线 + 彩色节点（悬停放大点亮 + 发光）
- 右侧毛玻璃卡片（悬停右移 + 幽灵版本号视差）
- mono 机器行（终端/极客风格）+ serif 标题
- 移动端自适应（隐藏幽灵版本号，优化间距）

**数据结构**（`data/timeline.json`，schemaVersion 2）：
```json
{
  "schemaVersion": 2,
  "meta": { "currentReleaseId": "v5.9.1", "lastGitSyncAt": "..." },
  "releases": [
    { "id": "v5.9.1", "kind": "patch", "date": "2026-08-30", "title": "...", "summary": "...", "commit": "ddef318", "featured": true }
  ],
  "entries": [
    {
      "id": "191",
      "git": { "sha": "ddef318", "date": "2026-08-30", "type": "optimization", "source": "git" },
      "content": { "title": "...", "summary": "...", "highlights": ["..."] },
      "presentation": { "releaseId": "v5.9.1", "icon": "wrench", "visibility": "public" }
    }
  ]
}
```

## ⚡ 性能优化

**构建产物**：
- **依赖分包**：交给 Vite 8 / Rolldown 按动态 `import()` 边界自动拆分——Tiptap（仅后台）、Markdown 渲染、KaTeX、Mermaid 均按需加载，首页不拉取这些代码。
- **Brotli/Gzip 预压缩**：`vite-plugin-compression2` 构建时生成 `.br` + `.gz` 文件。
- **生产 console 剔除**：Terser `drop_console` + `drop_debugger`，dev 仍用 Oxc。
- **KaTeX 按需加载**：检测到 `$...$` 定界符才动态 import 插件 + CSS（260KB→仅公式文章加载）。

**运行时渲染**：
- **content-visibility: auto**：`.snap-section` / `.blog-card` 启用浏览器原生视口外渲染跳过（Layout/Paint/Composite 三阶段）。博客正文容器刻意不启用——屏外几何为估算值，会漂移目录跳转落点与章节高亮（移动端滚动亦受影响）。
- **v-memo**：博客文章内容区 `v-memo="[renderedContent]"` 跳过 vnode diff。
- **CustomCursor rAF**：mousemove 坐标用普通变量存储 + `requestAnimationFrame` 合并 + `translate3d` 直接写 DOM，绕过 Vue 响应式。

**依赖治理**：
- 移除 primeicons（~690KB CSS+字体），图标统一为 Lucide。
- 移除 primeflex（无任何工具类使用），修复 cssLayer order。

## 🧭 后续可拓展建议

1. 为博客详情页预留评论系统。
2. 引入多语言切换，基于 PrimeVue 主题配置扩展。
3. 对接对象存储或图床，实现封面图上传。
4. 为轨道内容添加更多交互效果（如卡片 3D 倾斜）。

欢迎根据个人需求继续深化视觉与交互设计。祝创作愉快！
