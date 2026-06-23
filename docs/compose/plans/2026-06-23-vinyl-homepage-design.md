# 黑胶唱片首页重构设计 Spec

> **日期**：2026-06-23
> **状态**：待用户审阅
> **来源**：用户提出将首页从传统纵向滚动重构为黑胶唱片轨道切换交互
> **实施策略**：方案 A 改造版 — wheel 事件劫持 + @vueuse/motion useSpring

---

## 一、背景

当前首页采用传统纵向滚动布局：Hero → ProfileBanner → Dashboard（BlogPreviewPanel + HomeHighlights）→ Timeline entry。用户在 brainstorming 中提出将首页重构为"黑胶唱片"交互模式——滚轮驱动轨道切换，背景唱片同步旋转，Hero 文字首次滚动时 FLIP 飞行到顶栏，并加入颜文字效果。

### 设计决策记录

| # | 决策点 | 用户选择 |
|---|---|---|
| D1 | 板块范围 | 5 轨：Hero / 个人信息 / 博客预览 / 友链区域 / 时间线入口 |
| D2 | 唱片视觉程度 | 真实唱片实体（圆形、纹路、中心标签） |
| D3 | 唱片与内容布局 | 唱片在背景层，内容在前景 |
| D4 | Hero 上浮行为 | FLIP 飞行 + 缩放（@vueuse/motion useSpring） |
| D5 | TabShell 关系 | 移除 TabShell，全部在唱片上（博客/时间线内容直接嵌入轨道） |
| D6 | 移动端方案 | 上下滑动手势替代滚轮 |
| D7 | 博客/时间线处理 | 内容直接嵌入轨道，不再有独立路由 |
| D8 | 颜文字效果 | 板块标识常驻 + 切换时弹出 + 悬停时浮现 |
| D9 | 实现方案 | wheel 事件劫持 + @vueuse/motion useSpring（替代原 GSAP ScrollTrigger 方案） |
| D10 | 动画库 | 全面迁移到 @vueuse/motion，去除 GSAP 依赖 |

---

## 二、架构总览

### 5 轨定义

```
轨道 0: Hero 欢迎区     (｡･ω･｡)  ← 初始位置，无顶栏
轨道 1: 个人信息         (´・ω・`)
轨道 2: 博客预览         (￣▽￣)
轨道 3: 友链区域         (＾▽＾)
轨道 4: 时间线入口       (｡•̀ᴗ-)✧
```

5 轨 × 72° = 360°，唱片旋转一整圈。

### 核心交互流

1. 用户访问 → 看到全屏 Hero（无顶栏，唱片在背景缓慢旋转或静止）
2. 第一次滚动 → Hero 文字 FLIP 飞行到顶栏位置并缩小 → 顶栏浮现 → 唱片旋转 72° → 轨道 1 内容淡入
3. 继续滚动 → 每次吸附到下一轨，唱片旋转 72°，旧内容退出（颜文字弹出），新内容入场
4. 移动端 → 上下滑动手势替代滚轮
5. 触底 → 停在轨道 4，不循环

### 架构变更

- **移除 TabShell / TabBar**：`src/components/layout/TabShell.vue` 和 `TabBar.vue` 删除
- **移除路由**：`/blog`（列表页）和 `/timeline` 路由删除，内容直接嵌入轨道
- **保留路由**：`/blog/:slug`（博客详情页）保留为独立路由
- **首页变为唯一全功能页面**：所有板块在唱片轨道上展示
- `src/App.vue` 移除 TabShell 包裹，直接渲染 HomeView

---

## 三、轨道内容定义

每个轨道是一个全屏区段（`100vh` / `100dvh`），内容在前景居中，唱片在背景。

| 轨道 | 颜文字 | 内容 | 复用组件 |
|---|---|---|---|
| 0 Hero | (｡･ω･｡) | 打字标题 + 副标题 + 签名 + CTA | HeroSection.vue（改造适配 FLIP） |
| 1 个人信息 | (´・ω・`) | 头像、名称、简介、联系方式 | ProfileBanner.vue（保留，适配全屏布局） |
| 2 博客预览 | (￣▽￣) | 最新文章卡片轮播（可内部横向滑动） | BlogPreviewPanel.vue（保留，适配轨道布局） |
| 3 友链 | (＾▽＾) | 友链卡片轮播 + 边缘头像 | HomeHighlights.vue 中友链部分提取 |
| 4 时间线 | (｡•̀ᴗ-)✧ | 时间线入口卡片 + 编年史摘要 | TimelineView 内容嵌入（精简版） |

