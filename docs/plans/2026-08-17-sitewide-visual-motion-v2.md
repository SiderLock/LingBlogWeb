# 全站视觉语言与动效系统 V2 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将现有 Vue 3 + Express 文件型 CMS 主页升级为统一的“B 联动 + A 克制”全站体验：持久化场景壳层、KineticString 双岛顶栏、A1+A2 首页排布、月度琴谱编年史、可编辑页面文案与社交链接，并在保留既有内容和动效语言的基础上收紧生命周期与性能。

**Architecture:** 在 `App.vue` 外层建立不会随 `RouterView` 卸载的 `SceneShell`，由路由元信息决定 `home/public/admin/auth` 四种场景模式；`SiteTopBar` 只负责几何与模式展示，`SceneTransitionCoordinator` 负责守卫、交换点、取消和恢复。展示文案、社交链接和编年史都先经过纯数据适配器再进入组件，后台仍复用现有 JSON API 与原子写入，不引入数据库。

**Tech Stack:** Vue 3 Composition API、TypeScript strict、Vue Router 5、Pinia、Motion/WAAPI、Lenis、PrimeVue 4、Tiptap 3、Express、JSON/Markdown 文件存储、Lucide。

---

## 实施约束与工作区规则

- 工作目录固定为 `E:\个人主页\网页`；开始每个阶段前先运行 `git status --short`，不得覆盖用户已有的 `MOBILE_OPTIMIZATION.md`、`data/posts.json`、`data/profile.json`、`.omo/`、`.superpowers/` 或其它未跟踪文件。
- 只对本阶段涉及的文件执行 `git add -- <paths>`，每个阶段完成后提交一次；不使用 `git add .`、`git reset --hard` 或覆盖式迁移脚本。
- 遵循 `AGENTS.md` 的现有接口和设计令牌。若需要新增 API，先检查 `server/index.js` 的现有鉴权、原子写入和错误格式，再复用同一协议。
- 当前项目没有第三方测试框架；纯数据适配器使用 Node 24 内置 `node:test`，不增加依赖。每个纯函数先写失败测试，再运行 `node --experimental-strip-types --test tests/<name>.test.ts` 观察 RED，完成实现后重新运行确认 GREEN；其余 UI/动效以 `npx vue-tsc -b`、必要时直接运行 Vite CLI、开发服务器页面验证和脚本化数据检查作为证据。
- 每个阶段结束时记录：改动文件、验证命令、预期结果、未覆盖风险；失败时修复后再提交。

## 阶段 1：建立数据契约、设计令牌与纯适配器

### Task 1: 扩展类型契约并消除 Timeline 类型缺口

**Files:**
- Modify: `src/types/models.ts`
- Modify: `src/env.d.ts`（仅当 JSON 模块类型需要补充）
- Test/verify: `npx vue-tsc -b`

**Step 1: 更新类型定义**

- 为 `SiteConfig` 增加可选 `pageCopy?: PageCopyConfig`。
- 新增 `PageCopyConfig`、`PageCopySection` 和字段长度约束所需的类型；必填/可选状态由校验器处理，不把空字符串误当成缺失。
- 将 `TimelineEvent.type` 扩展为 `milestone | feature | update | launch | optimization | fix | refactor | perf`，并保留未知值在运行时归一为 `update`。
- 将 `ContactLink.icon` 的注释改为 Lucide 白名单名称；保留 `ProfileInfo.socials?` 作为只读旧数据兼容输入，新的写入路径以 `contacts` 为唯一来源。

**Step 2: 检查现有调用点**

运行：`rg -n "TimelineEvent|socials|pageCopy" src server`

预期：所有需要收窄的 `type` 分支被列出；不要在这个步骤修改数据文件。

**Step 3: 类型检查**

运行：`npx vue-tsc -b`

预期：PASS；如果出现现有组件对类型联合的穷举错误，在对应组件增加安全回退而不是使用 `any`。

**Step 4: Commit**

```bash
git add -- src/types/models.ts src/env.d.ts
git commit -m "feat: define v2 content and timeline contracts"
```

### Task 2: 添加页面文案默认值、深层合并与校验器

**Files:**
- Create: `src/data/pageCopy.ts`
- Create: `src/utils/pageCopy.ts`
- Modify: `src/stores/app.ts`
- Modify: `src/services/api.ts`
- Test: `tests/pageCopy.test.ts`
- Test/verify: `node --experimental-strip-types --test tests/pageCopy.test.ts`; `npx vue-tsc -b`

**Step 1: 定义默认文案**

在 `src/data/pageCopy.ts` 导出 `DEFAULT_PAGE_COPY`，覆盖关于我、博客、友链、编年史的 eyebrow/title/intro/supporting/status/open/score 字段。默认值必须对应现有页面内容，不能把功能性按钮文案放入配置。

**Step 2: 实现读取和校验辅助函数**

在 `src/utils/pageCopy.ts` 实现：

