# 设计提优方向 · 进度清单

> 来源：会话中确认的 8 条优先级提优。  
> 状态口径：**已完成** = 已入代码/数据且可核验；**进行中** = 有落盘或部分提交；**待做** = 方案明确、尚未落地。  
> 核对时间：2026-09-22（工作区干净；本地领先 origin 6 个提交）。

---

## 总览

| # | 方向 | 状态 | 备注 |
|---|------|------|------|
| 1 | 首屏「怎么用」可发现性 | **已完成** | 首次会话中文切轨引导已提交 |
| 2 | 冷瓷 ↔ 公共页暖调过渡 | **已完成** | 双层场景底交叉淡化已提交 |
| 3 | 品牌展示字体「有脸」 | **已完成** | Hero / 弦上中枢共用 display-serif |
| 4 | 装饰层减法清单 | **待做** | 已定位共存冲突与规则落点 |
| 5 | SPA 与 SEO / 首屏内容 | **部分完成** | 站点级 meta/RSS/sitemap 已有；文章级爬虫可见性仍弱 |
| 6 | 数据与文案「活内容」完整度 | **待做** | 废止字段、pi 图标、空签名等问题已核对 |
| 7 | 零引用组件清理 | **待做** | 死组件/残留导出已定位，尚未删除 |
| 8 | 轨道预览「缩略图化」 | **待做** | 快捷舱仅有标题行，无 hover 预览 |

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

---

## 待做

### 4. 装饰层做减法清单（视觉噪声）

**现状**

- 卡片悬停存在 **spotlight 与 sheen 同类叠加**：
  - `BlogListView` 卡片同时挂 `spotlight-card sheen-sweep`（唯一双挂点）
  - 其余：友链/档案/热力图等用 spotlight；上下篇/相关文章/编年史终端条用 sheen —— 单独出现属正常
- `DESIGN_SYSTEM.md` / `AGENTS.md` **尚无**「同屏最多 N 种装饰」或「spotlight / sheen 二选一」的显式规则
- 首页轨道内光标形变「降一档」未评估具体参数

**建议做法**

1. 规则写入 `DESIGN_SYSTEM.md`（结论式）：**同一卡片 hover 只保留 spotlight 或 sheen 之一**；列表类带鼠标跟踪的卡片优先 spotlight，纯扫光反馈用 sheen
2. `BlogListView` 去掉 `sheen-sweep`（保留已有 `@mousemove` 的 spotlight）
3. （可选）`style-atlas.html` 补一条「装饰互斥」符号剖面
4. 光标形变降档：单独量一次 `cursorInteraction` 速度映射，再改系数——避免和已完成的蓄力环/彩蛋打架

**验收**：博客列表 hover 只剩一种光效；全仓无 `spotlight-card sheen-sweep` 双挂

---

### 5. SPA 与 SEO / 首屏内容（增长）— 部分完成

**已有（勿重复做）**

| 能力 | 位置 |
|------|------|
| 静态 `description` / `og:*` / `twitter:*` / `og:image` | `index.html` |
| RSS / sitemap / robots | `server/index.js` → `/rss.xml` `/sitemap.xml` `/robots.txt` |
| 路由级 meta 客户端更新 | `src/services/seo.ts` `setPageMeta`（Home/BlogList/BlogDetail/Timeline/NotFound 均已接） |
| 博客详情用文章 title/summary 更新 meta | `BlogDetailView.vue` 约 L144 |

**仍弱的部分**

- 不执行 JS 的爬虫/慢设备：**只看到 index.html 的站点级通用 meta**，看不到具体文章标题、摘要、首段
- 未做预渲染 / 打包时注入文章首屏文案
- sitemap 是否每篇都带较完整的 `description` 未逐条核对

**建议做法（按收益/成本）**

1. **低成本**：核对 `sitemap.xml` 是否为每篇输出合理 loc + 最后修改；RSS 描述是否用 `summary` 而非截断正文
2. **中成本**：构建或后台导出时生成「文章详情页静态壳」（title + meta description + 首段摘要），或对 `/blog/:slug` 做轻量 prerender
3. **明确不做**：为 SEO 拆掉全屏轨道交互——保持现有 SceneShell 架构

**验收**：对单篇文章，用禁 JS 或 curl HTML 能读到标题与摘要（若做 prerender）；或文档明确写清「当前依赖 JS 更新 meta」的已知限制

---

### 6. 数据与文案「活内容」完整度（内容设计）— 待做

**已核实问题**

| 问题 | 位置 | 风险 |
|------|------|------|
| `weatherCity: "已废止"` | `data/config.json` | 界面/数据里像半成品废字段 |
| 类型仍声明 `weatherCity?` | `src/types/models.ts` | 与废止状态不一致 |
| `homeSignature: ""` | `data/config.json` | 旧字段空串；`homeSignatures` 才是现用 |
| `contacts[].icon` 仍为 `pi pi-*` | `data/profile.json` | 运行时有 `PRIME_ICON_MAP` 兜底，**未静默失效**，但与 Lucide 收敛不同源 |
| `socials` 仍含一条 `pi pi-github` 与 contacts 重复 | `data/profile.json` | 旧数据兼容层，靠去重合并 |
| `friendLinks` 仅 1 条 | `data/profile.json` | 展示单薄（**不能编造友链**，需你提供） |

