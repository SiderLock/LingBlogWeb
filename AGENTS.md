# AGENTS.md

Agent guidance for Nebula Nexus — a Vue 3 + Express file-based CMS personal site with vinyl record homepage.

## Commands

```bash
npm run dev:full     # Frontend (Vite :5173) + backend (Express :4000) concurrently
npm run dev          # Vite dev server only
npm run server       # Express API only (nodemon watch)
npm run build        # vue-tsc -b && vite build (type check THEN build)
npm run preview      # Preview production build
npm run test:music-capability  # node --test: 音乐能力门禁 + 模块作用域守卫
npm run test:music-metadata    # node --test: 音乐元数据与 UI 测试
npm run music:capability       # 网易云能力门禁校验（校验 data/music-capability.json 快照）
npm run music:guard            # 音乐模块作用域守卫检查
npm run image-cache:refresh    # 刷新远程图片缓存（-- --force 强制全量）
```

No linter or formatter configured. Type check runs via `vue-tsc -b` inside `npm run build`. Unit tests use the Node built-in test runner (`node --test tests/*.test.ts`，24 个测试文件覆盖场景切换/编年史/音乐/服务端校验等)，通过 `npm run test:music-*` 或 `node --test tests/<file>.ts` 运行。

## Git 提交约定

完成代码任务后，若工作区中存在 git 仓库，应及时提交本次改动；提交信息使用中文，简要概括本次改动内容（例如“优化首页背景色场与字体可读性”）。只暂存与本次任务相关的文件，避免把无关的工作区改动一起提交。

## Type checking

TypeScript strict mode is on. Key flags that will cause build failures:
- `noUnusedLocals: true` — unused imports/variables break the build
- `noUnusedParameters: true` — unused function params break the build
- `erasableSyntaxOnly: true` — no `enum`, no `namespace`, no parameter properties

Run `npx vue-tsc -b` to verify types before committing.

## Architecture

**Frontend** (`src/`): Vue 3 SPA, no SSR. Path alias `@` → `src/`.
**Backend** (`server/index.js`): Single-file Express API. All data as JSON (`data/`) + Markdown (`content/`). No database.

API proxy: Vite dev server forwards `/api` → `http://localhost:4000`.

### Homepage Structure (Vinyl Record)

首页采用左右分栏布局，左侧唱片固定，右侧内容滚动吸附：

- **左栏（35%）**：黑胶唱片 `position: fixed; left: 0`，尺寸 140vh 通天彻地，只露出右半圆
- **右栏（65%）**：5 个轨道自然排列，Lenis 驱动物理滚动 + JS 吸附（已移除 CSS scroll-snap）
- **滚动驱动**：`useLenis` 封装 Lenis 滚动物理引擎（lerp 0.08 阻尼），`useKineticScroll` 监听原生 scrollTop（Lenis 使用原生滚动），驱动离散轨道吸附与唱片旋转
- **无限循环**：底部追加克隆 Hero 轨道，触底时 `lenis.scrollTo(0)` 物理回弹
- **颜文字**：`KaomojiPop` 组件在轨道切换时弹出动画，中心标签反向旋转保持正向
- **顶栏 + 标题飞行**：离开轨道 0 时，Hero 标题 FLIP 飞行到顶栏位置，顶栏淡入

关键文件：
- `src/composables/useLenis.ts` — Lenis 滚动物理引擎封装（生命周期 + rAF + 原生滚动）
- `src/composables/useKineticScroll.ts` — 离散轨道吸附、触摸手势、唱片旋转与 hash 同步
- `src/composables/useFocusMode.ts` — 博客聚焦模式（3s 悬停触发）
- `src/composables/useDraft.ts` — 编辑器草稿自动保存（localStorage, 15s debounce）
- `src/composables/useSpotlight.ts` — 鼠标跟随聚光灯
- `src/composables/useAnimationObserver.ts` — IntersectionObserver 动画触发（视口外暂停 CSS 动画）
- `src/data/tracks.ts` — 轨道配置（颜文字、颜色）
- `src/components/home/TrackIndicator.vue` — 轨道指示器
- `src/components/home/KaomojiPop.vue` — 颜文字弹出
- `src/components/home/GithubHeatmap.vue` — GitHub 贡献热力图（实时同步）
- `src/components/home/SteamBento.vue` — Steam 状态舱
- `src/components/home/SplashScreen.vue` — 开屏动画
- `src/components/home/FloatingNavPod.vue` — 灵动快捷舱
- `src/components/admin/RichEditor.vue` — Tiptap 富文本编辑器
- `src/components/common/CustomCursor.vue` — 自定义光标
- `src/views/TimelineView.vue` — Git-Branch 编年史（commit hash + 分支标签 + 年份分组）