- `mergePageCopy(input?: PageCopyConfig): ResolvedPageCopy`：只为 `undefined` 或缺失字段补默认值，显式 `''` 保持为空。
- `validatePageCopy(input): Record<string, string>`：客户端与服务端采用同一长度规则；eyebrow/status/openLabel ≤40，title ≤120 且最多 2 个换行，intro/supportingText ≤500，highlightText ≤80 且不换行；必填展示字段拒绝纯空白。
- `highlightText(text, needle)`：只做第一次精确子串拆分，不匹配时返回普通文本片段。

**Step 3: 将解析后的文案挂到 Pinia**

在 `src/stores/app.ts` 增加 `resolvedPageCopy` getter；`bootstrap`、`refreshConfig`、`saveConfig` 后都通过同一合并函数读取，避免不同页面各自兜底。

**Step 4: 保持 API 类型安全**

在 `src/services/api.ts` 只复用已有 `/config` GET/PUT，不新增接口；将 `SiteConfig` 的新增字段纳入请求类型。

**Step 5: 检查纯函数边界**

运行：`node --experimental-strip-types --test tests/pageCopy.test.ts`

预期：先在实现前因模块不存在而 FAIL；实现后 PASS。

再运行：`npx vue-tsc -b`

预期：PASS；手动用浏览器控制台或临时 node 脚本验证缺失、显式空字符串、超长标题和高亮未命中四种输入。

**Step 6: Commit**

```bash
git add -- src/data/pageCopy.ts src/utils/pageCopy.ts src/stores/app.ts src/services/api.ts
git commit -m "feat: add page copy defaults and validation"
```

### Task 3: 统一社交链接兼容与 URL 安全适配

**Files:**
- Create: `src/utils/contactLinks.ts`
- Test: `tests/contactLinks.test.ts`
- Modify: `src/types/models.ts`
- Modify: `src/components/common/AppIcon.vue`
- Test/verify: `node --experimental-strip-types --test tests/contactLinks.test.ts`; `npx vue-tsc -b`

**Step 1: 实现旧数据归并**

在 `src/utils/contactLinks.ts` 实现 `resolveContactLinks(profile)`：先保留 `contacts` 原顺序，再追加 `socials` 中尚未出现的项目；优先按规范化 URL 去重，无有效 URL 时按不区分大小写的 `label + icon` 去重。读取过程不写文件。

**Step 2: 实现 PrimeIcons 到 Lucide 映射**

固定映射：`pi-github -> github`、`pi-video -> message-circle`、`pi-comments -> message-circle`、`pi-comment -> message-circle`、`pi-envelope -> mail`、`pi-steam -> gamepad-2`；未知图标回退 `external-link`，不丢 URL。

**Step 3: 实现 URL 校验与链接属性**

- 允许 `http:`、`https:`、`mailto:`；拒绝 `javascript:`、空协议和控制字符。
- 导出 `getExternalLinkAttrs(url)`，http/https 返回 `_blank` + `noopener noreferrer`，mailto 使用原生行为。
- 导出 `normalizeContactLink`，供后台保存前和前台渲染前复用。

**Step 4: 扩展 AppIcon 白名单**

确认上述 Lucide 名称都被 `AppIcon.vue` 支持；只为确实使用到的图标补映射，不开放任意 CSS class。

**Step 5: 验证**

运行：`node --experimental-strip-types --test tests/contactLinks.test.ts`

预期：先验证旧 `contacts + socials` 归并、PrimeIcons 映射、URL 协议拒绝测试为 RED；实现后 PASS。

再运行：`npx vue-tsc -b`

预期：PASS；用当前 `data/profile.json` 验证 GitHub/Bilibili/微博/QQ/Email/Steam 都能被归并且无重复。

**Step 6: Commit**

```bash
git add -- src/utils/contactLinks.ts src/types/models.ts src/components/common/AppIcon.vue
git commit -m "feat: normalize profile contact links safely"
```

## 阶段 2：持久化场景壳层、背景与转场协调器

### Task 4: 创建统一动效生命周期与场景状态

**Files:**
- Create: `src/composables/useMotionLifecycle.ts`
- Create: `src/stores/scene.ts`
- Modify: `src/types/models.ts`
- Test/verify: `npx vue-tsc -b`

**Step 1: 定义场景状态**

在 `src/stores/scene.ts` 建立 `SceneMode = 'home' | 'public' | 'admin' | 'auth'`，以及 `transitionPhase = 'idle' | 'exiting' | 'swapping' | 'entering' | 'settling'`；状态包含 from/to 模式、路由目标、generation、是否文档可见和 reduced motion。

**Step 2: 实现 `useMotionLifecycle`**

提供 `reducedMotion`、`documentVisible`、`start()`、`stop()`、`registerCleanup()`；监听 `visibilitychange` 和 `prefers-reduced-motion`，在 stop/unmount 时清理所有 timer、rAF、observer、WAAPI control 和自定义回调。不能在静止状态维持 rAF。

