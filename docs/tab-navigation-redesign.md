# Tab 导航重构方案

## 改造目标

将现有的 Vue Router 路由跳转改为底部 Tab 栏切换，彻底解决页面过渡时 `scale()` 导致的文字模糊问题，同时引入 iOS 26 风格的动态玻璃效果。

## 改造范围

### 三个主页改为 Tab 切换
| 路由 | 页面 | 行为 |
|------|------|------|
| `/` | 首页 | Tab: Home |
| `/blog` | 博客列表 | Tab: Blog |
| `/timeline` | 时间线 | Tab: Timeline |

### 保持独立路由的页面
| 路由 | 页面 | 行为 |
|------|------|------|
| `/blog/:slug` | 博客详情 | 独立路由，隐藏 Tab 栏 |
| `/admin/*` | 管理后台 | 独立路由，隐藏 Tab 栏 |

---

## 新增组件

### 1. TabBar（底部导航栏）
- **位置**：`src/components/layout/TabBar.vue`
- **功能**：固定在底部的三个 Tab（首页/博客/时间线）
- **特效**：
  - iOS 26 Liquid Glass 动态玻璃：`backdrop-filter: blur(40px) saturate(180%)`
  - 渐变高光层缓慢漂移动画（模拟光线折射）
  - 顶部 1px 半透明白色边缘发光
  - 激活指示器弹性滑动：`cubic-bezier(0.34, 1.56, 0.64, 1)`

### 2. TabShell（Tab 面板管理器）
- **位置**：`src/components/layout/TabShell.vue`
- **功能**：管理三个面板的显隐和切换动画
- **切换动效**：
  - 离开面板：`translateY(-16px)` + `opacity: 0`
  - 进入面板：从 `translateY(24px)` 推入
  - 过渡期间叠加 `backdrop-filter: blur(8px)` 遮罩
  - **无 scale()** — 彻底解决文字模糊

### 3. CardCarousel（卡片轮播器）
- **位置**：`src/components/common/CardCarousel.vue`
- **功能**：可复用的卡片左右切换组件
- **特性**：
  - 左右箭头切换 + 圆点指示器
  - `translateX` 滑入滑出动画（无 scale）
  - 可选自动轮播（hover 暂停）
  - 命名插槽：`#header`（标题区）和 `#default`（卡片内容）

---

## 改造组件

### 4. BlogPreviewPanel 改造
- **文件**：`src/components/home/BlogPreviewPanel.vue`
- **改动**：从列表布局改为使用 CardCarousel 的卡片轮播
- 每次显示一篇博客，左右箭头或滑动切换

### 5. HomeHighlights 友链改造
- **文件**：`src/components/home/HomeHighlights.vue`
- **改动**：友情链接区域改为 CardCarousel 卡片轮播
- 边缘显示其他友链的头像缩略

---

## 文件变更清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `src/styles/design-tokens.css` | 修改 | 添加 Liquid Glass CSS 变量 |
| `src/components/layout/TabBar.vue` | 新建 | 底部 Tab 导航栏 |
| `src/components/layout/TabShell.vue` | 新建 | Tab 面板管理器 |
| `src/components/common/CardCarousel.vue` | 新建 | 卡片轮播组件 |
| `src/components/home/BlogPreviewPanel.vue` | 修改 | 改用 CardCarousel |
| `src/components/home/HomeHighlights.vue` | 修改 | 友链改用 CardCarousel + 头像 |
| `src/router/index.ts` | 修改 | 添加 meta.tab 元数据 |
| `src/App.vue` | 修改 | 集成 TabShell，去除路由过渡 |
| `src/views/HomeView.vue` | 修改 | 底部留白避开 Tab 栏 |
| `src/views/blog/BlogListView.vue` | 修改 | 底部留白避开 Tab 栏 |
| `src/views/TimelineView.vue` | 修改 | 底部留白避开 Tab 栏 |

---

## 实施计划（11 个任务）

| 任务 | 内容 | 依赖 | 状态 |
|------|------|------|------|
| T1 | 添加 Liquid Glass CSS 变量 | 无 | 已完成 |
| T2 | 创建 TabBar 组件 | T1 | 待执行 |
| T3 | 创建 TabShell 组件 | 无 | 待执行 |
| T4 | 创建 CardCarousel 组件 | 无 | 待执行 |
| T5 | BlogPreviewPanel 改用 CardCarousel | T4 | 待执行 |
| T6 | 友链改用 CardCarousel + 头像 | T4 | 待执行 |
| T7 | 路由添加 tab 元数据 | 无 | 待执行 |
| T8 | App.vue 集成 TabShell | T2,T3,T7 | 待执行 |
| T9 | HomeView 适配（底部留白） | T8 | 待执行 |
| T10 | Blog/Timeline 适配（底部留白） | T8 | 待执行 |
| T11 | 构建验证 + 最终测试 | 全部 | 待执行 |

---

## 关键设计决策

1. **无 scale()** — 所有动画仅使用 `translateY`/`translateX` + `opacity`，避免 GPU 合成层导致的文字模糊
2. **Liquid Glass 而非普通毛玻璃** — 使用超高模糊度 `blur(40px)` + `saturate(180%)` + 动态渐变高光漂移
3. **Tab 栏底部固定** — 全端统一体验，移动端适配 safe-area
4. **首页始终保持挂载** — 3D 背景和复杂动画销毁重建代价大
5. **URL 同步** — 切换 Tab 时 `router.replace`，直接输入 URL 自动切到对应 Tab

---

## 相关文档

- 详细实施计划：[2026-06-16-tab-navigation-redesign.md](compose/plans/2026-06-16-tab-navigation-redesign.md)
- 设计系统：`DESIGN_SYSTEM.md`
- 项目指南：`AGENTS.md`