### 布局约束

- 内容居中 `max-width: 900px`，垂直居中
- 每轨内容不超过一屏高度，避免轨道内部滚动与轨道切换冲突
- 博客预览轨的 CardCarousel 可在轨内横向滑动，不干扰纵向切换
- 轨道内容用 `v-if`/`v-show` 控制显隐，非当前轨道不渲染（性能）

### 轨道间关系

- 触底停在轨道 4，不循环回轨道 0
- 反向滚动（向上）从轨道 1 回到轨道 0 时，FLIP 反向播放，文字从顶栏飞回中心，顶栏淡出

---

## 四、唱片视觉设计

### 视觉规格

- **直径**：`min(120vh, 120vw)` — 大到边缘出屏，只看到弧形纹路
- **位置**：居中，`z-index: 0`，`opacity: 0.15-0.25`（浅色模式）/ `0.25-0.35`（深色模式）
- **纹路**：CSS `repeating-radial-gradient` 模拟黑胶沟槽
- **中心标签**：圆形色块（`border-radius: 50%`），显示当前轨道的颜文字
- **旋转**：`transform: rotate(calc(var(--track-progress) * 360deg))`，GSAP 驱动
- **旋转动画**：`ease: power2.inOut`，`duration: 0.5s`（与 snap 吸附同步）

### 唱片纹路 CSS

```css
.vinyl-disc {
  position: absolute;
  top: 50%;
  left: 50%;
  width: min(120vh, 120vw);
  height: min(120vh, 120vw);
  transform: translate(-50%, -50%) rotate(var(--vinyl-rotation, 0deg));
  border-radius: 50%;
  background:
    repeating-radial-gradient(
      circle,
      transparent 0px,
      transparent 2px,
      rgba(0, 0, 0, 0.03) 2px,
      rgba(0, 0, 0, 0.03) 3px
    ),
    radial-gradient(circle, rgba(0, 0, 0, 0.08) 30%, rgba(0, 0, 0, 0.03) 70%);
  z-index: 0;
  pointer-events: none;
  will-change: transform;
}
```

### 中心标签

```css
.vinyl-disc__label {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: clamp(80px, 12vw, 120px);
  height: clamp(80px, 12vw, 120px);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: clamp(20px, 3vw, 28px);
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  color: white;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.15);
}
```

### 深色模式

```css
[data-theme="dark"] .vinyl-disc {
  opacity: 0.3;
  background:
    repeating-radial-gradient(
      circle,
      transparent 0px,
      transparent 2px,
      rgba(255, 255, 255, 0.02) 2px,
      rgba(255, 255, 255, 0.02) 3px
    ),
    radial-gradient(circle, rgba(255, 255, 255, 0.04) 30%, rgba(255, 255, 255, 0.01) 70%);
}
```

### 轨道指示器

右下角小型 UI，显示当前第几轨/共几轨 + 颜文字：

```
[●○○○○] 1/5  (｡･ω･｡)
```

- 5 个圆点，当前轨为实心 `●`，其余为空心 `○`
- 颜文字在右侧显示
- `position: fixed; bottom: 24px; right: 24px; z-index: 100`
- 移动端 `bottom: 16px; right: 16px`

---

## 五、Hero→顶栏 FLIP 动画

### 初始状态（轨道 0）

- `SiteTopBar` `visibility: hidden` 或 `opacity: 0`
- Hero "欢迎来到..." 大字号居中显示
- Hero 文字元素有唯一标识（`data-flip-target`）便于 FLIP 定位

### 首次滚动（轨道 0→1）

1. 记录 Hero 文字的 `boundingRect`（First 位置）
2. 文字元素移到顶栏位置（Last 位置）——通过改变 DOM 或 CSS class
3. 用 @vueuse/motion 的 `useSpring()` 驱动位置和尺寸的平滑过渡
4. 文字从大字号缩放到顶栏小字号，同时从屏幕中心飞到顶部
5. 顶栏背景淡入（`opacity: 0→1`，`0.4s`）
6. 唱片从 0° 旋转到 72°