**Step 3: 验证销毁路径**

运行：`npx vue-tsc -b`

预期：PASS；在浏览器切换标签页、启用 reduced motion 并返回页面，状态不会重复注册监听。

**Step 4: Commit**

```bash
git add -- src/composables/useMotionLifecycle.ts src/stores/scene.ts src/types/models.ts
git commit -m "feat: add shared motion lifecycle and scene state"
```

### Task 5: 创建持久化 SceneShell 和暖色背景层

**Files:**
- Create: `src/components/layout/SceneShell.vue`
- Create: `src/components/layout/SceneBackground.vue`
- Modify: `src/App.vue`
- Modify: `src/components/layout/PageLayout.vue`
- Modify: `src/styles/design-tokens.css`
- Modify: `src/styles/main.css`
- Modify: `src/style.css`
- Test/verify: `npx vue-tsc -b`

**Step 1: 建立壳层 DOM**

`SceneShell` 固定渲染背景、顶栏插槽、RouterView 内容插槽和全局 overlays；路由页面替换时壳层不卸载。根据 route meta 选择 home/public/admin/auth，auth 不渲染顶栏。

**Step 2: 统一背景材质**

`SceneBackground` 只使用 CSS 渐变、噪点和低频 opacity/transform 过渡；不使用常驻高频 JS rAF。亮色保持日照金山金/粉/紫，暗色使用深棕暖黑、低亮金色和极弱粉紫。

**Step 3: 更新令牌**

在 `design-tokens.css` 增加场景、双岛、琴弦、衬线标题、玻璃层级、移动端安全区和 reduced-motion 令牌；保留现有 PrimeVue/液态玻璃 token 名称，避免孤立样式。

**Step 4: 接入 App**

把 `App.vue` 的 RouterView、页面 transition、CustomCursor、MobileWarningDialog、Toast、ConfirmDialog 和 SVG 滤镜移入 SceneShell 的稳定层；RouterView 只负责内容节点。

**Step 5: 清理 PageLayout 重复顶栏**

`PageLayout` 保留内容容器和标题插槽，不再直接实例化 `SiteTopBar`；通过 SceneShell 提供公共页顶栏。

**Step 6: 验证**

运行：`npx vue-tsc -b`

预期：PASS；访问 `/`、`/blog`、`/timeline`、`/admin-guanli/login` 时背景持续存在，登录页无顶栏。

**Step 7: Commit**

```bash
git add -- src/components/layout/SceneShell.vue src/components/layout/SceneBackground.vue src/App.vue src/components/layout/PageLayout.vue src/styles/design-tokens.css src/styles/main.css src/style.css
git commit -m "feat: add persistent scene shell and ambient background"
```

### Task 6: 实现统一路由转场协调器

**Files:**
- Create: `src/composables/useSceneTransition.ts`
- Modify: `src/router/index.ts`
- Modify: `src/App.vue`
- Modify: `src/composables/useViewTransition.ts`
- Modify: `src/styles/main.css`
- Test/verify: `npx vue-tsc -b`

**Step 1: 实现协调器状态机**

在 `useSceneTransition.ts` 注册 router 全局守卫和 `afterEach`：

- 首页与公共页在 0–100ms 拨弦、100–360ms 收弦，360ms 才提交 RouterView，180–520ms 玻璃融合，520–620ms settle。
- 公共页互跳 80ms 交换点、160ms 淡换；后台内部 120ms 淡换；auth 不播放装饰。
- 交换点前的新导航替换待提交目标；交换点后的新导航取消 WAAPI/timer 并从当前稳定模式重新开始；浏览器后退/前进不新增 history。
- router 拒绝/异常时回到 fromMode 和 `idle`；所有异步回调验证 generation。
- reduced motion、文档不可见、首屏直达时立即提交并归一到 `idle`。

**Step 2: 保留博客封面 View Transition**

将现有 `useViewTransition` 的 cover transition 与场景导航分开：封面形变仍使用浏览器 View Transition，普通页面路由交给 SceneTransitionCoordinator；保留浏览器不支持、reduced motion、文档隐藏三层降级。

**Step 3: 更新路由 meta**

在 `src/router/index.ts` 为 Home、BlogList、BlogDetail、Timeline、NotFound 设置 `scene: 'home' | 'public'`，为后台控制台/编辑器/分析设置 `scene: 'admin'`，登录设置 `scene: 'auth'`；将现有鉴权和后台主题恢复逻辑合并到同一守卫链，避免互相覆盖。

**Step 4: 验证**

运行：`npx vue-tsc -b`

预期：PASS；手动快速点击首页→博客→编年史→返回、浏览器后退、目标不存在/守卫失败，最终 `transitionPhase` 均为 `idle`，没有重复顶栏。

**Step 5: Commit**

```bash
git add -- src/composables/useSceneTransition.ts src/router/index.ts src/App.vue src/composables/useViewTransition.ts src/styles/main.css
git commit -m "feat: coordinate persistent scene route transitions"
```

