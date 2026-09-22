# 设计提优方向 · 进度清单

> 来源：会话中确认的 8 条优先级提优。  
> 状态口径：**已完成** = 已入代码/数据且可核验；**进行中** = 有落盘或部分提交；**待做** = 方案明确、尚未落地。  
> 核对时间：2026-09-22（本轮续跑后更新：8 条全部落盘，验证记录见文末；工作区此前已有 4–8 号任务的部分落盘改动，本轮补齐并分块提交）。

---

## 总览

| # | 方向 | 状态 | 备注 |
|---|------|------|------|
| 1 | 首屏「怎么用」可发现性 | **已完成** | 首次会话中文切轨引导已提交 |
| 2 | 冷瓷 ↔ 公共页暖调过渡 | **已完成** | 双层场景底交叉淡化已提交 |
| 3 | 品牌展示字体「有脸」 | **已完成** | Hero / 弦上中枢共用 display-serif |
| 4 | 装饰层减法清单 | **已完成** | 卡片双挂清理 + 互斥规则入册 + 图谱剖面；光标形变降档待你定幅度 |
| 5 | SPA 与 SEO / 首屏内容 | **已完成（有已知限制）** | sitemap/RSS/文章级 meta 实测达标；正文首段仍需 JS，prerender 待决策 |
| 6 | 数据与文案「活内容」完整度 | **已完成（友链待名单）** | 废止字段 / 图标 / 签名清理已提交；友链需你提供真实名单 |
| 7 | 零引用组件清理 | **已完成** | 3 个死组件 + `DEGREES_PER_TRACK` 已删，文档同步 |
| 8 | 轨道预览「缩略图化」 | **已完成** | 快捷舱菜单色点 + 摘要 + hover 预取 + 测试；真机 hover 目测待做 |

---

## 已完成

### 1. 首屏可发现性（体验）

- **提交**：`b0d6f1b` 首屏增加首次会话切轨引导，切过一次后收敛为英文细提示
- **实现**：`HeroSection.vue` — `localStorage` 键 `track_switch_hint_seen`；首次显示「滚动 / 滑动 · 切换轨道」，切过一轨后永久回到 `SCROLL TO PLUCK`；深链直达非首轨不提示
- **测试**：`tests/homeLayout.test.ts` 覆盖文案与 dismiss 逻辑
- **快捷舱**：键盘/直达已由 `FloatingNavPod` 覆盖（既有能力，非本轮新增）

### 2. 冷瓷 ↔ 公共页色温过渡（一致性）

- **提交**：`d2944b2` 浅色主页与公共页场景底改为双层交叉淡化，消除色温硬切
- **实现**：`SceneBackground.vue` — `.scene-background__base--home` / `--public` 双层，按 `html[data-scene-mode]` 只动 `opacity`；层色写死在主题选择器，避免 swap 时令牌整体替换硬切
- **暗色**：两层同为 `--scene-bg-deep-dark`，本就统一暖调
- **测试**：`tests/responsiveTheme.test.ts` / `tests/motionPerformance.test.ts` 有对应断言

### 3. 品牌展示字体（视觉记忆）

- **提交**：`24be2b7` 强化展示衬线字族，Hero 与弦上中枢共用品牌标题字体
- **实现**：
  - `design-tokens.css` — `--font-family-display-serif`（Georgia / Palatino / Noto Serif SC 链）
  - `HeroSection.vue` `.hero__welcome`、`KineticString.vue` 中枢标题共用
- **文档**：`DESIGN_SYSTEM.md`、`docs/style-atlas.html` 已同步
- **注意**：正文仍是 Inter + HarmonyOS 路线；本轮只强化 **标题-only** 展示衬线，未改正文栈

### 4. 装饰层做减法清单（视觉噪声）— 本轮完成

