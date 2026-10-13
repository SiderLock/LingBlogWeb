# 实现依据与演变史

> `AGENTS.md` 只保留结论式条目。**实测数据、历史决策的由来、已下线功能的注记**放这里。
> 想知道"为什么是这个数字""为什么不能用那种写法"时查本文；只想知道"该怎么做"看 `AGENTS.md`。

---

## 1. 实测数据

性能与布局的量化依据。改动相关代码前值得先读，避免重复付出同样的调试成本。

### 1.1 顶栏溶解层的合成成本（2026-09-11 实测）

渐进模糊层由 `backdrop-filter: blur()` + 同向 mask 组成，两项的帧间隔代价差异很大：

| 成分 | 帧间隔影响 | 说明 |
|---|---|---|
| tint（淡色底） | **免费** | 纯合成，无额外采样 |
| mask | **约 +1.7%** | 走合成器 |
| blur | **约 +35%** | 需要逐帧重采样背景 |

longtask 计数为 0——全部是合成成本，不阻塞主线程。这是全站唯一主动使用 `backdrop-filter` 的装饰层；移动端由 GPU 预算层统一关掉模糊、退化为同高度淡色底。

### 1.2 网格容器被内容撑穿

`grid` / `flex` 子项默认 `min-width: auto`，内含横向滚动轨道时会被内容宽度顶穿容器。实测 `.friend-section` 被撑到 **1694px**，而父级容器只有 **1037px**。

修复方式：容器显式写 `grid-template-columns: minmax(0, 1fr)`，或给子项 `min-width: 0`。

### 1.3 代码块源码寄存的收益

旧实现把 `encodeURIComponent(源码)` 直接写进 `data-code` 属性，导致同一段代码在 DOM 中出现两次，属性体积膨胀 **1.5–3 倍**。

现方案：复制按钮只带 `data-code-id`（内容哈希，≤8 字符），源码存在 `utils/codeSnippets.ts` 的内存表里。

---

## 2. 演变史

历史决策的由来。这些"曾经的写法"已被取代，注记在此以防回退——但**不要**把它们当成当前实现。

### 2.1 顶栏溶解层：136px 平铺色罩 → 渐进模糊

早期版本是一道固定 **136px** 高的平铺色罩。用户反馈"太宽太大 + 不够沉浸"后改为渐进模糊——`backdrop-filter` 与淡色底共用一道 mask，强度沿高度衰减；高度收窄到顶栏下沿 +24px（桌面 100px / 移动 76px），并按页面分档（`data-scrim-tier`：博客详情 `deep` 108px / blur 12px，列表与编年史 `default` 100px / blur 10px）。（deep 档原为 118px / 14px，2026-09 按用户反馈收窄——实测正文行高 29.6px，「顶栏下沿 76px + 一行半 44px ≈ 120px」说明原高度本就等于一行半，显重的是那档更重的模糊与多出的纵深，故一并收回。）

博客详情 deep 档的横向范围随后再收一档：只覆盖正文列、不铺满视口（`BlogDetailView` 实测 `.blog-detail__main` 写入 `--blog-column-inset-left/right`，顶部 scrim 与底部 `blog-detail__bottom-fade` 共用），TOC 侧栏不进磨砂；正文行长同步由 44em 放宽到 52em。

2026-10-13 再次收窄文章页边缘：实测原目录落点 80px 位于 108px 渐隐区内，滚动态大阴影进一步压暗标题。文章渐隐改为桌面 84px / blur 4px / tint 0.28，手机为 70px + 安全区（此前实测约 92.08px），导航自身保留清晰表面和短阴影。目录与标题锚点改为共用让位距离，落在渐隐结束后 4px；手动沉浸同时移除渐隐，Esc 只处理一次退出。列表和编年史的默认档不受影响。

### 2.2 `MobileWarningDialog` 已下线

组件已删除。移动端完成适配后，那条"个别页面布局可能还不够理想"的提示与现状矛盾。若在旧分支或旧文档中看到它，属过期内容。

### 2.3 `manualChunks` 已移除

手写的 `manualChunks` 会让首页急切下载 Mermaid / Markdown / Tiptap，因此删除。现在分包完全交给 Vite 8 / Rolldown 沿动态 `import()` 边界自动切分。

### 2.4 图标与 CSS 工具链收敛

- `primeicons` 已移除，Lucide（`@lucide/vue`）是唯一图标系统。
- `primeflex` 已移除，**Tailwind 从未安装**。`cssLayer.order` 为 `'primevue'`。

### 2.5 编年史旧范式（v5.13 起不在产物链路上）

`ArchiveCover.vue` / `ScoreTimeline.vue` / `TimelineEventCard.vue` / `TimelineEventDetail.vue`，以及 `utils/timeline.ts`、`utils/timelineView.ts` 里的月份模型，均已不在产物链路上，仅由 `tests/timelineView.test.ts` 覆盖。**改动编年史时不要参照它们。**

（引用关系已核实：上述文件在 `src` 中零外部引用；`TimelineEventCard.vue` 仅被同样已死的 `ScoreTimeline.vue` 引用。）

### 2.6 音效功能已移除

提交 `09dff46`（移除 `useSound` / Howler 全链路）已下线该功能，`src` / `server` / `scripts` 中除 `server/music/scopeGuard.js` 的守卫正则外无任何 `howler` 引用。`howler` 与 `@types/howler` 也已从 `package.json` 移除，无依赖残留。

---

## 3. 相关文档

| 文档 | 内容 |
|---|---|
| `AGENTS.md` | 结论式条目：命令、约定、坑点 |
| `DESIGN_SYSTEM.md` | 设计规范：色彩、间距、字体、组件标准 |
| `docs/style-atlas.html` | 可视化样式图谱（live 演示 + 符号剖面） |
| 本文 | 实测数据与演变史 |