## 阶段 3：首页五轨、双岛顶栏与关于我链接

### Task 7: 重做 SiteTopBar 的三种实际模式

**Files:**
- Modify: `src/components/layout/SiteTopBar.vue`
- Modify: `src/components/common/ThemeToggle.vue`
- Modify: `src/components/common/FocusModeToggle.vue`
- Modify: `src/components/home/SteamBento.vue`
- Create: `src/components/layout/AdminTopBar.vue`（若共用单文件会导致模式分支过大，则拆出此组件）
- Modify: `src/styles/design-tokens.css`
- Modify: `src/styles/main.css`
- Test/verify: `npx vue-tsc -b`

**Step 1: 固定顶栏结构**

- home：左/右双岛，静态宽度比例约 50/18/32；右岛只承载真实 Steam、focus、sound、theme 控件，连接段为克制琴桥。
- public：去掉桥引线，双岛融合为居中单岛。
- admin：显示内容/编辑工作台导航；编辑器显示返回、面包屑、标题、自动保存、取消、保存；分析页显示返回、状态、刷新；不展示首页控制项。
- auth：不渲染顶栏。

**Step 2: 控制尺寸和动效**

顶栏高度 48–50px、顶部偏移 12px、不增加第二行；使用统一交换点和 `data-scene-mode`，所有 sheen 仅在进入、hover、route 或明确交互时触发。

**Step 3: 可访问性**

为双岛控件提供真实 aria-label、focus-visible、最小触控尺寸；Steam/Focus/Sound/Theme 不用装饰性按钮冒充功能。

**Step 4: 验证**

运行：`npx vue-tsc -b`

预期：PASS；桌面和 768px 以下视口都不出现顶栏第二行或后台首页导航误用。

**Step 5: Commit**

```bash
git add -- src/components/layout/SiteTopBar.vue src/components/layout/AdminTopBar.vue src/components/common/ThemeToggle.vue src/components/common/FocusModeToggle.vue src/components/home/SteamBento.vue src/styles/design-tokens.css src/styles/main.css
git commit -m "feat: redesign scene-aware top bars"
```

### Task 8: 重排 HomeView 的 A1+A2 五轨内容

**Files:**
- Modify: `src/views/HomeView.vue`
- Modify: `src/components/home/ProfileBanner.vue`
- Modify: `src/components/home/HomeHighlights.vue`
- Modify: `src/components/home/BlogPreviewPanel.vue`
- Modify: `src/components/home/FriendCapsule.vue`
- Modify: `src/components/home/HeroSection.vue`
- Modify: `src/components/home/FloatingNavPod.vue`
- Modify: `src/components/home/KineticString.vue`
- Modify: `src/data/tracks.ts`
- Create: `src/composables/useKineticScroll.ts`
- Delete/rename only after all callers migrate: `src/composables/useVinylScroll.ts`
- Modify: `src/styles/main.css`
- Test/verify: `npx vue-tsc -b`

**Step 1: 迁移旧黑胶命名**

复制并重命名 `useVinylScroll` 为 `useKineticScroll`，同步变量、CSS 自定义属性、注释和调用方；行为保持 Lenis 原生滚动、轨道 hash、回弹和现有平滑曲线。确认无 `vinyl` 调用方后删除旧文件，不保留并行 API。

**Step 2: 保持首页五轨但重排内容**

- Hero：开放式编辑版式，不使用巨大玻璃卡片。
- About：A1 顶部身份带；A2 主叙事偏左、右侧四个兴趣信号、底部 tech strip。
- Blog：65/35 精选文章 + recent stack。
- Friends：轻量网络/关系场，不堆叠卡片。
- Chronicle：档案入口小片段 + 拨开琴弦入口，进入 `/timeline`。

**Step 3: 接入页面文案**

所有展示性 heading/intro/supporting/status/highlight 读取 `appStore.resolvedPageCopy`；功能按钮仍使用代码中的固定文案。

**Step 4: 接入真实社交链接**

`ProfileBanner` 通过 `resolveContactLinks` 渲染 GitHub/Bilibili/Steam 等可点击胶囊，按 `getExternalLinkAttrs` 设置安全属性；桌面换行，移动端单行横向滚动。

**Step 5: 停止空闲动效**

将 spotlight、KineticString、轨道 WAAPI 和 Flying Title 都登记到 `useMotionLifecycle`；元素离开视口、文档隐藏或 reduced motion 时暂停，轨道切换结束后释放控制器。

**Step 6: 验证**

运行：`npx vue-tsc -b`

预期：PASS；手动访问首页五轨，在亮色/暗色、桌面/移动端检查轨道、链接、背景、顶栏和回弹。

**Step 7: Commit**

