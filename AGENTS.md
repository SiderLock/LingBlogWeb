# AGENTS.md

Agent guidance for 弦迹 / StringTrace — a Vue 3 + Express file-based CMS personal site with a full-screen track-switching homepage.

## Commands

```bash
npm run dev:full     # Frontend (Vite :5173) + backend (Express :4000) concurrently
npm run dev          # Vite dev server only
npm run server       # Express API only（经 scripts/dev-server.mjs 启动，见下方 Linux/WSL 一节）
npm run build        # vue-tsc -b && vite build (type check THEN build)
npm run preview      # Preview production build
npm test             # 全部单测：node --test "tests/*.test.ts"（42 文件 / 310 用例）
npm run test:music-capability  # node --test: 音乐能力门禁 + 模块作用域守卫
npm run test:music-metadata    # node --test: 音乐元数据与 UI 测试
npm run music:capability       # 网易云能力门禁校验（校验 data/music-capability.json 快照）
npm run music:guard            # 音乐模块作用域守卫检查
npm run image-cache:refresh    # 刷新远程图片缓存（-- --force 强制全量）
```

No linter or formatter configured. Type check runs via `vue-tsc -b` inside `npm run build`. Unit tests use the Node built-in test runner：`npm test` 跑全部 42 个文件（310 用例，覆盖场景切换/编年史/博客渲染/光标/音乐/服务端校验等）。glob 必须加引号交给 Node 自己解析——`node --test tests/` 这种目录写法在 Node 22 下不成立。

> **代理变量的坑**：`musicCapability` / `musicScopeGuard` 里有 4 个用例断言子进程 `stderr` 必须为空。若 shell 里设了 `HTTP_PROXY` / `HTTPS_PROXY`（或 `NODE_USE_ENV_PROXY=1`），Node 会打印 `UNDICI-EHPA` 实验性警告，这 4 个用例会**误红**。那是环境噪音而非代码缺陷——清掉代理变量即全绿。


## 预先授权的工作流

以下操作在本仓库**已知安全**：全本地执行、无生产访问、无外部副作用。直接跑，失败时修掉由本次改动引起的问题并重跑，**不要每步请求批准**。

- `npm test` —— 310 个用例。接口用例用 `mkdtemp` 建临时目录并清理，只访问隔离本地服务，不连数据库或外部网络。
- `npx vue-tsc -b` —— 类型检查。
- `npm run build` —— 只写本地产物 `dist/`。约 1 分钟，按需跑。
- `npm run music:guard` / `npm run music:capability` —— 离线校验快照。
- 只读排查：`git status` / `git diff` / `git log`、代码检索、读文件。

仍需按正常授权对待的：`git push`（本仓库一律禁止）、开分支、增删依赖、改动已入册的编年史数据，以及超出当前任务范围的写操作。

## 「完成」的判据

任务要同时满足下列条件才算完成。**不要做出第一版实现就停下来等评审**——把下面几步做完再交付。

1. 实现完整，不留未完成的占位或注释掉的半成品。
2. `npm test` 全绿（310 用例）。若因 shell 代理变量误红，见 `## Commands` 的说明。
3. `npx vue-tsc -b` 通过。
4. 触及构建链、依赖或资源处理时，`npm run build` 通过。
5. 按 `## Git 提交约定` 提交。

**无法验证的部分必须明说**：需要登录态的后台页面、依赖真实浏览器交互或外部服务的行为，要指出"哪一部分未经验证"，不要含糊带过。

## Git 提交约定

- **提交信息必须用中文，说清「目的」**——为什么改、达成什么，**不是**改动文件清单。
  例：「优化首页背景色场与字体可读性」说的是目的；「改了 main.css 与 config.json」不是。
- **每完成一块内容且测试通过后即可直接提交，无需逐次询问。**
- 只暂存与本次任务相关的文件，避免把无关的工作区改动一起提交。
- **禁止推送**：任何形式的 `git push` 一律不做。
- **禁止 AI 署名**：提交信息不加 `Co-authored-by` / `Generated with` / 🤖 等任何 AI 归属标记。
- **开分支前必须先征得同意。**
- **绝不主动 `git init`**：是否纳入版本控制由用户决定。（本仓库已是 git 仓库。）

## 版本规划约定

编年史的年份题诗、版本题名、归档文案与展示口径见 [编年史编写与展示规范](docs/TIMELINE_PARADIGM.md)。

**默认按「工作包」切版本，无需每次向用户确认数量。** 只有用户明确说「只发一个小版本 / 不要发版」时才覆盖。

| 工作包形态 | 默认切法 | 版本号 |
|-----------|---------|--------|
| 单点修复 / 小优化（1–2 提交、主题单一） | 1 个小版本 | `vX.Y.Z+1` |
| 一轮主题交付（多提交、同一目标） | **1 个中版本**作总述 + **若干小版本**按改动簇切 | 中 `vX.Y+1.0`；小 `vX.Y.Z+1` |
| 跨子系统重构 / 破坏性变更 | 1 个大版本 + 若干小版本收尾 | 大 `vX+1.0.0` |
| 纯文档 / 测试 / 脚本 / 编年史入册 | **不发版**，直接提交 | — |