**后台侧已正确**：`CONTACT_ICON_OPTIONS` / `normalizeAdminContactIcon` 已是 Lucide 名（`github` / `video` / `mail` / …）

**建议做法**

1. 删除 `config.json` 的 `weatherCity`，并去掉 `SiteConfig.weatherCity` 类型字段（或仅删数据、类型标 deprecated——二选一，推荐一并删）
2. `profile.json` contacts 图标改为：`github` / `video` / `message-circle` / `message-circle` / `mail` / `gamepad-2`；`socials` 置 `[]` 或删掉重复 GitHub 条目
3. `homeSignature`：若产品确认只走 `homeSignatures`，删除空串字段并收紧类型/后台默认值（需确认旧兼容是否还要读）
4. 友链：只补真实链接，等你给名单；不在代码里编数据

**验收**：`rg 'pi pi-|weatherCity|已废止' data src` 无残留（或仅剩 `contactLinks.ts` 的兼容映射表）

---

### 7. 零引用组件与残留导出（维护）— 待做

**已核实零外部引用**

| 文件 / 导出 | 说明 |
|-------------|------|
| `src/components/home/KaomojiPop.vue` | 无 import |
| `src/components/home/TrackIndicator.vue` | 无 import |
| `src/components/home/ProfileSidebar.vue` | 无 import |
| `src/data/tracks.ts` → `DEGREES_PER_TRACK` | 唱片旋转残留，仅自文件导出 |

`AGENTS.md` 已注明「零引用但未删除」——心智模型仍可能被旧黑胶范式带偏。

**建议做法**

1. 删除上述 3 个组件 + `DEGREES_PER_TRACK`
2. 同步改 `AGENTS.md` 注记（改为「已删除」或删掉该段）
3. 全仓 `rg KaomojiPop|TrackIndicator|ProfileSidebar|DEGREES_PER_TRACK` 应为 0

**注意**：与「编年史旧范式」并列的 `ArchiveCover` 等仍被测试引用，**不要**顺手当死代码删——范围仅限上表。

---

### 8. 轨道预览「缩略图化」（导航）— 待做

**现状**

- `FloatingNavPod` 展开菜单每项只有：序号 + 标题
- 无 hover 预览（标题 + 一行摘要 + 主色点）
- `HomeView.prefetchTrack` 已有预取逻辑，但 UI 不展示「下一屏是什么」
- `TRACKS` 无 `summary` 字段

**建议做法**

1. `TrackConfig` 增加 `summary: string`（一行中文，与 pageCopy 语气一致）
2. 菜单项 hover/focus 显示：主色点 + 标题 + summary（桌面 hover；移动端可仅 active 或长按——移动端无 hover，保持现状也可）
3. 预览层保持轻量（纯文本 + 色点，**不**预挂整轨 DOM）
4. 与 `prefetchTrack` 并行：hover 时可顺带触发该轨预取（若 Home 已暴露接口）
5. 补 `homeLayout` 或 navPod 相关测试：五轨均有非空 summary

**验收**：展开快捷舱 hover 任一轨，能看到一行可读摘要与主色区分

---

## 与其它落盘计划的关系（避免重复劳动）

| 文档 | 结论 |
|------|------|
| `MOBILE_OPTIMIZATION.md` 正文 14 项 | 主体已勾完；文末「后续 4 项」（懒加载收尾 / PWA / 虚拟滚动 / 骨架屏）**不属于**本轮 8 条，另册 |
| `docs/compose/plans/2026-06-16-tab-navigation-redesign.md` | 39 步全未勾；现行架构是 SceneShell + 全屏轨道，**视为已取代，勿按此实现** |
| `docs/rationale-and-history.md` howler「待办」 | `package.json` 已无 howler——**文档过期**，可顺手改一句 |
| BlogDetailView 拆分计划 | 已完成（`b8d4557`），勿重做 |
| 光标蓄力环演示 → 站内接入 | 已完成（`f679958` 等） |

---

## 建议实施顺序（恢复开发后）

1. **6 数据清理**（低风险、立刻消「半成品感」）→ 跑 `npm test`
2. **7 删死组件**（零行为变化）→ 跑 `npm test` + `npx vue-tsc -b`
3. **4 装饰互斥**（一处 class + 文档规则）→ 目测博客列表 hover
4. **8 快捷舱预览**（tracks 契约 + nav UI + 测试）
5. **5 SEO 收尾**（先核 sitemap/RSS，再决定要不要 prerender）
6. 友链名单、howler 文档订正、光标形变调参 —— 按需穿插

**恢复开发时的完成判据**（对齐 AGENTS）：实现完整、`npm test` 全绿、`npx vue-tsc -b` 通过；触及构建/资源时再跑 `npm run build`；按约定中文提交。

---

## 未验证 / 需你确认

- 友链是否要补、补哪些（不能编造）
- `homeSignature` 空串是否还可被后台/旧数据依赖
- SEO 要不要做到「禁 JS 可见文章首屏」（涉及构建或后台导出方案）
- 光标形变降档的具体幅度（需在真机 hover 对比）