- **提交**：`061e589` 卡片只保留一种悬停光效 + 规则入册
- **实现**：
  - `BlogListView.vue` 去掉 `sheen-sweep`，只留已有 `@mousemove` 的 spotlight（全仓唯一双挂点已清除，`rg 'spotlight-card sheen-sweep' src` 归零）
  - `DESIGN_SYSTEM.md` 卡片一节新增结论式规则「悬停光效互斥」：同一元素 hover 只保留 spotlight 或 sheen 之一；列表类优先 spotlight，纯扫光反馈用 sheen
  - `docs/style-atlas.html` 第 05 节补「装饰互斥」符号剖面
- **未做（待你确认）**：光标形变「降一档」的具体系数——需真机 hover 对比蓄力环/彩蛋节奏，未动 `cursorInteraction.ts`

### 5. SPA 与 SEO / 首屏内容（增长）— 本轮收尾完成

**核对实测（2026-09-22，起本地服务 curl 验证）**

| 检查项 | 结果 |
|--------|------|
| `sitemap.xml` 每篇 loc + lastmod | ✅ 全部已发布文章均输出，含 priority |
| RSS `<description>` 用 summary | ✅ 优先 `post.summary`，缺省才截正文 200 字 |
| 禁 JS 读文章标题与摘要 | ✅ `/blog/:slug` 由 `server/index.js` 的 `injectPostMeta` 注入 title / description / og:* / twitter:* / canonical / og:url，curl 直接可读 |
| 正文首段静态可见 | ❌ 未做——`div#app` 需执行 JS 才有正文（已知限制） |

- **文档**：`AGENTS.md` Features 已新增「SEO 与分享卡片」条目，写明现状与「prerender 是未决项」
- **明确不做**：为 SEO 拆掉全屏轨道交互——保持现有 SceneShell 架构
- **待你决策**：要不要给 `/blog/:slug` 做 prerender（构建期或后台导出文章静态壳），把正文首段也变成禁 JS 可见

### 6. 数据与文案「活内容」完整度（内容设计）— 本轮完成（友链除外）

- **提交**：`c24a9bf` 清理已废止配置与旧单签名字段，联系人图标收敛为 Lucide 名
- **已清理**：
  - `data/config.json` 删 `weatherCity: "已废止"` 与空串 `homeSignature`；`src/types/models.ts` 同步删字段
  - `data/profile.json` contacts 图标改 Lucide 名（`github` / `video` / `message-circle` / `mail` / `gamepad-2`）；`socials` 里与 contacts 重复的旧 GitHub 条目删除、置 `[]`
  - `server/index.js` 默认配置、后台 `AdminDashboardView`、`HeroSection` 旧 `signature` 兼容一并收进新契约
- **保留**：`contactLinks.ts` 的 `PRIME_ICON_MAP` 兼容映射（旧数据兜底，测试仍覆盖）
- **验收**：`rg 'pi pi-|weatherCity|已废止' data src` 零残留（编年史 `data/timeline.json` 是已入册历史记录，不改）
- **待你提供**：友链名单——只有 1 条展示单薄，但不能编造，等你给真实链接

### 7. 零引用组件与残留导出（维护）— 本轮完成

- **提交**：`ef5d9c0` 移除零引用的首页旧组件与唱片旋转残留导出
- **已删**：`KaomojiPop.vue`、`TrackIndicator.vue`、`ProfileSidebar.vue`、`tracks.ts` 的 `DEGREES_PER_TRACK`
- **文档同步**：`AGENTS.md` 注记改为「已删除」，`README.md` 目录树、`docs/stringtrace-architecture.md` 同步
- **范围守卫**：编年史旧范式（`ArchiveCover` 等）仍被测试引用，未动
- **残留说明**：`data/timeline.json` 与 `docs/` 历史发布记录里的名字是历史事实，按「已入册数据禁改」保留

### 8. 轨道预览「缩略图化」（导航）— 本轮完成