**小版本切分粒度**：能独立回滚、能独立说清「修了什么」就单独一个 patch；纠缠在一起、必须一起回退的提交合成一个。

**编年史入册**（发版后）：
- 每个 release 一条 `releases[]` + 1..n 条 `entries[]`（每提交或提交簇一条）
- `meta.currentReleaseId` 指向最新版本
- `commit` 字段写代表提交短 hash；summary 里列出该版本对应提交
- git 打同名 annotated tag（`git tag -a vX.Y.Z <hash> -m "…"`）

**版本号语义**（沿用 semver）：大 = 破坏性/架构换代；中 = 一轮可感知的能力或设计主题；小 = 修复与局部优化。

**编年史文案口径**（写 `releases[].summary` / `entries[].content` 时）：

每条只回答三件事，顺序固定：

1. **改了什么** —— 读者能感知到什么变了（不要文件名、变量名、CSS 选择器当主句）
2. **量化多少** —— 有前后对比就写「指标：A 从 x → y」；没有对比就写规模（几处、几轨、几页）
3. **用了什么** —— 技术手段一句话收尾

**标题口径**（`releases[].title` / `entries[].content.title`）：

- 4–14 字，说**结果或收益**，不写模块名、库名、术语（TS / validation / PrimeVue / sticky / GPU…）
- 不用「修正 / 收口 / 定案 / 收尾 / 重构」这类过程词当主词
- 中版本可更有画面（「五轨各有性格」）；小版本说清哪儿变好了（「类型色点回来了」）
- 新版本优先用与实际改动或收益相连的短诗意主题（如「岁页有诗」）；提交条目优先说清具体结果，不要求每条另作诗题。semver 版本号、日期与提交事实照常保留；summary 仍按「改了什么 → 量化多少 → 用了什么」组织，不自动改写已入册的历史标题。

示例：
> 打开首页少背约 350KB 历史数据。指标：首页编年史相关代码 350KB → 3KB。用运行时接口拉取。

**禁止**：summary 以「对应提交 xxx」开头（hash 写在 `release.commit` / `entry.git.sha`）；只列改动清单不说结果；实现细节占满整段。`detail` 可稍展开，但仍以结果与指标为主，实现最多一两句带过。

## 内容加载与保存的回归约定

- 公共配置、资料、文章使用 `stores/app.ts` 的独立资源状态与共享请求；骨架屏只对应正在加载的资源。失败、成功空列表和保留的旧数据必须区分，重试不可依赖刷新整页。
- 编年史图标白名单需兼容真实 `data/timeline.json`；`tests/timelineServerValidation.test.ts` 会验证当前入册数据。请求失败不标记为已刷新。
- 文章锚点及历史滚动由路由等待正文装饰和入场完成后恢复，目录共用顶栏让位；用户滚动、触摸或键盘操作会取消等待。不要重新在异步正文出现前直接应用滚动位置。
- `GET /api/posts/:slug` 返回 `revision`。更新已有正文时必须原样回传；缺少版本为 428，旧版本为 409 `POST_REVISION_CONFLICT`。发布开关等不含正文的局部命令保持原语义；文件锁与读取版本校验各自负责写入顺序和旧快照冲突。
- 登录过期跳回时携带 `redirect`，并同步触发草稿落盘。登录页仅接受后台站内目标地址。
- HTML（包含 `.html.br` / `.html.gz`）不使用长缓存；压缩协商复用 Express，不能靠字符串包含判断编码。未知页面返回 404，未知 API 返回 JSON 404。
- `node scripts/check-site-interactions.mjs` 对隔离本地服务运行 12 项浏览器回归，默认 `http://127.0.0.1:4000`，可设 `SITE_CHECK_URL`；需要本机 Chrome。脚本屏蔽浏览器外部请求，登录和编辑写入使用浏览器桩，不向真实服务提交文章。它不属于 `npm test`，也不代表线上或实机验收。
- 本轮修复与证据边界见 [站点接入与交互修复记录](docs/reports/site-reliability-2026-10-15.md)。

## Type checking

TypeScript strict mode is on. Key flags that will cause build failures:
- `noUnusedLocals: true` — unused imports/variables break the build
- `noUnusedParameters: true` — unused function params break the build
- `erasableSyntaxOnly: true` — no `enum`, no `namespace`, no parameter properties

Run `npx vue-tsc -b` to verify types before committing.

## Key gotchas

**Linux / WSL —— 先看这一条，它会让你以为"改了没生效"**：

项目常被放在 `/mnt/c`、`/mnt/e` 这类 WSL 挂载的 Windows 盘（DrvFs）上。**DrvFs 不把 inotify 事件跨层传上来**，于是 Vite 与 nodemon 的文件监听**双双静默失效**——改完源码、浏览器仍拿旧模块，nodemon 也永远不重启（新前端打旧后端，很容易误判成路由写错）。