```bash
git add -- src/views/HomeView.vue src/components/home/ProfileBanner.vue src/components/home/HomeHighlights.vue src/components/home/BlogPreviewPanel.vue src/components/home/FriendCapsule.vue src/components/home/HeroSection.vue src/components/home/FloatingNavPod.vue src/components/home/KineticString.vue src/data/tracks.ts src/composables/useKineticScroll.ts src/composables/useVinylScroll.ts src/styles/main.css
git commit -m "feat: recompose homepage tracks around kinetic strings"
```

## 阶段 4：编年史月度琴谱与独立详情状态

### Task 9: 创建 Timeline 数据适配器

**Files:**
- Create: `src/utils/timeline.ts`
- Modify: `src/types/models.ts`
- Modify: `src/services/api.ts`
- Test/verify: JSON/ID/date/type script check and `npx vue-tsc -b`

**Step 1: 规范化输入**

导出 `normalizeTimelineEvent`：解析 `id/date/title/description/type/icon`，非法日期跳过，未知类型回退 `update`；不改写 `data/timeline.json`。

**Step 2: 生成按月分组**

导出 `groupTimelineByMonth(events)`：按 `YYYY-MM` 生成月份对象，只返回有事件的月份；月份内按日期和 ID 稳定排序；保留事件数、类型密度、最近事件和休止区间信息。不得预设未来年份或每月数量。

**Step 3: 生成导航窗口**

导出 `getMonthWindow(months, activeKey, viewport)`：>=1280 显示 6 个活跃月份，769–1279 显示 5 个，<=768 显示 3 个；窗口变化保持 active month。

**Step 4: 验证真实数据**

运行：`node -e "const d=require('./data/timeline.json'); console.log(d.length, new Set(d.map(x=>String(x.date).slice(0,7))).size)"`

预期：不改变 JSON；适配器能覆盖当前 `feature/fix/optimization/refactor/perf/milestone/update/launch` 类型。

**Step 5: Commit**

```bash
git add -- src/utils/timeline.ts src/types/models.ts src/services/api.ts
git commit -m "feat: derive timeline months from event data"
```

### Task 10: 重做 TimelineView 的入口、拨弦和卡片详情

**Files:**
- Modify: `src/views/TimelineView.vue`
- Create: `src/components/chronicle/ArchiveCover.vue`
- Create: `src/components/chronicle/ScoreTimeline.vue`
- Create: `src/components/chronicle/TimelineEventCard.vue`
- Create: `src/components/chronicle/TimelineEventDetail.vue`
- Modify: `src/components/layout/SiteTopBar.vue`
- Modify: `src/styles/main.css`
- Test/verify: `npx vue-tsc -b`

**Step 1: 实现档案入口**

显示年份、事件总数、最近事件、intro 和明确的“拨开琴弦”按钮；入口只作为 C 风格的少量档案感，不把旧 Git branch 卡片墙原样搬回。

**Step 2: 实现琴弦转换**

点击后同一根琴弦移动为中央 staff line，再展开其余 4 根；琴弦只承载月份、数量、类型色和密度。提供“收弦 / 返回封面”按钮和 Escape 辅助行为；reduced motion 保留状态变化而去掉位移。

**Step 3: 实现月份窗口和休止区间**

桌面显示 5–6 个活跃月份，移动端 3 个；旧月份通过 wheel/drag/左右按钮/年份跳转索引访问；无事件月份不生成空卡片，只显示安静的休止区间。

**Step 4: 实现事件卡片跳转**

点击卡片执行 card lift → staff compress → `router.push({ name: 'Timeline', query: { event: id } })`；同一路由 query 进入独立详情排版，自动定位并展开事件。详情页有前后事件、元数据和返回月份导航。

**Step 5: 实现返回恢复和异常 query**

保存来源月份、卡片焦点和滚动位置；从首页进入后返回恢复，直接深链接关闭回到 `/timeline`；不存在的 ID 移除 query 并提示“该记录不存在或已移动”。

**Step 6: 验证**

运行：`npx vue-tsc -b`

预期：PASS；手动检查 `/timeline`、`/timeline?event=<valid-id>`、无效 ID、Esc、浏览器后退、三档视口、亮暗主题和 reduced motion。

**Step 7: Commit**

```bash
git add -- src/views/TimelineView.vue src/components/chronicle/ArchiveCover.vue src/components/chronicle/ScoreTimeline.vue src/components/chronicle/TimelineEventCard.vue src/components/chronicle/TimelineEventDetail.vue src/components/layout/SiteTopBar.vue src/styles/main.css
git commit -m "feat: build monthly chronicle score and detail flow"
```

## 阶段 5：公共页面、博客正文链接与暗色协调

### Task 11: 统一公共页面壳层和编辑器链接面板

**Files:**
- Modify: `src/views/blog/BlogListView.vue`
- Modify: `src/views/blog/BlogDetailView.vue`
- Modify: `src/views/NotFoundView.vue`
- Modify: `src/components/admin/EditorToolbar.vue`
- Modify: `src/components/admin/EditorBubbleMenu.vue`
- Modify: `src/components/admin/RichEditor.vue`
- Create: `src/components/admin/LinkEditorPopover.vue`
- Create: `src/utils/url.ts`
- Test/verify: `npx vue-tsc -b`