### 实现细节

```ts
import { useSpring } from '@vueuse/motion';

// 轨道 0→1 切换时
function heroToTopbar() {
  const heroEl = document.querySelector('[data-flip-target]');
  if (!heroEl) return;
  
  const first = heroEl.getBoundingClientRect();
  // 将 Hero 文字移到顶栏位置（通过 class 切换或 DOM 移动）
  heroEl.classList.add('in-topbar');
  const last = heroEl.getBoundingClientRect();
  
  const deltaX = first.left - last.left;
  const deltaY = first.top - last.top;
  const scaleX = first.width / last.width;
  const scaleY = first.height / last.height;
  
  // 用 Spring 物理驱动 FLIP 动画
  const { x, y, scale } = useSpring({
    x: deltaX,
    y: deltaY,
    scale: Math.max(scaleX, scaleY),
  });
  
  // Spring 从初始偏移位置动画到 0（最终位置）
  x.set(0);
  y.set(0);
  scale.set(1);
}
```

### 反向滚动（轨道 1→0）

- Spring 反向驱动：文字从顶栏飞回屏幕中心并放大
- 顶栏淡出
- 唱片从 72° 反向旋转回 0°

### 约束

- `prefers-reduced-motion`：直接切换，不做 FLIP
- 移动端：FLIP 简化为淡入淡出（移动端计算 FLIP 开销大）
- Hero 打字动画在轨道 0 完成 FLIP 后才触发（与现有逻辑一致）

---

## 六、滚轮交互 + 吸附

### wheel 事件劫持 + useSpring

不依赖 GSAP ScrollTrigger，改用原生 wheel 事件 + @vueuse/motion 的 useSpring 驱动。

```ts
// src/composables/useVinylScroll.ts
import { ref, onMounted, onUnmounted } from 'vue';
import { useSpring } from '@vueuse/motion';

const TOTAL_TRACKS = 5;
const currentTrack = ref(0);
const isTransitioning = ref(false);

// Spring 驱动唱片旋转角度
const { rotate } = useSpring({ rotate: 0 });

function goToTrack(index: number) {
  if (index < 0 || index >= TOTAL_TRACKS || isTransitioning.value) return;
  if (index === currentTrack.value) return;
  
  isTransitioning.value = true;
  currentTrack.value = index;
  rotate.set(index * 72); // 每轨 72°
  
  setTimeout(() => { isTransitioning.value = false; }, 600);
}

function onWheel(e: WheelEvent) {
  e.preventDefault(); // 阻止原生滚动
  if (isTransitioning.value) return;
  
  const direction = e.deltaY > 0 ? 1 : -1;
  goToTrack(currentTrack.value + direction);
}

onMounted(() => {
  window.addEventListener('wheel', onWheel, { passive: false });
});

onUnmounted(() => {
  window.removeEventListener('wheel', onWheel);
});

export { currentTrack, goToTrack, rotate };
```

### 吸附行为

- 用户滚一点 → `onWheel` 判断方向，`goToTrack` 切换到下一轨
- 快速连滚 → `isTransitioning` 防抖，一次只切一轨（600ms 内锁定）
- 触底/触顶 → 停在轨道 4 / 轨道 0，不循环

### 移动端

```ts
let touchStartY = 0;

function onTouchStart(e: TouchEvent) {
  touchStartY = e.touches[0].clientY;
}

function onTouchEnd(e: TouchEvent) {
  const deltaY = touchStartY - e.changedTouches[0].clientY;
  if (Math.abs(deltaY) < 50) return; // 阈值 50px
  
  const direction = deltaY > 0 ? 1 : -1;
  goToTrack(currentTrack.value + direction);
}

onMounted(() => {
  window.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchend', onTouchEnd, { passive: true });
});

onUnmounted(() => {
  window.removeEventListener('touchstart', onTouchStart);
  window.removeEventListener('touchend', onTouchEnd);
});
```

### 与现有 GSAP 的关系

