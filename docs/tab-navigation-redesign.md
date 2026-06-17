# Tab 导航重构 — 完整实施记录

> 日期：2026-06-17
> 分支：master
> 提交范围：`9849ab6` → `8e8f28f`（共 10 个提交）

---

## 一、问题背景

### 1.1 症状

页面从主界面切换到子界面时，文本框内的文字出现模糊。刷新后恢复正常。

### 1.2 根因分析

页面过渡动画使用了 `scale(0.99)` → `scale(1)` 关键帧：

```css
/* 问题代码 */
@keyframes page-fade-in {
  0% { transform: translateY(16px) scale(0.99); }
  100% { transform: translateY(0) scale(1); }
}
```

CSS `scale()` 变换会将元素提升到 GPU 合成层。动画结束后，Chromium 内核浏览器有时无法正确重新光栅化文字，导致字体模糊。这是浏览器的已知行为，与 `backdrop-filter` 等其他合成层触发因素叠加时尤为明显。

### 1.3 参考站点

分析了 pyisland.com（Windows 灵动岛项目）的导航方案：
- 技术栈：Next.js + Tailwind CSS + Three.js
- 导航方式：同页 tab 切换，无路由跳转，无 `scale()` 动画
- 动效：`opacity` + `max-height` + `translateY` 过渡，弹性缓动 `cubic-bezier(0.34, 1.56, 0.64, 1)`
- 结论：不存在页面级过渡动画问题，因为不做路由切换

---

## 二、设计方案

### 2.1 核心决策

| 决策 | 方案 | 理由 |
|------|------|------|
| 导航模式 | 底部 Tab 栏切换 | 彻底避免路由过渡动画问题 |
| Tab 范围 | 首页 / 博客 / 时间线 | 博客详情和管理后台保持独立路由 |
| 切换动效 | 底部上推 + 毛玻璃遮罩 | 保留玻璃拟态特色 |
| Tab 栏样式 | iOS 26 Liquid Glass 动态玻璃 | 超高模糊度 + 渐变高光漂移 |
| 博客展示 | 卡片轮播（CardCarousel） | 参考 pyisland 贡献者界面风格 |
| 友链展示 | 卡片轮播 + 边缘头像 | 与博客卡片风格统一 |
| 动画约束 | 禁止使用 `scale()` | 仅用 `translate` + `opacity` |

### 2.2 路由策略

| 路由 | 行为 |
|------|------|
| `/` | Tab: Home，底部 Tab 栏可见 |
| `/blog` | Tab: Blog，底部 Tab 栏可见 |
| `/timeline` | Tab: Timeline，底部 Tab 栏可见 |
| `/blog/:slug` | 独立路由，隐藏 Tab 栏，有返回按钮 |
| `/admin/*` | 独立路由，隐藏 Tab 栏 |

Tab 切换时使用 `router.replace`（不产生历史记录），直接输入 URL 时自动同步到对应 tab。

### 2.3 Liquid Glass 效果

iOS 26 风格的动态玻璃效果：

```
┌──────────────────────────────────────┐
│  ◉ 渐变高光层（缓慢漂移动画）        │
│  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  │  ← blur(40px) + saturate(180%)
│  ◎ 顶部边缘发光（1px 半透明白线）    │
│                                      │
│  🏠 首页   📝 博客   📅 时间线        │
│     ↑ 激活指示器（弹性动画滑动）       │
└──────────────────────────────────────┘
```

关键 CSS：

```css
backdrop-filter: blur(40px) saturate(180%);
/* 比普通毛玻璃 blur(12px) 更通透 */
```

```css
/* 激活指示器弹性缓动 */
transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
/* 控制点超过 1.0 产生回弹效果 */
```

---

## 三、新增组件

### 3.1 TabBar — 底部导航栏

**文件**：`src/components/layout/TabBar.vue`

- 固定在底部，三个 Tab（首页/博客/时间线）
- 使用 Lucide 图标（`home`、`file-text`、`clock`）
- 激活指示器通过 `transform: translateX()` 滑动，弹性缓动
- `::before` 伪元素做渐变高光漂移动画（`liquid-shimmer`）
- 顶部 `1px` 半透明白色边缘发光
- 移动端适配 `env(safe-area-inset-bottom)`

### 3.2 TabShell — Tab 面板管理器

**文件**：`src/components/layout/TabShell.vue`

- 管理三个面板的显隐：`v-if` 根据 `activeTab` 渲染
- 与 Vue Router 同步：watch `route.path` 更新 tab，tab 变更时 `router.replace`
- 切换动效：`tab-slide`（`translateY(24px→0)` 进入，`translateY(0→-16px)` 离开）
- 离开时叠加 `backdrop-filter: blur(8px)` 毛玻璃遮罩
- 支持 `prefers-reduced-motion` 无障碍
- 通过 `provide/inject` 向子组件提供 `activeTab` 状态

### 3.3 CardCarousel — 卡片轮播器

**文件**：`src/components/common/CardCarousel.vue`

- 可复用的卡片左右切换组件
- 左右箭头切换 + 圆点指示器（激活态为宽圆角条）
- 切换动效：`translateX(20px→0)` 进入，`translateX(0→-20px)` 离开
- 可选自动轮播（hover 暂停）
- 命名插槽：`#header`（标题区）和 `#default`（卡片内容，暴露 `{ index }`）
- 通过 `defineExpose` 暴露 `prev`、`next`、`goTo`、`currentIndex`

