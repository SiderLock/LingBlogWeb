# 翎巡的避风港 — 首页现代化重构设计 Spec

> **日期**：2026-06-24
> **状态**：待实施
> **来源**：用户提供完整需求说明书
> **核心基调**：物理级联驱动 (Scroll-driven) + 高级毛玻璃质感 (Glassmorphism)

---

## 一、项目背景

摒弃"静态图片堆砌"与"生硬页面跳转"，全面转向 Scroll-driven + Glassmorphism。视觉主题「日照金山」：深邃雪山暗夜紫底色 + 赤橙/暗金环境流光。全站禁用 linear 过渡，统一使用 `cubic-bezier(0.34, 1.56, 0.64, 1)` 果冻回弹曲线。

---

## 二、全局布局

### 左右非对称画册布局

- **左侧（15%）**：`position: fixed`，绝对静止，放置"动态琴弦"
- **右侧（85%）**：接管原生滚动，`scroll-snap-type: y mandatory`，5 个 section 各占 `100vh`

### 流体极光背景

- **禁用轮播图**，全面移除背景图片轮播
- 纯 CSS `radial-gradient` 绘制 3-4 个光晕点（赤橙+紫色），`filter: blur(60-80px)`
- 20s `ease-in-out` 无限交替呼吸动画
- 叠加 `opacity: 0.03` 静态噪点（Base64 SVG Noise）

---

## 三、核心模块

### 模块 A：动态琴弦（Kinetic String）— 左侧 15%

代替黑胶唱片，作为滚动进度指示器。

- **基准线**：1px 宽，暗金色 10% 透明度，贯穿屏幕
- **流光跟手**：120px 纯白+金黄流光（box-shadow 发光），`translateY` 与 `scrollTop` 1:1 物理绑定
- **颜文字伴随**：(｡･ω･｡) 悬浮在流光右侧，跨 Section 时淡入淡出切换

### 模块 B：飞行标题（Scroll-driven FLIP）— 右侧主视区

- 纯 JS 数学插值，不使用第三方库
- 监听第一屏滚动百分比 0→1
- `scale` 1→0.4，`translate` 向左上方
- 滚过 85% 时 `opacity→0`，SiteTopBar 淡入完成视觉接力

### 模块 C：微缩日志卡片（Mini-Changelog）— 第五轨

极致毛玻璃 + 终端隐喻。

**毛玻璃参数（严格执行）**：
- 底色 `rgba(10, 10, 10, 0.4)`
- `backdrop-filter: blur(24px)`
- `border: 1px solid rgba(255, 255, 255, 0.08)`
- `box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3)`

**细节**：
- 顶部 80px 高光呼吸线 `linear-gradient(90deg, transparent, rgba(255, 180, 50, 0.6), transparent)`
- Mac 终端头部：红黄绿三圆点 + JetBrains Mono 路径 + 赤橙 pulse 呼吸灯
- 阶梯入场：80ms / 160ms / 240ms 递增 delay，从下滑入淡入

---

## 四、动效标准

### 全局果冻曲线

所有弹跳/悬浮/点击 transition 禁用 ease/linear，统一：
```css
transition-timing-function: cubic-bezier(0.34, 1.56, 0.64, 1);
```

### View Transitions API（核心大招）

点击微缩日志卡片"启动时光机"时实现沉浸式空间展开转场。

```js
function navigateWithTransition(path) {
  if (!document.startViewTransition) {
    router.push(path); // 兼容
    return;
  }
  document.startViewTransition(async () => {
    router.push(path);
    await router.isReady();
  });
}
```

```css
::view-transition-old(timeline-space-expansion),
::view-transition-new(timeline-space-expansion) {
  animation-duration: 0.8s;
  animation-timing-function: cubic-bezier(0.34, 1.56, 0.64, 1);
}
```

---

## 五、文件变更清单

### 新建

| 文件 | 用途 |
|---|---|
| `src/components/home/KineticString.vue` | 动态琴弦组件 |
| `src/components/home/AuroraBackground.vue` | 流体极光背景 |
| `src/components/home/FlyingTitle.vue` | 飞行标题 |
| `src/components/home/MiniChangelog.vue` | 微缩日志卡片 |
| `src/composables/useScrollProgress.ts` | 滚动进度映射 composable |
| `src/views/TimelineView.vue` | 恢复时间线页面（View Transitions 目标） |

### 修改

| 文件 | 改动 |
|---|---|
| `src/views/HomeView.vue` | 重构为 15:85 布局，移除背景轮播，移除 VinylDisc，引入新组件 |
| `src/router/index.ts` | 恢复 `/timeline` 路由 |
| `src/styles/design-tokens.css` | 添加 `--ease-jelly` 变量 |
| `src/App.vue` | 注入 View Transitions API 全局样式 |

### 删除

| 文件 | 原因 |
|---|---|
| `src/components/home/VinylDisc.vue` | 被 KineticString 替代 |
| `src/components/home/TrackIndicator.vue` | 被 KineticString 替代 |

### 保留

- `KaomojiPop.vue` — 颜文字弹出动画仍需要
- `SplashScreen.vue` — 开屏动画保留
- `tracks.ts` — 轨道配置数据保留

---

## 六、验收标准

1. **性能**：背景纯 CSS 渲染，滚动不卡顿。Kinetic String 绝对跟手
2. **质感**：玻璃卡片在暗色背景下透出极光颜色，1px 白色微光边缘清晰锐利
3. **转场**：点击日志卡片时卡片像弹性物理布料平滑撑开全屏，不闪烁黑屏
4. **曲线**：所有弹跳/悬浮/点击使用 `cubic-bezier(0.34, 1.56, 0.64, 1)`
5. **构建**：`npx vue-tsc -b` + `npm run build` 通过