- **提交**：`91d61ef` 快捷舱菜单增加轨道预览
- **实现**：
  - `TrackConfig` 新增 `summary: string`，五轨各一行中文摘要（语气与 pageCopy 一致）
  - `FloatingNavPod` 菜单项渲染「序号 + 主色点 + 标题 + 摘要」；桌面 `:hover` / `:focus-visible` 展开，当前轨常显（移动端无 hover，仅当前轨展开）；摘要用 grid `0fr→1fr` 高度过渡，纯文本不预挂整轨 DOM
  - `aria-label` 带上摘要，屏幕阅读器不依赖视觉展开
  - 悬停 / 聚焦经 `prefetch` 事件触发 `HomeView.prefetchTrack`，顺带预取该轨异步 chunk
- **测试**：`tests/homeLayout.test.ts` 新用例断言五轨 summary 非空 + 预览渲染 + prefetch 接线

---

## 与其它落盘计划的关系（避免重复劳动）

| 文档 | 结论 |
|------|------|
| `MOBILE_OPTIMIZATION.md` 正文 14 项 | 主体已勾完；文末「后续 4 项」（懒加载收尾 / PWA / 虚拟滚动 / 骨架屏）**不属于**本轮 8 条，另册 |
| `docs/compose/plans/2026-06-16-tab-navigation-redesign.md` | 39 步全未勾；现行架构是 SceneShell + 全屏轨道，**视为已取代，勿按此实现** |
| `docs/rationale-and-history.md` howler「待办」 | 已订正（`ceea990`）：howler 依赖已随功能移除，文档与 `package.json` 一致 |
| BlogDetailView 拆分计划 | 已完成（`b8d4557`），勿重做 |
| 光标蓄力环演示 → 站内接入 | 已完成（`f679958` 等） |

---

## 本轮验证记录（2026-09-22）

- `npm test` — 258 用例全绿（含新增的轨道摘要用例）
- `npx vue-tsc -b` — 通过
- `npm run build` — 通过（1m04s；chunk 体积警告为既有噪音）
- 服务实测 — 本地起 Express，curl 验证 sitemap / RSS / 文章页 meta 注入（结果见第 5 条表格）
- **环境修复（与代码无关，按「部署目标 Linux」收口）**：`node_modules` 原是 Windows 侧安装的，WSL 缺 `@rolldown/binding-linux-x64-gnu`，`tests/pageCopy.test.ts`（`import { createServer } from 'vite'`）与 `npm run build` 会报 `Cannot find native binding`。已按确认的部署目标以 Linux 为准收口：清空 `node_modules` 后 `npm ci` 按 lockfile 干净重装（500 包 / 5 分钟），Linux 绑定由 npm 正规安装，替掉早前手工解包的临时补丁；`package.json` / lockfile 零改动，win32 残留与空目录一并清掉。
  **附带发现**：本会话沙箱写不了 `~/.npm`，`npm ci` / `npm pack` 会报 `EACCES …/_cacache`——npm 的「root 属主文件、请 chown」提示在本机是误导（路径属主全部正常，sudo 也被沙箱禁用），加 `--cache /tmp/npm-cache` 即可。已同步记入 `AGENTS.md` 的 Linux/WSL 一节。
  Windows 侧如需再跑，自行 `npm install` 恢复对应绑定即可。

---

## 决策记录（2026-09-22 你已确认，三项均维持现状）

1. **SEO prerender — 先不做**：标题与摘要已禁 JS 可见、分享卡片正常，正文首段维持「需执行 JS」的已知限制（已同步进 `AGENTS.md`）。
2. **友链 — 暂不补**：保持现有 1 条与空态兜底文案，日后由你在后台自行添加或提供名单。
3. **光标形变降档 — 暂不动**：等真机上有具体不满意的感受再调系数，`cursorInteraction.ts` 维持现状。

## 未验证 / 需你确认

- **真机目测**：快捷舱 hover 预览与装饰互斥的视觉效果——结构、测试、类型、构建均已过，但浏览器里的观感（摘要展开节奏、菜单宽度）需你过目。