**Step 1: 去除公共页重复顶栏**

BlogList、BlogDetail、Timeline、NotFound 只渲染内容；顶栏由 SceneShell/SiteTopBar 提供。保留 BlogDetail 的 focus、Mermaid 代际取消和长页主题切换逻辑。

**Step 2: 替换 `window.prompt`**

`LinkEditorPopover` 支持插入、编辑、移除、复制 URL，读取当前 selection 的 href，支持 Escape、键盘聚焦和字段错误；调用 Tiptap `setLink/unsetLink`，Markdown 存储格式保持不变。EditorToolbar 与 BubbleMenu 共用该面板，不复制链接逻辑。

**Step 3: 校验链接输入**

`src/utils/url.ts` 复用第 1 阶段协议规则，支持相对站内链接和 http/https/mailto；预览/正文外链统一加 `target="_blank" rel="noopener noreferrer"`，不允许 javascript/data 执行协议。

**Step 4: 调整正文链接样式**

在 BlogDetail 的内容样式中增加清晰的 hover/focus-visible/暗色对比度；为新窗口打开提供可访问文本或 `aria-label`，不改变普通 Markdown 正文结构。

**Step 5: 验证**

运行：`npx vue-tsc -b`

预期：PASS；新建/编辑文章时插入、编辑、移除、刷新后仍能看到普通正文链接；详情页点击外链安全打开，内部链接不被误判为外链。

**Step 6: Commit**

```bash
git add -- src/views/blog/BlogListView.vue src/views/blog/BlogDetailView.vue src/views/NotFoundView.vue src/components/admin/EditorToolbar.vue src/components/admin/EditorBubbleMenu.vue src/components/admin/RichEditor.vue src/components/admin/LinkEditorPopover.vue src/utils/url.ts
git commit -m "feat: add accessible blog link editing and public shell"
```

### Task 12: 消除公共页面空旷并统一暗色响应式样式

**Files:**
- Modify: `src/views/blog/BlogListView.vue`
- Modify: `src/views/blog/BlogDetailView.vue`
- Modify: `src/components/home/BlogPreviewPanel.vue`
- Modify: `src/components/home/HomeHighlights.vue`
- Modify: `src/components/home/FriendCapsule.vue`
- Modify: `src/styles/design-tokens.css`
- Modify: `src/styles/main.css`
- Test/verify: `npx vue-tsc -b`

**Step 1: 统一 Georgia 展示层**

展示标题、日期、数字、引文使用 Georgia + 中文衬线 fallback；正文、导航、表单、后台操作继续无衬线。不得将 Georgia 应用于整个页面导致中文正文可读性下降。

**Step 2: 按已确定断点排布**

- About：>=1200 为 68/32，769–1199 为 60/40，<=768 单列；身份带移动端第二行完整显示 username/email。
- Blog 与 Chronicle 移动端纵向单列；Friends 为单行横向胶囊，并预留 FloatingNavPod 安全区。
- Timeline 独立详情 >=1024 左侧 240px 月份 rail，769–1023 顶部横向，<=768 顶部 3 月窗口。

**Step 3: 暗色材质检查**

使用 `[data-theme="dark"]` 和 `.dark-theme` 两套选择器；背景、玻璃、边框、链接、焦点环、卡片阴影都不能回到冷灰或高饱和霓虹。

**Step 4: 验证**

运行：`npx vue-tsc -b`

预期：PASS；手动对 `/`、`/blog`、`/blog/:slug`、`/timeline` 执行亮色/暗色/自动主题与 375px/768px/1440px 截图检查。

**Step 5: Commit**

```bash
git add -- src/views/blog/BlogListView.vue src/views/blog/BlogDetailView.vue src/components/home/BlogPreviewPanel.vue src/components/home/HomeHighlights.vue src/components/home/FriendCapsule.vue src/styles/design-tokens.css src/styles/main.css
git commit -m "feat: refine public layouts and warm dark theme"
```

## 阶段 6：后台工作台、页面文案和社交链接管理

### Task 13: 加固后端配置/个人资料验证与归并保存

**Files:**
- Modify: `server/index.js`
- Modify: `src/services/api.ts`
- Modify: `src/stores/app.ts`
- Create: `server/validation/page-copy.js`（若项目保持单文件约定，则作为 `server/index.js` 内部纯函数实现，不新增路由文件）
- Test/verify: controlled API calls against local server

**Step 1: 检查现有 PUT 路由**

定位 `/api/config` 和 `/api/profile` 的鉴权、请求体限制、原子写入和错误 JSON 格式；保留现有 token 中间件和 write lock。

**Step 2: 实现服务端同等校验**

使用与 `src/utils/pageCopy.ts` 相同的长度、必填和纯文本规则；拒绝非法对象类型、超长字段和非法社交 URL，返回现有错误格式，不静默截断。