已做自动适配，正常情况不用管：`vite.config.ts` 与 `scripts/dev-server.mjs` 都会检测 `/mnt/<盘>/` 前缀，命中就切轮询监听。看到 `[dev-server] 检测到 WSL 挂载盘（DrvFs）…` 就是在轮询。原生 Linux / Windows 上保持事件监听、不付轮询的 CPU；可用 `DEV_FORCE_POLLING=1/0` 显式覆盖。

排查手法（怀疑监听失效时）：确认 `npm run build` 能过 → 说明源码没问题，那就是监听没生效，手动重启进程即可。别急着怀疑自己改错了地方。

**node_modules 的原生绑定按平台区分，部署目标是 Linux，一律以本侧为准**：依赖若曾在 Windows 侧安装，WSL 里只有 `win32` 绑定，凡 `import { createServer } from 'vite'` 的测试（`tests/pageCopy.test.ts`）与 `npm run build` 都会报 `Cannot find native binding`（rolldown 缺 `@rolldown/binding-linux-x64-gnu`）。正解是删掉 `node_modules` 后在 Linux 侧 `npm ci` 按 lockfile 干净重装（lockfile 本就含全平台 optional 记录），**不要**手工解包单个 binding 凑数；Windows 侧如需再跑，自行 `npm install` 恢复对应绑定即可。另注意：本机会话沙箱写不了 `~/.npm`，`npm ci` / `npm pack` 报 `EACCES …/_cacache` 时**不是** root 属主问题（npm 的 chown 提示是误导，沙箱也禁 sudo），加 `--cache /tmp/npm-cache` 即可。

其余 Linux 相关：仓库无 shell 脚本（`.gitattributes` 统一 LF，不存在 CRLF 破坏 shebang 的风险）；全仓相对 import 大小写与真实文件名一致，大小写敏感文件系统上可解析；时区处理全部锚在 UTC（音乐调度用 `Date.UTC` 构造北京 06:00，不是本地 `getHours`），服务器时区设为 UTC 也不会错点。

开发代理与生产对齐：`/api`、`/media-cache`、`/rss.xml`、`/sitemap.xml`、`/robots.txt` 都转发到 4000。后三条不代理的话会落进 Vite 的 SPA 兜底、返回 `index.html`，`curl` 一验就是 `200 text/html`——**很容易被当成后端路由坏了**。

---

布局与动画类的坑排在最前——它们**不会让构建失败**，只会在浏览器里悄悄出错。