---

## 四、改造组件

### 4.1 BlogPreviewPanel

**文件**：`src/components/home/BlogPreviewPanel.vue`

- 从列表布局改为使用 CardCarousel 的卡片轮播
- 每次显示一篇博客卡片，包含标题、摘要、标签、日期
- 保留原有的渐变边框动画和悬停效果
- 深色模式样式完整保留

### 4.2 HomeHighlights 友链

**文件**：`src/components/home/HomeHighlights.vue`

- 友情链接区域改为 CardCarousel 卡片轮播
- 主头像：56px 渐变圆形，首字母
- 边缘头像：最多 3 个其他友链的 32px 重叠圆形头像
- 自动轮播（6 秒间隔）
- 深色模式样式完整保留

---

## 五、文件变更清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `src/styles/design-tokens.css` | 修改 | 添加 6 个 Liquid Glass CSS 变量（含深色模式） |
| `src/components/layout/TabBar.vue` | **新建** | 底部 Tab 导航栏（197 行） |
| `src/components/layout/TabShell.vue` | **新建** | Tab 面板管理器（184 行） |
| `src/components/common/CardCarousel.vue` | **新建** | 卡片轮播组件 |
| `src/components/home/BlogPreviewPanel.vue` | 修改 | 改用 CardCarousel |
| `src/components/home/HomeHighlights.vue` | 修改 | 友链改用 CardCarousel + 头像 |
| `src/router/index.ts` | 修改 | 添加 `meta.tab` 到三个主路由 |
| `src/App.vue` | 修改 | TabShell 集成，非 Tab 路由保留过渡 |
| `src/views/HomeView.vue` | 修改 | `padding-bottom` 避开 Tab 栏 |
| `src/views/blog/BlogListView.vue` | 修改 | `padding-bottom` 避开 Tab 栏 |
| `src/views/TimelineView.vue` | 修改 | `padding-bottom` 避开 Tab 栏 |

---

## 六、实施任务与执行记录

| 任务 | 内容 | 提交 | 状态 |
|------|------|------|------|
| T1 | 添加 Liquid Glass CSS 变量 | `f9bf1c6` | ✅ 完成 |
| T2 | 创建 TabBar 组件 | `1812e60` | ✅ 完成 |
| T3 | 创建 TabShell 组件 | `1812e60` | ✅ 完成 |
| T4 | 创建 CardCarousel 组件 | `3649186` | ✅ 完成 |
| T5 | BlogPreviewPanel 改用 CardCarousel | `13f3973` | ✅ 完成 |
| T6 | 友链改用 CardCarousel + 头像 | `8edc0a2` | ✅ 完成 |
| T7 | 路由添加 tab 元数据 | `15e3ee6` | ✅ 完成 |
| T8 | App.vue 集成 TabShell | `8e8f28f` | ✅ 完成 |
| T9 | HomeView 适配（底部留白） | `01cbf29` | ✅ 完成 |
| T10 | Blog/Timeline 适配（底部留白） | `6c443a9` | ✅ 完成 |
| T11 | 构建验证 + 最终测试 | — | ✅ 通过 |

### 完整提交历史

```
8e8f28f feat: integrate TabShell, CardCarousel, and tab navigation system
8edc0a2 feat: convert friend links to card carousel with avatars
13f3973 feat: convert BlogPreviewPanel to card carousel style
6c443a9 fix: add bottom padding for TabBar clearance in blog and timeline
01cbf29 fix: add bottom padding for TabBar clearance
1812e60 feat: add TabBar component with liquid glass effect
869d870 docs: add tab navigation redesign plan and summary
15e3ee6 feat: add tab metadata to main routes
3649186 feat: add CardCarousel component for card switching
f9bf1c6 feat: add liquid glass CSS variables for tab bar
9849ab6 fix: remove scale() from page transitions to prevent blurry text
```

---

## 七、构建验证

```
$ npm run build
> vue-tsc -b && vite build

✓ 2335 modules transformed
✓ built in 2.43s
```

- TypeScript 类型检查：**通过**
- Vite 生产构建：**通过**
- 无阻塞性错误

---

## 八、关键设计决策总结

1. **禁止 `scale()`** — 所有动画仅使用 `translateY`/`translateX` + `opacity`，从根本上避免 GPU 合成层导致的文字模糊
2. **Liquid Glass 而非普通毛玻璃** — `blur(40px)` + `saturate(180%)` + 动态渐变高光漂移，模拟 iOS 26 视觉效果
3. **Tab 栏底部固定** — 全端统一体验，移动端适配 `safe-area-inset-bottom`
4. **URL 同步** — `router.replace` 不产生历史记录，直接输入 URL 自动切到对应 Tab
5. **独立路由保留** — 博客详情和管理后台不受 Tab 系统影响，保持原有路由过渡

---

## 九、相关文档

- 详细实施计划（含完整代码）：[2026-06-16-tab-navigation-redesign.md](compose/plans/2026-06-16-tab-navigation-redesign.md)
- 设计系统：`DESIGN_SYSTEM.md`
- 项目指南：`AGENTS.md`