**Step 3: 实现用户触发的旧社交归并**

普通读取和普通 profile 保存不迁移 `socials`；只有合并后的社交编辑区提交时，客户端先把 contacts + socials 归并，服务端验证后写入 `contacts` 并移除顶层旧 `socials`。归并前不自动改写 `data/profile.json`。

**Step 4: API 验证**

启动本地服务后，用现有管理员 token 对缺失 pageCopy、显式空可选字段、超长标题、非法 URL、旧 socials 归并各发一次受控请求。

预期：合法请求返回保存后的 JSON；非法请求返回 4xx 且磁盘文件内容不变。

**Step 5: Commit**

```bash
git add -- server/index.js server/validation/page-copy.js src/services/api.ts src/stores/app.ts
git commit -m "feat: validate editable copy and contact persistence"
```

### Task 14: 后台顶栏上下文与页面文案编辑工作区

**Files:**
- Modify: `src/views/admin/AdminDashboardView.vue`
- Modify: `src/views/admin/AdminBlogEditorView.vue`
- Modify: `src/views/admin/AdminAnalyticsView.vue`
- Create: `src/components/admin/AdminPageCopyEditor.vue`
- Modify: `src/components/admin/CommandPalette.vue`
- Modify: `src/router/index.ts`
- Modify: `src/components/layout/SiteTopBar.vue`
- Test/verify: `npx vue-tsc -b`

**Step 1: 重排后台导航**

控制台顶栏只服务后台：主页内容、个人与友链、页面文案、博客管理、访客统计、退出。不要把公共站点导航复制进后台。

**Step 2: 编辑器顶栏**

博客新建/编辑页显示返回/面包屑、标题、autosave 状态、取消、保存；保存状态沿用 `useDraft`，不让顶栏重新引入轮询。

**Step 3: 页面文案编辑器**

`AdminPageCopyEditor` 按 about/blog/friends/chronicle 分组，纯文本输入，标题可换行；校验错误定位到字段；分组保存时从最新 config 合并当前分组后调用现有 PUT，避免覆盖其它未保存草稿；保存成功刷新 Pinia，失败保留草稿。

**Step 4: 合并社交链接编辑区**

移除 Dashboard 中重复的 `socials` 编辑区，改为 `contacts` 唯一列表；支持添加、删除、排序、编辑 label/Lucide icon/URL，首次保存触发旧 socials 归并；使用白名单选择器和 URL 字段错误。

**Step 5: 命令面板与导航动作**

为页面文案和 profile/friends 增加可访问命令；确保命令面板关闭、快捷键、退出和返回都不会绕过场景转场或丢失草稿。

**Step 6: 验证**

运行：`npx vue-tsc -b`

预期：PASS；登录、控制台、博客编辑、分析页各自显示正确顶栏，刷新后页面文案和社交链接仍存在；普通站点顶栏不出现在后台。

**Step 7: Commit**

```bash
git add -- src/views/admin/AdminDashboardView.vue src/views/admin/AdminBlogEditorView.vue src/views/admin/AdminAnalyticsView.vue src/components/admin/AdminPageCopyEditor.vue src/components/admin/CommandPalette.vue src/router/index.ts src/components/layout/SiteTopBar.vue
git commit -m "feat: add admin workbench copy and contact editing"
```

## 阶段 7：性能、响应式、构建和全站验收

### Task 15: 清理动效生命周期与移动端高成本效果

**Files:**
- Modify: `src/composables/useLenis.ts`
- Modify: `src/composables/useAnimationObserver.ts`
- Modify: `src/composables/useSpotlight.ts`
- Modify: `src/composables/useSound.ts`
- Modify: `src/components/common/CustomCursor.vue`
- Modify: `src/components/home/KineticString.vue`
- Modify: `src/components/layout/SceneBackground.vue`
- Modify: `src/views/TimelineView.vue`
- Modify: `src/views/blog/BlogDetailView.vue`
- Modify: `src/styles/main.css`
- Test/verify: browser lifecycle checks

**Step 1: 逐组件登记 cleanup**

确认每个 timer、rAF、observer、Motion control、Howler listener、fetch/异步 generation 都在 unmount/stop 时清除；元素离开视口时暂停非必要动画。

**Step 2: 移除空闲高频工作**

KineticString 仅在滚动/拨动/转场期间运行帧循环；SiteTopBar sheen 只在事件触发；SceneBackground 只使用 CSS；Timeline 使用共享可见窗口；移动端跳过桌面专属 spotlight、复杂桥体和高成本滤镜。

**Step 3: 保留既有长博客优化**

不得删除 BlogDetail 的长页主题切换阈值、IntersectionObserver 可见 Mermaid 渲染和 generation cancellation；主题切换仍只对短页面做全页快照。

**Step 4: 验证空闲和隐藏状态**