- **首页轨道内的滚动区只能横向**：`HomeView` 的 `handleDiscreteWheel → scrollWithinTrack` 会拦截竖向滚轮，并在轨道内滚到边界后直接切轨——轨道内部的竖向滚动容器永远拿不到滚轮。需要"容器内滚动"时用横向（触屏原生 pan-x，桌面配左右按钮）。
- **ScrollArea 的高度链必须是「确定尺寸」**：`primevue/scrollarea` 是 headless 复合组件（`ScrollArea` + `Viewport` + `Content` + `Scrollbar` + `Handle`），靠视口的原生滚动工作——视口带主题的 `height:100%` 与组件内联的 `overflow:scroll`，滚动条自绘、原生滚动条自动隐藏。**坑**：把滚动区放进 flex 子项且 `flex-basis:auto` 时，浏览器不把收缩后的高度当确定值，视口会按内容撑高、从卡片里溢出且**永不出现滚动条**（不报错、构建也过，只是不动）；改用 `flex-basis:0` 又会在内容少时把卡片压扁。正解是 `display:grid; grid-template-rows:auto minmax(0,1fr)` + 滚动区 `min-height:0`（范例：`src/components/blog/BlogTocSidebar.vue`、`src/components/layout/MusicDailyPill.vue` 的歌单浮层——后者外层本来就是三行 grid，只需给滚动区 `min-height:0`）。改完务必在浏览器里确认「视口 scrollHeight > clientHeight」而不是只看截图。
- **`* { transition-duration: … }` 会污染第三方库的尺寸测量**：`transition-property` 的初始值是 `all`，只写时长等于让每个元素过渡「全部属性」——包括 `width`/`height`。`design-tokens.css` 移动端块里就有这样一条，后果是 mermaid 量标签尺寸时读到过渡中间态：同一条流程图在 ≤768px 下被排成 4~6 倍宽（390px 视口 4125px、700px 视口 9464px，而 769px 起只有 1679px）。**改移动端过渡时长时必须同时写死 `transition-property`**，或在测量敏感的子树上（`.blog-detail__body .mermaid *`）把时长归零。
- **正文图表按自然尺寸渲染 + 容器横滑**：mermaid 默认给 SVG 写 `width="100%"` + `max-width:自然宽`，窄屏会被压到 3%（节点文字实测只剩 0.5px），而且不产生溢出、连横滑都滑不动。`useMermaidRenderer` 渲染后按 `viewBox` 把宽高写死成自然尺寸（`applyNaturalSvgSize`），横向滚动与两端渐隐交给内层 `.mermaid__scroll`（mask 打在卡片上会把卡片边框一起溶掉）。容器必须块级 + `margin-inline:auto`，**不能用 flex 居中**：flex 居中配 `overflow` 时，超宽内容溢出的左半截会被裁掉且滚不回去。
- **grid/flex 子项默认 `min-width: auto`**：内含横向滚动轨道时会被内容宽度顶穿容器。容器要显式写 `grid-template-columns: minmax(0, 1fr)` 或给子项 `min-width: 0`。
- **横向轨道的列宽不能用 `1fr`**：`1fr` 会随列数把每列摊薄，列数再多也永远填得满，"装不下"根本不会发生。用固定宽度（如 `grid-auto-columns: 320px`）才会真正溢出。
- **叠加动画的 `animation-fill-mode` 别用 `both`**：同一元素上两条都动 `transform` 的动画，后一条用 `both` 时会在延迟到达前就把它的 0% 关键帧填上去，把前一条的动画吃掉。后一条只给 `forwards`。
- 移动端公开顶栏是 **54px 双行框**，位于 `8px + env(safe-area-inset-top)`；内容顶距同步让位：首页 Hero、博客详情、编年史为 **74px + `env(safe-area-inset-top)`**，博客列表为 **78px + `env(safe-area-inset-top)`**，其余首页轨保持 **86px + `env(safe-area-inset-top)`**。后台维持既有 44px 顶栏与 64px 内容顶距。改了顶栏几何就要同步改各 View 的移动端 padding，否则首屏标题会被顶栏压住。
- Mobile safe-area: `padding-bottom: calc(80px + env(safe-area-inset-bottom))`
- Homepage uses `v-show` + CSS class transitions (not `<Transition>`) for track switching
- **`server/index.ts` 约 1350 行**，单文件承载全部路由、鉴权与文件读写
- **移动端卡片不要写 `backdrop-filter`**：`main.css` 的「移动端 GPU 预算层」已用 `!important` 全站关停，写了只会被静默覆盖。
- **轨道判定必须是无缝分区，别退回「每轨各自判断 `[top, 分界)`」**：归属区间由 `utils/trackGeometry.ts` 的 `resolveTrackIndexFromScroll` 统一给出（「上一条分界 → 本条分界」）。各自独立判断会在短轨中点与下一轨顶之间留下一段无人认领的缝隙，缝隙里的滚动位置一路落到最后的兜底分支——于是出现「视图已在博客轨、hash 与中枢却写着编年史」。移动端地址栏收起会改 `dvh`，切轨落点在飞行途中失效，这条缝隙必现；落点漂移另由 `HomeView.realignToTrack` 在落地后按现测几何补齐。
- `vue-tsc -b` must pass before `vite build` — they run sequentially in `npm run build`
- No `enum` allowed (TypeScript `erasableSyntaxOnly`) — use `as const` objects or union types instead
- Admin auth uses in-memory `Map` for tokens — tokens lost on server restart
- Login has rate limiting: 8 attempts per 15-minute window per IP
- File writes use atomic pattern: write to `.tmp` then `move()` with per-file write locks
- Image uploads go to `public/uploads/YYYY/MM/`, 10MB limit

> 上述坑的实测数据、以及已下线功能（`MobileWarningDialog`、`manualChunks`、编年史旧范式、音效）的注记见 `docs/rationale-and-history.md`。

## Architecture

**Frontend** (`src/`): Vue 3 SPA, no SSR. Path alias `@` → `src/`.
**Backend** (`server/index.ts`): Single-file Express API. All data as JSON (`data/`) + Markdown (`content/`). No database.

API proxy: Vite dev server forwards `/api`、`/media-cache`、`/rss.xml`、`/sitemap.xml`、`/robots.txt` → `http://localhost:4000`（与生产一致，详见 `## Key gotchas` 的 Linux/WSL 一节）。

### Homepage Structure（全屏轨道 + 弦上中枢）

首页是**整屏轨道切换**，不是左右分栏，也**没有黑胶唱片**（旧文档写的「左栏 35% 黑胶」自 v5 起已下线：`src/views/HomeView.vue` 与 `src/styles/*.css` 中 `vinyl` 零命中）：

