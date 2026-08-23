# Nebula Nexus · 交互式个人站点

基于 **Vue 3 + PrimeVue 4 + Vite** 的互动式个人主页与博客系统，配套文件存储的管理后台。首页采用黑胶唱片轨道切换交互，配合颜文字效果与玻璃拟态视觉，适合需要快速搭建设计感个人站的场景。

## ✨ 功能亮点

- **黑胶唱片首页**：5 轨道切换（Hero → 个人信息 → 博客 → 友链 → 时间线），滚轮/滑动手势驱动，背景唱片同步旋转，颜文字弹出效果。
- **Steam 状态舱**：SteamBento 组件展示 Steam 在线状态、当前游戏、成就详情。
- **音效系统**：Howler 驱动的交互音效，覆盖轨道切换、悬停、启动等场景。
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
- **博客系统**：详情页渲染 Markdown 正文，代码块增强（行号、复制按钮、highlight.js 高亮）。
- **富文本编辑**：管理后台集成 Tiptap 3 所见即所得编辑器，支持 Slash 命令菜单 + Callout 自定义节点。
- **草稿自动保存**：编辑器 15 秒防抖自动保存到 localStorage，不怕丢失。
- **Git-Branch 编年史**：时间线采用 Git 风格可视化，自动生成 commit hash、智能分支标签（hotfix/refactor/design/main），按年份分组展示，配合 GitHub 贡献热力图。
- **管理后台**：提供主页配置、个人资料、友链与博客的文件式 CRUD 操作，附带访问分析看板。
- **远程图片缓存**：后台校验并缓存首页背景、头像、博客封面与 GitHub 热力图，失败保留原图，按内容哈希提供长期浏览器缓存。
- **实时时钟**：顶栏显示联网获取的北京时间。

## 🧱 技术栈

- **前端框架**：Vue 3.5、TypeScript、PrimeVue 4.4 (Aura)、Pinia 3、Vue Router 5。
- **动画与交互**：CSS Animations + `motion` 12 (WAAPI) + `@vueuse/core` 14（无 GSAP 依赖）。
- **音效**：Howler 2，驱动交互音效系统。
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
    - `ReadingPod.vue`：阅读浮窗
    - `ReadingToolbar.vue`：阅读工具栏（字体、行距）
    - `TagCloud.vue`：标签云
    - `StatsPanel.vue`：文章统计面板
  - `components/admin/` — 管理后台组件
    - `RichEditor.vue`：Tiptap 封装的富文本编辑器
  - `components/common/` — 通用组件
    - `AppIcon.vue`、`CustomCursor.vue`、`FeatherLogo.vue`
    - `CardCarousel.vue`、`PageDecorations.vue`、`ThemeToggle.vue`
    - `ScrollProgress.vue`、`MobileWarningDialog.vue`
  - `components/layout/` — 布局组件
    - `SiteTopBar.vue`、`PageLayout.vue`
  - `components/ui/` — PrimeVue 扩展组件
    - `ModernButton.vue`、`ModernCard.vue`、`ModernInput.vue`
    - `ModernAvatar.vue`、`ModernBadge.vue`、`ModernTooltip.vue`、`ModernLoader.vue`
  - `composables/` — Vue 组合式函数
    - `useVinylScroll.ts`：滚轮劫持 + 触摸手势 + 唱片旋转
    - `useScrollDrivenStyle.ts`：滚动驱动的样式绑定
    - `useFocusMode.ts`：博客聚焦模式（3 秒停留触发）
    - `useDraft.ts`：草稿自动保存（15 秒防抖 -> localStorage）
    - `useSpotlight.ts`：鼠标聚光灯效果
    - `useSound.ts`：Howler 音效系统
    - `useAnimationObserver.ts`：IntersectionObserver 动画
   - `data/` — 静态配置数据
    - `tracks.ts`：5 轨道配置（标题、颜文字、颜色）
  - `stores/` — Pinia 状态管理（app、auth、theme、reading）
  - `services/` — 服务封装
    - `api.ts`：REST API 调用封装
    - `time.ts`：时间工具
    - `adminToken.ts`：管理后台 Token 管理
    - `seo.ts`：SEO 工具
    - `weather.ts`：天气服务
  - `router/index.ts`：Vue Router 路由配置
  - `styles/`：全局主题与动效样式（design-tokens.css、scroll-reveal.css）
  - `views/` — 页面视图
    - `HomeView.vue`：首页（内联渲染黑胶唱片与 5 轨道）
    - `blog/BlogListView.vue`：博客列表
    - `blog/BlogDetailView.vue`：博客详情
    - `TimelineView.vue`：Git-Branch 编年史
    - `NotFoundView.vue`：404 页面
    - `admin/AdminLoginView.vue`：后台登录
    - `admin/AdminDashboardView.vue`：后台控制台
    - `admin/AdminBlogEditorView.vue`：博客编辑
    - `admin/AdminAnalyticsView.vue`：访问分析
