# AGENTS.md

Agent guidance for Nebula Nexus — a Vue 3 + Express file-based CMS personal site with vinyl record homepage.

## Commands

```bash
npm run dev:full     # Frontend (Vite :5173) + backend (Express :4000) concurrently
npm run dev          # Vite dev server only
npm run server       # Express API only (nodemon watch)
npm run build        # vue-tsc -b && vite build (type check THEN build)
npm run preview      # Preview production build
```

No test framework, no linter, no formatter configured. The only automated check is `vue-tsc -b` during `npm run build`.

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
- **右栏（65%）**：5 个轨道自然排列，`scroll-snap-type: y mandatory` 吸附
- **滚动驱动**：`useVinylScroll` 使用 `@vueuse/core` 的 `useScroll` 监听右栏，映射进度到旋转角度
- **无限循环**：底部追加克隆 Hero 轨道，触底时 `scrollTo({ top: 0 })` 平滑回弹
- **颜文字**：`KaomojiPop` 组件在轨道切换时弹出动画，中心标签反向旋转保持正向
- **顶栏 + 标题飞行**：离开轨道 0 时，Hero 标题 FLIP 飞行到顶栏位置，顶栏淡入

关键文件：
- `src/composables/useVinylScroll.ts` — 滚动驱动（useScroll → 进度 → 旋转角度）
- `src/data/tracks.ts` — 轨道配置（颜文字、颜色）
- `src/components/home/VinylDisc.vue` — 唱片背景（fixed 定位，左侧边缘）
- `src/components/home/TrackIndicator.vue` — 轨道指示器
- `src/components/home/KaomojiPop.vue` — 颜文字弹出
- `src/components/home/GithubHeatmap.vue` — GitHub 贡献热力图（实时同步）
- `src/views/TimelineView.vue` — Git-Branch 编年史（commit hash + 分支标签 + 年份分组）

### Routing

- `/` — 首页（5 轨道唱片）
- `/blog/:slug` — 博客详情页（独立路由）
- `/admin/*` — 管理后台（独立路由）
- `/timeline` — Git-Branch 编年史（独立路由）
- 博客列表不再有独立路由，内容直接嵌入首页轨道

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
| `data/timeline.json` | Timeline events | No |
| `data/admin.json` | Admin credentials (scrypt-hashed) | **Yes** |
| `data/steam.json` | Steam API key & Steam ID config | **Yes** |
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

## Style conventions

- Design tokens: `src/styles/design-tokens.css` (CSS custom properties, "日照金山" palette)
- Theme modes: light / dark / auto (auto = Beijing time 18:00–06:00 dark)
- UI: PrimeVue 4 Aura theme + custom Modern UI components (`src/components/ui/`)
- Icons: Lucide (`lucide-vue-next`)
- Animations: CSS Animations + `@vueuse/motion` (no GSAP)
- Mobile breakpoint: 768px, glassmorphism (`backdrop-filter: blur`)
- Easing curves: 3 standard curves in `design-tokens.css` (`--ease-out-expo`, `--ease-spring`, `--ease-standard`)
- Full design spec: `DESIGN_SYSTEM.md`

## Key gotchas

- `server/index.js` is ~736 lines, single file — all routes, auth, file I/O live here
- No `enum` allowed (TypeScript `erasableSyntaxOnly`) — use `as const` objects or union types instead
- Admin auth uses in-memory `Map` for tokens — tokens lost on server restart
- Login has rate limiting: 8 attempts per 15-minute window per IP
- File writes use atomic pattern: write to `.tmp` then `move()` with per-file write locks
- Image uploads go to `public/uploads/YYYY/MM/`, 10MB limit
- `vue-tsc -b` must pass before `vite build` — they run sequentially in `npm run build`
- Homepage uses `v-show` + CSS class transitions (not `<Transition>`) for track switching
- Vinyl record rotation uses CSS variable `--vinyl-rotation` driven by `useVinylScroll`
- Mobile safe-area: `padding-bottom: calc(80px + env(safe-area-inset-bottom))`