### Routing

- `/` — 首页（5 轨道唱片）
- `/blog` — 博客列表页
- `/blog/:slug` — 博客详情页
- `/timeline` — Git-Branch 编年史
- `/admin-guanli/login` — 管理后台登录
- `/admin-guanli` — 管理控制台（auth）
- `/admin-guanli/blog/new` — 新建博客（auth）
- `/admin-guanli/blog/:slug/edit` — 编辑博客（auth）
- `/admin-guanli/page-copy` — 页面文案编辑（auth）
- `/admin-guanli/timeline` — 编年史编辑（auth）
- `/admin-guanli/analytics` — 访客分析（auth）

### Features

- **Steam 集成**：`SteamBento` 组件展示实时 Steam 状态，`/api/steam-status` 后端接口
- **音乐系统**：顶栏每日推荐胶囊（网易云音乐，北京时间 06:00 定时快照）+ 常驻迷你黑胶甲板播放器（队列抽屉），网易主声源 + B 站回退声源；歌单元数据来自自托管的 [NeteaseCloudMusicApiEnhanced](https://github.com/NeteaseCloudMusicApiEnhanced/api-enhanced) 服务（默认每日推荐 `/recommend/songs`，配置 `playlistId` 后改为固定歌单 `/playlist/track/all`），适配器/能力门禁/每日快照由 `server/music/` 提供
- **Tiptap 富文本编辑器**：管理后台使用 Tiptap 3 编辑博客内容，支持所见即所得 + Slash 命令菜单 + Callout 自定义节点
- **Mermaid 图表 + KaTeX 公式**：博客 Markdown 渲染支持 Mermaid 图表和 KaTeX 数学公式，两者均按需动态加载（检测到图表/公式标记才 import，不阻塞首屏）
- **自定义光标 + 聚光灯**：`CustomCursor` 全局自定义光标（rAF 合并 + translate3d 直接写 DOM，绕过 Vue 响应式），`useSpotlight` 鼠标跟随聚光灯效果
- **草稿自动保存**：`useDraft` 在编辑器输入时自动保存草稿到 localStorage（15s 防抖）
- **聚焦模式**：`useFocusMode` 在博客阅读区悬停 3s 后进入聚焦模式

## Dark mode

Two selectors work together — don't use only one:
- `data-theme="dark"` on `<html>` — used by custom CSS in `src/styles/`
- `.dark-theme` class on `<html>` — PrimeVue's `darkModeSelector` config

PrimeVue components respond to `.dark-theme`. Custom components should use `[data-theme="dark"]`.

## Data files

| File | Purpose | Gitignored? |
|---|---|---|
| `data/config.json` | Site config, hero text, backgrounds | No |
| `data/profile.json` | Profile, contacts, friend links | No |
| `data/posts.json` | Blog post metadata array | No |
| `data/timeline.json` | Timeline events (frontend reads `/api/timeline` at runtime; static import only as build-time fallback) | No |
| `data/admin.json` | Admin credentials (scrypt-hashed) | **Yes** |
| `data/steam.json` | Steam API key & Steam ID config | **Yes** |
| `data/ncm-api.json` | 自托管 api-enhanced 服务配置（`baseUrl`/`cookie`/`playlistId`，音乐歌单来源）；模板见 `data/ncm-api.example.json` | **Yes** |
| `data/music-capability.json` | 网易云可播能力门禁快照（`npm run music:capability` 校验） | No |
| `data/analytics/*.json` | Visitor analytics runtime data | **Yes** |
| `content/*.md` | Blog post bodies | No |

First run requires `data/admin.json` or env vars `ADMIN_USERNAME`/`ADMIN_PASSWORD`. Passwords are stored as scrypt hashes (`salt:hash`), not plaintext.

## Backend environment variables

- `SITE_URL` — public site URL (default `http://localhost:5173`)
- `CORS_ORIGIN` — comma-separated allowed origins
- `ADMIN_TOKEN_TTL_MS` — login token TTL (default 8h)
- `TRUST_PROXY` — set `true` behind reverse proxy
- `ENABLE_GEO_LOOKUP` — set `true` for IP geolocation (off by default)
- `STEAM_API_KEY` — Steam Web API key (fallback if `data/steam.json` absent)
- `STEAM_ID` — Steam 64-bit ID to query (fallback if `data/steam.json` absent)
- `NCM_API_BASE_URL` — 自托管 NeteaseCloudMusicApiEnhanced 服务地址（默认 `http://127.0.0.1:3000`；`data/ncm-api.json` 优先）
- `NCM_API_COOKIE` — 网易云登录 cookie（`MUSIC_U=…` 或整段 cookie；`data/ncm-api.json` 优先）。适配器经 `Cookie` 头发送而非 `?cookie=`，避免 api-enhanced 的 `originalUrl` 日志把 cookie 明文落盘。cookie 失效时适配器自动调 `/login/refresh` 续期：成功后原子写回 `data/ncm-api.json`（环境变量注入的凭据只更新内存、不落盘），同一 10 分钟窗口内只尝试一次以免触发网易风控
- `NCM_API_PLAYLIST_ID` — 配置后每日快照改抓指定歌单（`/playlist/track/all`），未配置走每日推荐（`/recommend/songs`）。歌单模式走公开接口、不做登录门禁；可播性按响应顶层 `privileges` 数组（`/api/v3/song/detail` 形态）或歌曲内嵌 `privilege`（推荐接口形态）判定

## Style conventions

- Design tokens: `src/styles/design-tokens.css` (CSS custom properties, "日照金山" palette；浅色模式主页场景自 v5.8.2 起覆写为冷瓷·钢青单色族，暗色保持日照金山)
- Theme modes: light / dark / auto (auto = Beijing time 18:00–06:00 dark)
- UI: PrimeVue 4 Aura theme + custom Modern UI components (`src/components/ui/`)
- Icons: Lucide (`@lucide/vue`) — sole icon system, primeicons 已移除
- Animations: CSS Animations + `motion` (WAAPI, no GSAP)
- Mobile breakpoint: 768px, glassmorphism (`backdrop-filter: blur`)
- Easing curves: 3 standard curves in `design-tokens.css` (`--ease-out-expo`, `--ease-spring`, `--ease-standard`)
- Full design spec: `DESIGN_SYSTEM.md`

## Key gotchas

- `server/index.js` is ~1258 lines, single file — all routes, auth, file I/O live here
- No `enum` allowed (TypeScript `erasableSyntaxOnly`) — use `as const` objects or union types instead
- Admin auth uses in-memory `Map` for tokens — tokens lost on server restart
- Login has rate limiting: 8 attempts per 15-minute window per IP
- File writes use atomic pattern: write to `.tmp` then `move()` with per-file write locks
- Image uploads go to `public/uploads/YYYY/MM/`, 10MB limit
- `vue-tsc -b` must pass before `vite build` — they run sequentially in `npm run build`
- Homepage uses `v-show` + CSS class transitions (not `<Transition>`) for track switching
- Vinyl record rotation is driven inline in HomeView（飞行背景元素的 `rotate()`，角度取自 `useKineticScroll` 的滚动进度）
- Mobile safe-area: `padding-bottom: calc(80px + env(safe-area-inset-bottom))`

## Build optimization

`vite.config.ts` contains production build optimizations:

- **No manual chunks**: chunking is delegated to Vite 8 / Rolldown's automatic splitting along dynamic `import()` boundaries (hand-written `manualChunks` made the homepage eagerly download Mermaid/Markdown/Tiptap and was removed).
- **KaTeX dynamic import**: `katex` and `@traptitech/markdown-it-katex` are loaded via dynamic import in `src/services/markdownRenderer.ts` only when math delimiters (`$...$`) are detected; hljs core + language packs and Mermaid follow the same on-demand pattern, so none of them load on the homepage.
- **Brotli/Gzip pre-compression**: `vite-plugin-compression2` generates `.br` + `.gz` files at build time.
- **Console stripping**: Production builds use Terser (`minify: 'terser'`) with `drop_console` + `drop_debugger`. Dev uses Oxc (`minify: 'oxc'`).

## Performance optimizations

- **content-visibility: auto**: Applied to `.snap-section`, `.blog-card` with `contain-intrinsic-size: auto <height>`. Browser skips Layout/Paint/Composite for offscreen elements.
- **content-visibility is NOT used on `.blog-detail__article`**: skipped-content geometry is an estimate, which broke TOC jump targets/active-section highlight and caused mobile scroll jank on long posts. Article perf relies on `v-memo` + lazy images instead.
- **v-memo**: `BlogDetailView` article content uses `v-memo="[renderedContent]"` to skip vnode diff when content hasn't changed (scroll, focus mode, etc.).
- **CustomCursor rAF**: Mouse coordinates stored in plain variables (not Vue refs), position applied via `requestAnimationFrame` + `translate3d` direct DOM write. State ref only updated when value changes.
- **CSS layer**: `cssLayer.order` is `'primevue'` (Tailwind was never installed; primeflex removed).