- `server/`
  - `index.js`：Express 文件存储 API 与静态资源入口
  - `analytics.js`：访客统计服务
  - `image-cache.js`：远程图片校验、条件请求、原子落盘与缓存地址改写
  - `refresh-image-cache.js`：手动刷新缓存的命令入口
- `data/`：站点配置、个人信息、友链、文章元数据
- `content/`：Markdown 文章正文

## 🗺 路由一览

| 路径 | 页面 |
|---|---|
| `/` | 首页（5 轨道黑胶唱片） |
| `/blog` | 博客列表页 |
| `/blog/:slug` | 博客详情页 |
| `/timeline` | Git-Branch 编年史 |
| `/admin-guanli/login` | 管理后台登录 |
| `/admin-guanli` | 管理后台控制台 |
| `/admin-guanli/blog/new` | 新建博客 |
| `/admin-guanli/blog/:slug/edit` | 编辑博客 |
| `/admin-guanli/analytics` | 访问分析 |

## 🗂 文件存储结构

- `data/config.json`：站点文案、轮播图、开屏配置。
- `data/profile.json`：头像、简介、联系方式、友链。
- `data/posts.json`：博客元数据（slug、标签、时间戳、是否发布）。
- `data/timeline.json`：网站编年史与版本里程碑。
- `data/steam.json`：Steam API 配置（apiKey + steamId），本地私有文件，不提交到仓库。
- `content/<slug>.md`：对应文章正文 Markdown。
- `data/admin.json`：管理后台账号信息，本地私有文件，不提交到仓库。
- `data/analytics/*.json`：访客统计运行数据，本地私有文件，不提交到仓库。
- `data/cache/image-cache/`：远程图片缓存文件与清单，运行时生成且不提交到仓库。

所有写入操作均通过后台接口完成，前端管理面板会自动刷新 Pinia 状态并更新视图。

## 🎵 黑胶唱片交互

首页采用左右分栏布局，左侧唱片固定，右侧内容滚动吸附：

**布局结构**：
- **左栏（35%）**：黑胶唱片固定在左侧边缘（`position: fixed; left: 0`），尺寸 140vh 通天彻地，只露出右半圆
- **右栏（65%）**：5 个轨道自然排列，`scroll-snap-type: y mandatory` 吸附，滚轮/手势驱动原生滚动

| 轨道 | 颜文字 | 内容 |
|---|---|---|
| 0 Hero | (｡･ω･｡) | 打字标题 + 副标题 + 签名 + CTA |
| 1 个人信息 | (´・ω・`) | 头像、名称、简介、联系方式 |
| 2 博客预览 | (￣▽￣) | 最新文章卡片轮播 |
| 3 友链 | (＾▽＾) | 友链卡片轮播 |
| 4 时间线 | (｡•̀ᴗ-)✧ | 时间线入口卡片 + 编年史摘要 |

**滚动驱动**：唱片旋转角度与滚动进度 1:1 映射（`progress × 288°`），手停唱片停。颜文字中心标签反向旋转保持正向。

**无限循环**：底部追加克隆 Hero 轨道，触底时 `scrollTo({ top: 0 })` 平滑回弹，唱片反向高速旋转。

**顶栏 + 标题飞行**：离开轨道 0 时，Hero 标题从屏幕中心 FLIP 飞行到顶栏位置并缩小，顶栏淡入；回滚时反向飞回。

## 🌳 Git-Branch 编年史

时间线页面采用 Git 风格可视化设计，将网站发展历程呈现为代码提交历史：

**核心特性**：
- **Commit Hash**：基于标题和日期生成伪随机 6 位哈希（同数据永远同 hash）
- **智能分支标签**：根据标题和描述自动分类
  - `hotfix`（红色）：包含"修复"、"bug"、"解决"
  - `refactor`（黄色）：包含"重构"、"优化"、"重做"
  - `design`（紫色）：包含"设计"、"ui"、"视觉"
  - `main`（绿色）：默认分支（新功能）
- **年份分组**：按年份倒序排列，每年独立展示
- **GitHub 热力图**：每 12 小时同步 GitHub 贡献数据（ghchart.rshah.org）

**视觉设计**：
- 左侧轴线 + 彩色节点（悬停缩放 + 发光）
- 右侧毛玻璃卡片（悬停右移 + 日照金山光影）
- JetBrains Mono 等宽字体（终端/极客风格）
- 移动端自适应（隐藏轴线，优化间距）

**数据结构**（`data/timeline.json`）：
```json
{
  "id": "41",
  "date": "2026-06-24",
  "title": "v4.4.0 - 灵动胶囊顶栏 + Git-Branch 时间线",
  "description": "...",
  "type": "feature",
  "icon": "git-branch"
}
```

## ⚡ 性能优化

**构建产物**：
- **依赖分包**：`manualChunks` 将 tiptap/primevue/mermaid/highlight.js/markdown 等拆为 7 个独立 chunk，首页不加载编辑器与博客渲染代码（gzip 首屏 ~279KB）。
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