- **移除** `handleReveal()` 和 `showSplash` watcher 中的入场 timeline（轨道切换有专属过渡）
- **移除** `useScrollReveal` composable（被 wheel 事件劫持替代）
- **移除** `scroll-reveal.css` 在 HomeView 中的 `data-reveal` 属性
- **移除** GSAP 依赖（`npm uninstall gsap`），所有动画迁移到 @vueuse/motion + CSS
- 保留 SplashScreen 逻辑（Splash 结束后进入轨道 0）
- 保留 `EASE` 常量（改为 CSS 变量引用，不再需要 GSAP 字符串）

---

## 七、颜文字效果

### 板块标识（常驻）

轨道指示器上常驻显示当前轨道的颜文字：

```
[●○○○○] 1/5  (｡･ω･｡)
```

### 切换弹出动画

轨道切换时：

1. **旧内容退出**：`translateY(-20px) + opacity:0`，`0.3s var(--ease-standard)`
2. **旧颜文字弹出**：从指示器位置 `scale: 1→1.5→0` + `translateY: 0→-30px`，`0.4s var(--ease-spring)`，完成后消失
3. **新内容入场**：`translateY(20px→0) + opacity:0→1`，`0.4s var(--ease-out-expo)`
4. **新颜文字弹入**：`scale: 0→1.2→1` + `translateY: 30px→0`，`0.4s var(--ease-spring)`

### 悬停颜文字

- 鼠标悬停卡片时，旁边浮现对应颜文字小字
- 友链卡片悬停 → `(´・ω・`)` 浮现
- 博客卡片悬停 → `(￣▽￣)` 浮现
- `opacity: 0→0.8`，`0.3s ease`，`font-size: 14px`

### 颜文字列表

| 轨道 | 颜文字 | 说明 |
|---|---|---|
| 0 Hero | (｡･ω･｡) | 温柔欢迎 |
| 1 个人信息 | (´・ω・`) | 略带羞涩 |
| 2 博客 | (￣▽￣) | 满足/开心 |
| 3 友链 | (＾▽＾) | 开心挥手 |
| 4 时间线 | (｡•̀ᴗ-)✧ | 期待/兴奋 |

---

## 八、轨道数据结构

**新建 `src/data/tracks.ts`**：

