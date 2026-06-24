# 翎巡的避风港 — 首页现代化重构设计 Spec

> **日期**：2026-06-24
> **状态**：已确认，待实施
> **来源**：用户提供的完整需求说明书

---

## 一、项目背景与核心基调

摒弃传统"静态图片堆砌"与"生硬页面跳转"，全面转向 **物理级联驱动 (Scroll-driven)** 与 **高级毛玻璃质感 (Glassmorphism)**。

- **视觉主题**：「日照金山」— 深邃雪山暗夜紫底色，赤橙/暗金色环境流光
- **交互核心**：Apple 级高帧率动效，全站禁用 linear 过渡，统一使用 `cubic-bezier(0.34, 1.56, 0.64, 1)` 果冻回弹

---

## 二、全局布局

### 左右非对称物理画册布局

- **左侧 (15%)**：`position: fixed`，绝对静止，放置"动态琴弦"
- **右侧 (85%)**：接管原生滚动，`scroll-snap-type: y mandatory`，5 个 section 各占 `100vh`

### 流体极光背景与噪点质感

- **禁用轮播图**：移除原有背景图片轮播
- **纯 CSS 流体渐变**：`radial-gradient` 绘制 3-4 个极模糊（blur 60-80px）光晕点（赤橙色与紫色）
- **呼吸动画**：20s `ease-in-out` 无限交替，像极光缓慢收缩旋转
- **噪点叠加**：`opacity: 0.03` 静态黑白噪点 Base64 图

---

## 三、核心模块

### 模块 A：动态琴弦 (Kinetic String) — 左侧 15%

代替黑胶唱片，作为滚动进度指示器。

- **基准线**：1px 宽，贯穿上下，暗金色 10% 透明度
- **物理流光**：120px 长纯白+金黄外圈，`box-shadow` 发光，`translateY` 与 scrollTop 1:1 绑定
- **颜文字伴随**：(｡･ω･｡) 悬浮在流光右侧，跨越 Section 时淡入淡出切换

### 模块 B：飞行标题 (Scroll-driven FLIP) — 右侧主视区

- **初始状态**："这就是我——翎巡" 居中大标题
- **滚动映射**：监听 Hero 滚动百分比 0→1
- **向下滚动**：scale 1→0.4，translate 向左上方
- **滚过 85%**：opacity→0，SiteTopBar 淡入完成视觉接力
- **纯 JS 数学插值**，不使用第三方库

### 模块 C：微缩日志卡片 (Mini-Changelog) — 第五轨

融合终端隐喻与极致毛玻璃。

**毛玻璃参数（严格执行）**：
- 底色：`rgba(10, 10, 10, 0.4)`
- 模糊：`backdrop-filter: blur(24px)`
- 边缘反光：`border: 1px solid rgba(255, 255, 255, 0.08)`
- 弥散阴影：`box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3)`

**高光呼吸线**：顶部中央 80px×1px `linear-gradient(90deg, transparent, rgba(255, 180, 50, 0.6), transparent)`

**Mac 终端控制台**：
- 头部左侧：12px 红黄绿三个控制圆点
- 紧跟等宽字体（JetBrains Mono）路径 `~ / 翎巡 / home / update_history`
- 右侧：赤橙色 `animation: pulse` 呼吸圆点（Live 状态灯）

**阶梯式错落入场**：
- 3 条日志元素递增 `animation-delay`：80ms、160ms、240ms
- 从下往上滑动淡入

---

## 四、动效与转场标准

### 全局果冻贝塞尔曲线

所有卡片弹跳、悬浮放大、按钮点击 `transition` 禁止 `ease`/`linear`：
```css
transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
```

### 沉浸式空间展开转场 (View Transitions API)

点击微缩日志卡片"启动时光机"时，卡片膨胀铺满全屏。

**实现步骤**：
1. HomeView 微缩日志卡片外层：`view-transition-name: timeline-space-expansion;`
2. TimelineView 最外层：相同 CSS 标识
3. 拦截 Vue Router 跳转，封装 `document.startViewTransition()`
4. 全局样式注入形变曲线：
```css
::view-transition-old(timeline-space-expansion),
::view-transition-new(timeline-space-expansion) {
  animation-duration: 0.8s;
  animation-timing-function: cubic-bezier(0.34, 1.56, 0.64, 1);
}
```
5. 兼容旧浏览器：`if (!document.startViewTransition) { router.push(path); }`

---

## 五、文件变更清单

### 新建文件

| 文件 | 用途 |
|---|---|
| `src/components/home/KineticString.vue` | 动态琴弦组件（流光 + 颜文字） |
| `src/components/home/MiniChangelog.vue` | 微缩日志卡片（终端隐喻 + 毛玻璃） |
| `src/components/home/AuroraBackground.vue` | 流体极光背景 + 噪点叠加 |
| `src/views/TimelineView.vue` | 恢复时间线页面（View Transitions 目标） |

### 修改文件

| 文件 | 改动 |
|---|---|
| `src/views/HomeView.vue` | 15:85 左右分栏，移除黑胶唱片/背景轮播，引入 KineticString + MiniChangelog + AuroraBackground，飞行标题 JS 插值 |
| `src/composables/useVinylScroll.ts` | 重命名为 `useScrollProgress.ts`，输出 scrollTop/scrollProgress/currentSection |
| `src/router/index.ts` | 恢复 `/timeline` 路由 |
| `src/styles/design-tokens.css` | 添加 `--ease-jelly: cubic-bezier(0.34, 1.56, 0.64, 1)` 变量 |
| `src/components/layout/SiteTopBar.vue` | 飞行标题接力时淡入 |
| `src/components/home/HeroSection.vue` | 移除 `data-flip-target`，标题改为飞行标题组件接管 |

### 删除文件

| 文件 | 原因 |
|---|---|
| `src/components/home/VinylDisc.vue` | 被 KineticString 替代 |
| `src/components/home/TrackIndicator.vue` | 被 KineticString 的颜文字替代 |
| `src/components/home/KaomojiPop.vue` | 颜文字逻辑合并到 KineticString |

---

## 六、验收标准

- **性能**：背景纯 CSS 渲染，滚动无卡顿。Kinetic String 滚动映射绝对跟手
- **质感**：玻璃卡片暗色背景下透出极光颜色，清晰锐利 1px 白色微光边缘
- **转场**：点击日志卡片不闪烁黑屏，原卡片如弹性物理布料平滑撑开占满屏幕