在 DevTools Performance 中记录首页稳定 5 秒、标签页隐藏 5 秒、切换 reduced motion、离开 Timeline/BlogDetail 后的 task/rAF/observer 情况。

预期：空闲无持续高频 JavaScript rAF，隐藏页非必要动画停止，离开组件无残留监听。

**Step 5: Commit**

```bash
git add -- src/composables/useLenis.ts src/composables/useAnimationObserver.ts src/composables/useSpotlight.ts src/composables/useSound.ts src/components/common/CustomCursor.vue src/components/home/KineticString.vue src/components/layout/SceneBackground.vue src/views/TimelineView.vue src/views/blog/BlogDetailView.vue src/styles/main.css
git commit -m "perf: unify motion cleanup and idle behavior"
```

### Task 16: 完成构建、运行和验收矩阵

**Files:**
- Modify: `MOBILE_OPTIMIZATION.md`（只记录本轮实际完成的移动端行为，不覆盖用户已有内容）
- Modify: `DESIGN_SYSTEM.md`（若 V2 token/SceneShell 已落地，补充实际契约）
- Test/verify: repository-wide commands and browser routes

**Step 1: 类型检查**

运行：`npx vue-tsc -b`

预期：PASS，无 unused locals/parameters、无 `enum`/namespace/parameter property 违规。

**Step 2: 生产构建**

先运行：`npm run build`

若 Windows 出现 `spawn cmd.exe EACCES`，按现有约定分别直接运行 bundled Node 的 `vue-tsc` 和 Vite CLI；预期 dist 生成且无动态 chunk 失败。

**Step 3: 本地服务验证**

运行：`npm run dev:full`

验证 `/`、`/blog`、`/blog/:slug`、`/timeline`、`/timeline?event=<id>`、`/admin-guanli/login`、`/admin-guanli`、`/admin-guanli/blog/new`、`/admin-guanli/analytics`、404。

**Step 4: 视觉与交互矩阵**

- 主题：light/dark/auto；暗色检查深棕暖黑、金色、粉紫层级和正文对比度。
- 视口：375px、768px、1440px；确认顶栏不占第二行、关于我不隐藏 username/email、友链横向滚动、编年史月份窗口符合断点。
- 动效：正常、`prefers-reduced-motion`、标签页隐藏/恢复；确认琴弦展开/收弦、路由融合/分离、后台静态模式均有正确降级。
- 键盘：顶栏导航、社交链接、编年史拨弦/收弦/月选择/事件展开、链接编辑、页面文案保存。
- 数据：旧 profile contacts + socials 无损归并；pageCopy 缺失/部分缺失/显式空字段；非法 query；timeline 新增月份自动出现。

**Step 5: 记录证据并提交文档更新**

将命令输出、浏览器检查结果和已知限制写入 `MOBILE_OPTIMIZATION.md`/`DESIGN_SYSTEM.md` 的实际对应章节，只修改本轮负责的段落。

**Step 6: Commit**

```bash
git add -- MOBILE_OPTIMIZATION.md DESIGN_SYSTEM.md
git commit -m "docs: record v2 verification matrix"
```

### Task 17: 最终工作区审计与交付

**Files:**
- No broad staging; inspect all changes.
- Test/verify: `git status --short`, `git log --oneline -n 12`, `git diff --check`

**Step 1: 审计提交边界**

确认每个 V2 阶段都有对应提交，用户原有未提交文件仍保持原状态；确认没有误加入 `.superpowers/`、`.omo/`、`data/posts.json` 或 `data/profile.json`。

**Step 2: 审计需求覆盖**

逐项对照 `docs/superpowers/specs/2026-08-17-sitewide-motion-visual-system-v2-design.md` 第 18 节：壳层、顶栏、首页、编年史、博客链接、后台文案、社交链接、暗色、移动端、生命周期、无障碍和错误状态都有运行证据。

**Step 3: 最终检查**

运行：`git diff --check HEAD~<本轮提交数>..HEAD`

预期：无 whitespace 错误；构建和浏览器矩阵均通过后，才向用户报告完成。

## 实施完成标准

只有同时满足以下条件才算完成本轮大版本更新：

1. SceneShell、三种顶栏模式和 auth 无顶栏已在真实路由中运行，而不是仅有未接入组件。
2. 首页五轨、A1+A2 关于我、真实社交链接和 chronicle 入口在亮/暗/移动端均可用。
3. 编年史由 `timeline.json` 自动按月生成，琴弦展开/收弦、卡片深链接、独立详情和返回恢复均可操作。
4. 博客正文链接可以在后台插入/编辑/移除并安全渲染；页面文案和社交链接可从后台保存并刷新持久化。
5. 路由快速重复、后退、失败、隐藏文档和 reduced motion 均不会留下转场 phase、timer、observer 或 rAF。
6. `npx vue-tsc -b`、生产构建、运行时路线矩阵、键盘和暗色检查都有实际证据。
7. 每阶段提交只包含相关文件，用户已有工作区改动没有被覆盖或混入。
