# 首页现代化重构设计 Spec

> **日期**：2026-06-24
> **状态**：待实施
> **来源**：用户提供完整需求说明书，已确认 TimelineView 恢复

---

## 一、核心基调

- **视觉主题**：「日照金山」— 深邃雪山暗夜紫底色 + 赤橙/暗金环境流光
- **交互核心**：Apple 级果冻回弹贝塞尔曲线 `cubic-bezier(0.34, 1.56, 0.64, 1)`，全站禁用 linear/ease
- **技术驱动**：Scroll-driven 物理级联 + Glassmorphism 毛玻璃质感

---

## 二、全局布局

### 左右非对称画册布局（15% : 85%）

| 区域 | 宽度 | 定位 | 内容 |
|---|---|---|---|
| 左侧锚点区 | 15% | `position: fixed` | 动态琴弦 + 颜文字 |
| 右侧内容区 | 85% | 原生滚动 + `scroll-snap-type: y mandatory` | 5 个 section × 100vh |

### 流体极光背景

- **禁用**轮播图组件，改用纯 CSS `radial-gradient` 绘制 3-4 个光晕（blur 60-80px）
- 呼吸动画：`20s ease-in-out alternate infinite`
- 噪点叠加：`opacity: 0.03` 静态黑白 Noise Base64

---

## 三、核心模块

### 模块 A：动态琴弦（Kinetic String）

- 1px 暗金色基准线贯穿屏幕
- 120px 流光（纯白 + 金黄发光）`translateY` 与 scrollTop 1:1 绑定
- 颜文字伴随流光移动，跨 section 时淡入淡出切换

### 模块 B：飞行标题（Scroll-driven FLIP）

- Hero 标题 "这就是我——翎巡" 居中
- 滚动映射：scale 1→0.4，translate 向左上方
- 85% 时 opacity→0，SiteTopBar 淡入接力
- 纯 JS 数学插值，不用第三方库

### 模块 C：微缩日志卡片（Mini-Changelog）

**毛玻璃参数（严格执行）**：
- 底色：`rgba(10, 10, 10, 0.4)`
- 模糊：`backdrop-filter: blur(24px)`
- 边缘：`border: 1px solid rgba(255, 255, 255, 0.08)`
- 阴影：`box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3)`

**终端隐喻**：
- 红黄绿三圆点 + JetBrains Mono 路径 `~ / 翎巡 / home / update_history`
- 右侧赤橙色 `pulse` 呼吸灯
- 顶部高光呼吸线 `80px × 1px`

**阶梯入场**：3 条日志 80ms / 160ms / 240ms 递增 delay

---

## 四、转场

### View Transitions API

- 卡片点击 → `document.startViewTransition()` → 卡片膨胀铺满全屏
- `view-transition-name: timeline-space-expansion`
- 兼容旧浏览器回退到普通 `router.push()`
- 恢复 `/timeline` 路由 + TimelineView.vue

---

## 五、文件变更清单

### 新建

| 文件 | 用途 |
|---|---|
| `src/components/home/KineticString.vue` | 动态琴弦组件 |
| `src/components/home/MiniChangelog.vue` | 微缩日志卡片（终端风格 + 毛玻璃） |
| `src/components/home/FluidBackground.vue` | 流体极光背景 + 噪点 |
| `src/views/TimelineView.vue` | 恢复时间线页面（View Transitions 目标） |
| `src/composables/useScrollProgress.ts` | 滚动进度物理映射 composable |

### 修改

| 文件 | 改动 |
|---|---|
| `src/views/HomeView.vue` | 15:85 布局 + scroll-snap + 移除轮播图 + 飞行标题 |
| `src/router/index.ts` | 恢复 `/timeline` 路由 |
| `src/styles/design-tokens.css` | 果冻贝塞尔曲线变量 + 暗夜紫色系 |
| `src/components/home/VinylDisc.vue` | 删除（被 KineticString 替代） |

### 删除

| 文件 | 原因 |
|---|---|
| `src/components/home/VinylDisc.vue` | 被动态琴弦替代 |
| `src/components/home/TrackIndicator.vue` | 被动态琴弦颜文字替代 |