```ts
export interface TrackConfig {
  id: number;
  title: string;
  kaomoji: string;
  accentColor: string; // CSS 变量引用
}

export const TRACKS: TrackConfig[] = [
  { id: 0, title: '欢迎', kaomoji: '(｡･ω･｡)', accentColor: 'var(--color-primary)' },
  { id: 1, title: '关于我', kaomoji: '(´・ω・`)', accentColor: 'var(--color-secondary)' },
  { id: 2, title: '博客', kaomoji: '(￣▽￣)', accentColor: 'var(--color-accent)' },
  { id: 3, title: '友链', kaomoji: '(＾▽＾)', accentColor: 'var(--color-mint)' },
  { id: 4, title: '编年史', kaomoji: '(｡•̀ᴗ-)✧', accentColor: 'var(--color-primary-light)' },
];
```

---

## 九、文件变更清单

### 新建文件

| 文件 | 用途 |
|---|---|
| `src/composables/useVinylScroll.ts` | wheel 事件劫持 + useSpring 驱动唱片旋转 + 轨道切换 |
| `src/components/home/VinylDisc.vue` | 唱片背景组件（纹路 + 旋转 + 中心标签） |
| `src/components/home/TrackIndicator.vue` | 轨道指示器（进度点 + 颜文字） |
| `src/components/home/KaomojiPop.vue` | 颜文字弹出动画组件 |
| `src/data/tracks.ts` | 轨道配置数据（标题、颜文字、颜色等） |

### 修改文件

| 文件 | 改动 |
|---|---|
| `src/views/HomeView.vue` | 重构为 5 轨道结构，引入 VinylDisc + TrackIndicator + KaomojiPop，移除 scroll-reveal 接入和所有 GSAP 代码，用 @vueuse/motion |
| `src/components/home/HeroSection.vue` | 适配 FLIP 动画（useSpring），移除 GSAP TextPlugin 打字动画（改用纯 JS `requestAnimationFrame` 逐字追加 `textContent`），加 `data-flip-target` |
| `src/components/layout/SiteTopBar.vue` | 初始隐藏，轨道 0→1 切换时淡入；反向滚动时淡出 |
| `src/components/home/BlogPreviewPanel.vue` | 适配轨道内布局（全屏居中，内部横向滑动） |
| `src/components/home/HomeHighlights.vue` | 提取友链部分为独立轨道内容 |
| `src/router/index.ts` | 移除 `/blog` 列表路由和 `/timeline` 路由，移除 `meta.tab`；保留 `/blog/:slug` |
| `src/App.vue` | 移除 TabShell，直接渲染 `<RouterView />` |
| `package.json` | 添加 `@vueuse/motion`，移除 `gsap` |

### 删除文件

| 文件 | 原因 |
|---|---|
| `src/components/layout/TabShell.vue` | 不再需要 Tab 导航 |
| `src/components/layout/TabBar.vue` | 不再需要底部 Tab 栏 |
| `src/styles/easing.ts` | GSAP 常量不再需要（缓动改用 CSS 变量） |

### 暂时保留

| 文件 | 说明 |
|---|---|
| `src/composables/useScrollReveal.ts` | 首页不再使用，但保留供其他页面后续增量迁移 |
| `src/styles/scroll-reveal.css` | 同上 |
| `src/components/common/CardCarousel.vue` | 博客轨和友链轨仍用卡片轮播 |

---

## 十、不在本轮范围内的事项

- **博客详情页 `/blog/:slug`**：保留独立路由，不受影响
- **管理后台 `/admin/*`**：保留独立路由，不受影响
- **SplashScreen**：保留现有逻辑，Splash 结束后进入轨道 0
- **背景图轮播**：保留现有背景图轮播逻辑，但在轨道模式下背景图与唱片分层（背景图在最底层，唱片在背景图上方但在内容下方）
- **深色模式专属动画**：仅确保深色模式下唱片和颜文字正常显示，不新增深色专属动效
- **后端 / API / 数据结构变更**：完全不涉及
- **SEO/Sitemap**：移除 `/blog` 和 `/timeline` 路由后需更新 sitemap 配置，但本轮不包含

---

## 十一、验证标准

### 功能验证

- [ ] 首页加载后显示轨道 0（Hero），无顶栏
- [ ] 第一次向下滚动：Hero 文字 FLIP 飞行到顶栏，顶栏淡入，唱片旋转 72°
- [ ] 继续滚动：依次切换到轨道 1/2/3/4，唱片每次旋转 72°
- [ ] 轨道 4 触底，不再继续向下
- [ ] 反向滚动：从轨道 1 回到轨道 0，FLIP 反向播放，顶栏淡出
- [ ] 移动端：上下滑动手势切换轨道
- [ ] `prefers-reduced-motion`：直接切换，不做 FLIP 和旋转

### 颜文字验证

- [ ] 轨道指示器常驻显示当前轨道颜文字
- [ ] 轨道切换时旧颜文字弹出消失，新颜文字弹入
- [ ] 卡片悬停时浮现对应颜文字

### 视觉验证

- [ ] 唱片背景在浅色模式下可见但不干扰内容
- [ ] 唱片背景在深色模式下更明显
- [ ] 轨道指示器在右下角固定显示
- [ ] 每轨内容不超过一屏高度
- [ ] 博客轨内 CardCarousel 可横向滑动，不干扰纵向切换

### 构建验证

- [ ] `npx vue-tsc -b` 通过
- [ ] `npm run build` 通过
- [ ] 无 `as any` / `@ts-ignore` / `@ts-expect-error`

### 回归验证

- [ ] 博客详情页 `/blog/:slug` 路由正常工作
- [ ] 管理后台 `/admin/*` 路由正常工作
- [ ] 深色模式下所有轨道正常显示
- [ ] 移动端（375px）布局正常

---

## 十二、相关文档

- Pyisland 动效借鉴设计：`docs/compose/plans/2026-06-18-pyisland-animation-design.md`
- Tab 导航重构记录：`docs/tab-navigation-redesign.md`
- 设计系统：`DESIGN_SYSTEM.md`
- 项目指南：`AGENTS.md`