- **`.home-layout`**：`100dvh` + `overflow: hidden`，承载全部层
- **`.scroll-container`**：`position: absolute; right: 0; width: 86%`，`overflow-y: scroll`，`z-index: 10`。5 个 `.snap-section` 轨道顺序排列，末尾追加 `dummy-loop-section` 提供回弹空间。**这是页面唯一的滚动体**，`document` 本身不滚动（实测 `scrollHeight === innerHeight`），所以 `window.scrollTo` 无效、切轨要靠滚轮事件
- **`KineticString`**：`position: fixed; left: 8%` 的 1px 弦线 + 弦上「中枢」（`hub__dot` / `hub__text` / `hub__index`）。中枢挂在 8% 处向右伸出，**会压到 86% 内容列的左缘**——这是既有构图而非遮挡 bug，但要保证它压在面板上时仍可读
- **`.aurora-bg`**：三个色球 + 每轨一层 `track-color-layer`，位置由 `useAuroraScroll` 追赶写入
- **Flying title**：离开轨道 0 时 Hero 标题 FLIP 飞到顶栏位置
- **`FloatingNavPod`**：右下角快捷舱，键盘可达；首页也支持 PageDown/PageUp/Home/End 切轨，方向键留给内容阅读
- **滚动驱动**：`useLenis`（lerp 0.08）+ `useKineticScroll`（监听原生 scrollTop，驱动离散吸附、触摸手势、hash 同步）
- **无限循环**：底部克隆 Hero 轨道，触底 `lenis.scrollTo(0)` 物理回弹
- **hash 深链接**：`#welcome/#profile/#blog/#friends/#chronicle` 均可用；首次进入按 hash 恢复，同文档 hash 与浏览器历史变更也会调用既有切轨逻辑

> **零引用组件已删除**：`KaomojiPop.vue`、`TrackIndicator.vue`、`ProfileSidebar.vue` 与 `DEGREES_PER_TRACK` 已移除；改首页时不要再按旧黑胶范式理解现状。

关键文件：
- `src/views/HomeView.vue` — 轨道编排、滚轮劫持、触摸手势、开屏彩排
- `src/composables/useLenis.ts` — Lenis 滚动物理引擎封装（生命周期 + rAF + 原生滚动）
- `src/composables/useKineticScroll.ts` — 离散轨道吸附、触摸手势、hash 同步
- `src/components/home/KineticString.vue` — 弦线 + 左侧轨道中枢（文字/序号/指示点）
- `src/components/home/HeroSection.vue` — 轨道 0：标题、时段问候、CTA、侧栏签名（仅当前轨播放）
- `src/composables/useFocusMode.ts` — 博客聚焦模式（3s 悬停触发）
- `src/composables/useDraft.ts` — 编辑器草稿自动保存（localStorage, 15s debounce）
- `src/composables/useSpotlight.ts` — 鼠标跟随聚光灯
- `src/composables/useAnimationObserver.ts` — IntersectionObserver 动画触发（视口外暂停 CSS 动画）
- `src/data/tracks.ts` — 轨道配置（slug、颜文字、颜色）
- `src/components/home/GithubHeatmap.vue` — GitHub 贡献热力图（实时同步）
- `src/components/home/SteamBento.vue` — Steam 状态舱
- `src/components/home/SplashScreen.vue` — 开屏动画
- `src/components/home/FloatingNavPod.vue` — 灵动快捷舱
- `src/components/admin/RichEditor.vue` — Tiptap 富文本编辑器
- `src/components/common/CustomCursor.vue` — 自定义光标（状态判定与形变数学在 `src/utils/cursorInteraction.ts`）
- `src/views/TimelineView.vue` — Git-Branch 编年史（版本卡 + 年份分组 + 筛选 + 渐进展示）
- `src/components/chronicle/ClassicTimelineBoard.vue` — 编年史版本卡列表（筛选/分面/年份标尺/载入更早版本）
- `src/components/chronicle/ReleaseDetail.vue` — 版本详情（提交明细 + 类型分布 + ←/→ 版本切换）
- `src/components/blog/ArticleLightbox.vue` — 正文图片放大层
- `src/services/articleContent.ts` — 正文 DOM 后处理（标题锚点 / 图片 figure / 表格滚动容器 / 首字下沉）
- `src/utils/routeScrollMemory.ts` — 跨路由滚动位置记忆（纯函数）
- `src/utils/chronicle.ts` — 编年史提交类型色板 + 年份分组/筛选/分面/渐进窗口（纯函数）
- `src/utils/articleSlug.ts` — 正文标题锚点 slug（保留 CJK）+ 去重（纯函数）
- `src/utils/codeSnippets.ts` — 代码块源码寄存表（DOM 里只留短 id）

> 编年史旧范式（`ArchiveCover.vue` / `ScoreTimeline.vue` / `TimelineEventCard.vue` / `TimelineEventDetail.vue`，以及 `utils/timeline.ts`、`utils/timelineView.ts` 里的月份模型）自 v5.13 起已不在产物链路上，仅由 `tests/timelineView.test.ts` 覆盖；改动编年史时不要参照它们。

### Routing

- `/` — 首页（5 个整屏轨道）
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

- **共享导语顶栏**：公开首页五轨、博客和编年史共用 `TopbarMessage.vue`。默认显示当前导语；点击主句切到原 `config.siteTitle` 欢迎标语，并停止可选轮播；星号按钮开启轮播后按导语 8 秒 / 欢迎 5 秒切换。诗句分镜独立每 15 秒重播，位置小字不重播，定时动作不触发重复朗读播报。鼠标悬停、两个按钮任一获键盘焦点、标签页后台、切页中、页面内容未就绪、轨道未到位与手动沉浸时暂停定时调度；减少动态效果禁用定时重播。空导语显示欢迎标语并禁用切换与轮播。视图经 `stores/topbar.ts` 发布当前轨道、实际文章标题或版本号及加载/错误/到位状态，`utils/topbarMessage.ts` 复用现有文案和数据，顶栏不另请求内容。主题与音乐保留，手机隐藏原顶栏专注按钮；手动沉浸时顶栏 frame 为 `inert`。后台/登录沿用既有导航。`design-compare/topbar-poems.html` 的切换/轮播操作复用正式控件，识别正式顶栏后隐藏原版对照按钮。完整外观与几何规则见 `DESIGN_SYSTEM.md` 的「共享导语顶栏」与「共享顶栏诗行分镜」。
- **Steam 集成**：`SteamBento` 组件展示实时 Steam 状态，`/api/steam-status` 后端接口
- **音乐系统**：顶栏每日推荐胶囊（网易云音乐，北京时间 06:00 定时快照）+ 常驻迷你黑胶甲板播放器（队列抽屉），网易主声源 + B 站回退声源；歌单元数据来自自托管的 [NeteaseCloudMusicApiEnhanced](https://github.com/NeteaseCloudMusicApiEnhanced/api-enhanced) 服务（默认每日推荐 `/recommend/songs`，配置 `playlistId` 后改为固定歌单 `/playlist/track/all`），适配器/能力门禁/每日快照由 `server/music/` 提供
- **Tiptap 富文本编辑器**：管理后台使用 Tiptap 3 编辑博客内容，支持所见即所得 + Slash 命令菜单 + Callout 自定义节点
- **Mermaid 图表 + KaTeX 公式**：博客 Markdown 渲染支持 Mermaid 图表和 KaTeX 数学公式，两者均按需动态加载（检测到图表/公式标记才 import，不阻塞首屏）
- **自定义光标 + 聚光灯**：`CustomCursor` 全局自定义光标（rAF 合并 + translate3d 直接写 DOM，绕过 Vue 响应式），`useSpotlight` 鼠标跟随聚光灯效果。点击特效分四类语义（见 `utils/cursorInteraction.ts`）：`action` 真实控件 / `surface` 聚光卡片 / `blank` **空点击**（虚线圈缓慢散开，最轻）/ `text` 正文（光标条脉冲）；另有速度方向形变、长按蓄力环、双击补拍、空闲呼吸、文本拖选透镜、滚动收拢。`data-cursor-label="…"` 可让任意元素在光标环上带文字
- **跨界面滚动位置记忆**：`router.beforeEach` 记录离开时的 `scrollY`，`scrollBehavior` 在无 `savedPosition` 时恢复（`utils/routeScrollMemory.ts`）。同 path 的 query 变化（`/timeline ⇄ /timeline?release=`）无法自动推导，由视图调用 `primeRouteScroll(fullPath, y)` 显式登记；渐进渲染的列表需配合"重试到文档够高"再落位
- **博客正文交互**：`ArticleLightbox` 图片放大层（点击/Esc/空点击关闭）、语义化标题锚点（`#` 深链，slug 保留中文）、任务列表 checkbox、表格窄屏滚动容器、首字下沉；正文交互统一走 `<article>` 上的一次事件委托
- **草稿自动保存**：`useDraft` 在编辑器输入时自动保存草稿到 localStorage（15s 防抖）
- **聚焦模式**：`useFocusMode` 在博客阅读区悬停 3s 后进入聚焦模式
- **SEO 与分享卡片**：站点级静态 meta 在 `index.html`；`/blog/:slug` 由 Express 兜底按文章注入 title / description / og:* / twitter:* / canonical（`server/index.ts` 的 `injectPostMeta`），curl、微信、Twitter 等不执行 JS 的抓取器能直接读到**本文标题与摘要**；`/rss.xml`（优先 summary，缺省截正文 200 字）、`/sitemap.xml`（loc + lastmod + priority）、`/robots.txt` 同在服务端。**已知限制（2026-09-22 已决策：不补）**：正文首段不静态渲染，禁 JS 打开只见标题与摘要，正文内容需执行 JS 才有——prerender 经评估维持不做，别再当未决项提起，也别试图补半套。

## Dark mode

Two selectors work together — don't use only one:
- `data-theme="dark"` on `<html>` — used by custom CSS in `src/styles/`
- `.dark-theme` class on `<html>` — PrimeVue's `darkModeSelector` config

PrimeVue components respond to `.dark-theme`. Custom components should use `[data-theme="dark"]`.

**防首屏白闪**：`index.html` 里有一段内联的预绘制脚本，在样式表之前按「显式选择优先、否则跟随系统」先落一遍 `data-theme` / `.dark-theme` / `color-scheme` / `data-period`。它复刻了 `stores/theme.ts` 的 `applyTheme` 判定——**改那边的规则时同步这段脚本**，否则深色模式开页会先闪一帧浅色。

## Data files

| File | Purpose | Gitignored? |
|---|---|---|
| `data/config.json` | Site config, hero text, backgrounds | No |
| `data/profile.json` | Profile, contacts, friend links | No |
| `data/posts.json` | Blog post metadata array | No |
| `data/timeline.json` | Timeline events (frontend reads `/api/timeline` at runtime; **not** bundled) | No |
| `data/admin.json` | Admin credentials (scrypt-hashed) | **Yes** |
| `data/steam.json` | Steam API key & Steam ID config | **Yes** |
| `data/ncm-api.json` | 自托管 api-enhanced 服务配置（`baseUrl`/`cookie`/`playlistId`，音乐歌单来源）；模板见 `data/ncm-api.example.json` | **Yes** |
| `data/music-capability.json` | 网易云可播能力门禁快照（`npm run music:capability` 校验） | No |
| `data/analytics/*.json` | Visitor analytics runtime data | **Yes** |
| `content/*.md` | Blog post bodies | No |

First run requires `data/admin.json` or env vars `ADMIN_USERNAME`/`ADMIN_PASSWORD`. Passwords are stored as scrypt hashes (`salt:hash`), not plaintext.

## Backend environment variables

- `SITE_URL` — public site URL (default `http://localhost:5173`)
- `CORS_ORIGIN` — comma-separated allowed origins；未配置时公共 API 保持开放，配置后按来源列表校验并支持预检，无 Origin 的服务端请求仍可用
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
- Theme modes: light / dark / auto（**auto = 跟随系统外观 `prefers-color-scheme`，系统一改实时跟着改**；北京时间的时段只留给氛围 `data-period` / `data-deep-night`，不参与明暗判定）
- UI: PrimeVue 5 Aura theme (`@primeuix/themes` 3) + custom Modern UI components (`src/components/ui/`)
- **PrimeVue 5 是商业许可（2026-09 从 4.5.5 升上来）**：Community 档的 key 放 `.env.local` 的 `VITE_PRIMEUI_LICENSE`（模板 `.env.example`），由 `src/main.ts` 传给 `app.use(PrimeVue, { license })`。key 缺失/过期时 PrimeVue 会 `console.warn("[PrimeUI] …")` 并在页面右下角注入「Invalid PrimeUI License」红色横幅（closed shadow root、`id="p-license-host"`、`pointer-events:none`——**页面 CSS 够不到它，别试图用样式藏**）。Community 档有 30 天宽限期，需按年确认续期。
- **v5 组件改名（改后台时最容易踩）**：`InputSwitch`→`ToggleSwitch`；`TabView`→`Tabs`+`TabList`+`Tab`+`TabPanels`+`TabPanel`（页签标题从 `TabPanel header` 挪进 `TabList` 里的 `Tab`，`:active-index`→`:value`、`@update:active-index`→`@update:value`）；`Chips`/`InputChips`→`InputTags`（`separator`→`delimiter`，注意 `allowDuplicate` 默认由 true 变 false）；`Password` 已 `@deprecated since v5`（仍可用，替代品 `InputPassword`）。对应类名：`p-tabview*`→`p-tabs`/`p-tablist`/`p-tablist-active-bar`/`p-tab`/`p-tabpanel*`，`p-inputswitch*`→`p-toggleswitch*`。
- **Toast 用 v5 默认的叠放形态**：v5 给 Toast 加了 `mode`，默认 `stacked`（最新一条完整、旧的从后面露边），`limit` 默认 3。这是有意采用的新设计，不要"顺手改回"竖排；真要竖排加 `mode="expanded"`。
- **不要用 `typescript@7`**：`vue-tsc` 读的是 `typescript/lib/tsc`，而 TS 7 的 `exports` 只暴露 `.` 和 `./unstable/*`，一升就是 `ERR_PACKAGE_PATH_NOT_EXPORTED`（`npm run build` 直接挂）。要 TS7 的 tsgo 引擎只能把 `typescript` 覆盖成 `typescript-native-bridge`（官方推荐路径，实测 `vue-tsc` 可用）。
- Icons: Lucide (`@lucide/vue`) — sole icon system, primeicons 已移除
- Animations: CSS Animations + `motion` (WAAPI, no GSAP)
- Mobile breakpoint: 768px
- **移动端不做毛玻璃**：`main.css` 的「移动端 GPU 预算层」在小屏统一关掉全站 `backdrop-filter`、关掉整屏 `mix-blend-mode`，并把常驻 `will-change` 收敛。玻璃改用高不透明度表面等效表达——不是降级设计，是换一种更便宜的画法；桌面端维持毛玻璃。
- **边缘渐隐（"内容溶解"）**：顶栏溶解层 `.scene-shell__scrim`（仅公共场景）使用 `backdrop-filter` 与同向 mask。列表/编年史保持 `default` 档 100px / blur 10px；博客详情沿用 `deep` 标记但以阅读清晰为先：桌面总高 84px、移动总高 `70px + env(safe-area-inset-top)`，仅越过顶栏下沿 8px，blur 4px、底色透明度 0.28，横向只盖正文列。文章导航自身使用 0.96 不透明度表面与短阴影；手动沉浸时同时移除文章顶部溶解层。标题 `scroll-margin-top` 与目录跳转共用 `--article-topbar-clearance`（桌面 88px、移动 74px + 安全区），目录另实测顶栏下沿留 12px。移动端继续由 GPU 预算层关闭模糊。横向滚动条带仍用 `--edge-fade-x` 系列 mask（纯合成器）。历史合成成本见 `docs/rationale-and-history.md`。
- **清晰感 = 安静底 + 明确表面**：公共页背景的径向色斑压到近乎只剩色温，内容卡片改用高不透明度表面，正文颜色向主色收敛。半透明卡片叠在高饱和底色上正是"发糊"的根因。
- Easing curves: 3 standard curves in `design-tokens.css` (`--ease-out-expo`, `--ease-spring`, `--ease-standard`)
- Full design spec: `DESIGN_SYSTEM.md`
- **开屏动效**：`SplashScreen.vue` 的入场节奏由脚本顶部的 `TITLE_CHAR_STAGGER_MS` / `SUBTITLE_CHAR_STAGGER_MS` / `TITLE_START_MS` / `SUBTITLE_START_MS` 集中驱动，CSS 只消费 `--char-delay`；`LAST_ELEMENT_SETTLE_MS + READ_HOLD_MS` 决定自动退场时刻。改文案长度不需要动 CSS。文案里的「琴弦」二字与标题下的弦线共用一个拨弦时刻（`splash-string-pluck`），触屏下逐字模糊自动置零。
- **可视化样式图谱**：`docs/style-atlas.html` —— 单文件、离线可开，把溶解层 / 边缘渐隐 / 表面清晰度 / 点击语言 / 移动端预算逐项做成「live 演示 + 符号剖面」。改动上述令牌时同步该文件 `:root` 里的镜像变量。

## Build optimization

`vite.config.ts` contains production build optimizations:

- **No manual chunks**: chunking is delegated to Vite 8 / Rolldown's automatic splitting along dynamic `import()` boundaries. **不要手写 `manualChunks`**——那会让首页急切下载 Mermaid / Markdown / Tiptap。
- **KaTeX dynamic import**: `katex` and `@traptitech/markdown-it-katex` are loaded via dynamic import in `src/services/markdownRenderer.ts` only when math delimiters (`$...$`) are detected; hljs core + language packs and Mermaid follow the same on-demand pattern, so none of them load on the homepage.
- **Brotli/Gzip pre-compression**: `vite-plugin-compression2` generates `.br` + `.gz` files at build time.
- **Console stripping**: Production builds use Terser (`minify: 'terser'`) with `drop_console` + `drop_debugger`. Dev uses Oxc (`minify: 'oxc'`).

## Performance optimizations

- **content-visibility: auto**: Applied to `.snap-section`, `.blog-card` with `contain-intrinsic-size: auto <height>`. Browser skips Layout/Paint/Composite for offscreen elements.
- **content-visibility is NOT used on `.blog-detail__article`**: skipped-content geometry is an estimate, which broke TOC jump targets/active-section highlight and caused mobile scroll jank on long posts. Article perf relies on `v-memo` + lazy images instead.
- **v-memo**: `BlogDetailView` article content uses `v-memo="[renderedContent]"` to skip vnode diff when content hasn't changed (scroll, focus mode, etc.).
- **CustomCursor rAF**: Mouse coordinates stored in plain variables (not Vue refs), position applied via `requestAnimationFrame` + `translate3d` direct DOM write. State ref only updated when value changes. 点击涟漪是**预建节点池**（5 槽位轮转）+ WAAPI 合成器动画，点击路径零 DOM 增删；静止 45 帧后循环自停。
- **代码块源码寄存**: 复制按钮只带 `data-code-id`（内容哈希，≤8 字符），源码存在 `utils/codeSnippets.ts` 的内存表里。**不要把源码写进 DOM 属性**——同一段代码会在 DOM 里出现两次且体积膨胀（实测数据见 `docs/rationale-and-history.md`）。
- **编年史渐进渲染**: 140+ 版本卡首屏只渲染 12 张（`CHRONICLE_INITIAL_WINDOW`），每次追加 18 张，其余交给筛选与年份分组——一次性进 DOM 会让首屏解析与滚动显现级联全部变重。
- **CSS layer**: `cssLayer.order` is `'primevue'` (Tailwind was never installed; primeflex removed).
