# Pyisland 动效借鉴设计 Spec

> **日期**：2026-06-18
> **状态**：待用户审阅
> **来源**：分析 Pyisland.com 网页动效/交互设计，提取可借鉴技巧
> **实施策略**：分层递进（方案 A），4 个阶段按依赖关系推进，每阶段可独立验证

---

## 一、背景

分析 Pyisland.com（Windows 灵动岛项目官网）的动效与界面设计后，提取出 5 项高借鉴度技巧。本 spec 将这 5 项整合为一个分层递进的设计体系，适配本项目（弦迹 / StringTrace）的 Vue 3 + GSAP + PrimeVue 技术栈。

### 借鉴来源与本项目的技术差异

| 维度 | Pyisland | 本项目 |
|---|---|---|
| 框架 | Next.js + React | Vue 3 + PrimeVue |
| 动效 | 纯 CSS keyframes + IntersectionObserver | GSAP timeline + CSS transition |
| 样式 | Tailwind utility | CSS 变量 + scoped styles |
| 主题 | 纯浅色无彩色 | 日照金山暖橙色 + 深色模式 |

### 本项目现有动画状态（阶段 0 基线）

- Hero 入场：GSAP timeline，3 组 stagger（顶栏→hero→dashboard），缓动混用 `power2.out` / `power3.out`
- 卡片悬停：pointer tilt（3D 旋转）+ radial glow（`::after` 伪元素跟随鼠标）
- 滚动触发：无（不存在 IntersectionObserver 系统）
- 缓动曲线：分散，无统一规范
- 字号：`--font-size-*` CSS 变量 + 媒体查询断点
- Tab 切换：CSS transition（`tab-slide`），无 `scale()`

---

## 二、设计决策记录

以下决策在 brainstorming 对话中由用户逐项确认：

| # | 决策点 | 用户选择 |
|---|---|---|
| D1 | 借鉴范围 | 全部 5 项（阶梯入场、光泽扫过、错时 transition、clamp 字号、三曲线缓动） |
| D2 | 实施策略 | 先打地基再做上层（缓动曲线先行，其他依赖它） |
| D3 | 缓动曲线落地方式 | CSS 变量 + TS 常量双轨 |
| D4 | 现有缓动处理 | 增量迁移（新代码强制用标准曲线，旧代码暂不改） |
| D5 | Hero 入场实现方式 | 混合：GSAP 触发 + CSS 动画（GSAP 加 class，CSS keyframes 执行阶梯） |
| D6 | 光泽扫过与现有 hover 关系 | 叠加共存（::before 光泽 + ::after radial glow） |
| D7 | 错时 transition 适用场景 | 仅用于新增的滚动入场 |
| D8 | 滚动触发系统 | 本轮建设（useScrollReveal composable + IntersectionObserver） |
| D9 | clamp() 字号落地方式 | 直接改造现有 `--font-size-*` 变量 |

---

## 三、阶段 1：缓动地基

### 3.1 目标

全站统一为 3 条标准缓动曲线，各有明确分工。新代码强制使用，旧代码增量迁移。

### 3.2 三条标准曲线

| 名称 | CSS 变量值 | 用途 | GSAP 近似常量 |
|---|---|---|---|
| `--ease-out-expo` | `cubic-bezier(0.16, 1, 0.3, 1)` | 入场动画（快进慢停） | `expo.out` |
| `--ease-spring` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | 交互反馈（弹性回弹） | `back.out(1.7)` |
| `--ease-standard` | `cubic-bezier(0.4, 0, 0.2, 1)` | 滚动触发 / 通用过渡 | `power2.inOut` |

> **GSAP 近似说明**：`expo.out` / `back.out(1.7)` / `power2.inOut` 与对应 CSS cubic-bezier 非数学等价，但视觉差异肉眼不可辨。用户已选"双轨"而非"CustomEase 精确复刻"，此近似可接受。

### 3.3 文件变更

**修改 `src/styles/design-tokens.css`** — `:root` 中新增：

```css
/* 标准缓动曲线 — 全站只允许这 3 条 */
--ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
--ease-standard: cubic-bezier(0.4, 0, 0.2, 1);
```

**新建 `src/styles/easing.ts`** — GSAP ease 常量：

```ts
/**
 * 标准缓动常量 — 与 design-tokens.css 中的 --ease-* 变量对齐。
 * 全站 GSAP 动画必须使用这些常量，不要散写 ease 字符串。
 *
 * CSS 变量 ↔ GSAP 映射：
 *   --ease-out-expo  ↔ EASE.outExpo  (入场：快进慢停)
 *   --ease-spring    ↔ EASE.spring   (交互：弹性回弹)
 *   --ease-standard  ↔ EASE.standard (滚动/通用)
 */
export const EASE = {
  outExpo: 'expo.out',
  spring: 'back.out(1.7)',
  standard: 'power2.inOut',
} as const;
```

### 3.4 增量迁移映射表

旧代码接触到的文件顺手替换，不主动全量扫描：

| 旧值 | 新值 | 场景判断 |
|---|---|---|
| `power2.out` | `EASE.outExpo` | 入场场景 |
| `power3.out` | `EASE.outExpo` | 入场场景 |
| `sine.inOut` | `EASE.standard` | 过渡场景 |
| `cubic-bezier(0.34, 1.56, 0.64, 1)` | `var(--ease-spring)` | CSS 中的回弹 |
| 散写的其他 `cubic-bezier(...)` | `var(--ease-standard)` | 按场景判断 |

### 3.5 验证标准

- [ ] `design-tokens.css` 中存在 3 条 `--ease-*` 变量
- [ ] `easing.ts` 导出 `EASE` 常量对象
- [ ] `npm run build` 通过（vue-tsc + vite build）
- [ ] 现有页面视觉无变化（本阶段不改动任何现有动画代码）

---

## 四、阶段 2：Hero 阶梯入场

### 4.1 目标

将 Hero 入场从 GSAP timeline 粗粒度 stagger 升级为 CSS keyframes 5 级阶梯，用 easeOutExpo 缓动，位移量递减营造"层层揭开"节奏。

### 4.2 5 级阶梯规格

对照 HeroSection.vue 实际模板中的 class 名。现有 Hero 区元素：`.hero__badge`（管理后台入口）、`.hero__welcome`（H1 标题+打字动画）、`.hero__subtitle`（描述）、`.hero__signature`（签名+打字）、`.hero__cta`（探索按钮）。

| 级别 | 元素 | 实际 class | 动画时长 | 延迟 | 位移量 |
|---|---|---|---|---|---|
| 1 | 徽章（管理入口） | `.hero__badge` | 0.45s | 0.00s | 12px |
| 2 | 主标题（H1+打字） | `.hero__welcome` | 0.60s | 0.08s | 20px |
| 3 | 描述文字 | `.hero__subtitle` | 0.55s | 0.18s | 16px |
| 4 | 签名区（打字机） | `.hero__signature` | 0.50s | 0.30s | 14px |
| 5 | CTA 探索按钮 | `.hero__cta` | 0.45s | 0.42s | 12px |

> 位移量非严格递减——主标题 20px 最大（视觉焦点），徽章和按钮 12px 最小。Pyisland 风格。
> 注：`.hero__welcome` 包含打字动画（TextPlugin），CSS 入场只控制容器显隐，打字动画在入场完成后由 GSAP 触发（delay 对齐到 0.08s + 0.60s = 0.68s 之后）。

### 4.3 实现方式：混合（GSAP 触发 + CSS 动画）

**CSS 负责"怎么动"**（HeroSection.vue scoped styles）：

```css
.hero__badge,
.hero__welcome,
.hero__subtitle,
.hero__signature,
.hero__cta {
  opacity: 0;
  will-change: opacity, transform;
}

.hero--revealed .hero__badge    { --stagger-distance: 12px; animation: hero-in 0.45s var(--ease-out-expo) 0.00s both; }
.hero--revealed .hero__welcome  { --stagger-distance: 20px; animation: hero-in 0.60s var(--ease-out-expo) 0.08s both; }
.hero--revealed .hero__subtitle { --stagger-distance: 16px; animation: hero-in 0.55s var(--ease-out-expo) 0.18s both; }
.hero--revealed .hero__signature { --stagger-distance: 14px; animation: hero-in 0.50s var(--ease-out-expo) 0.30s both; }
.hero--revealed .hero__cta      { --stagger-distance: 12px; animation: hero-in 0.45s var(--ease-out-expo) 0.42s both; }

@keyframes hero-in {
  from { opacity: 0; transform: translateY(var(--stagger-distance, 16px)); }
  to   { opacity: 1; transform: translateY(0); }
}

@media (prefers-reduced-motion: reduce) {
  .hero--revealed .hero__badge,
  .hero--revealed .hero__welcome,
  .hero--revealed .hero__subtitle,
  .hero--revealed .hero__signature,
  .hero--revealed .hero__cta {
    animation-duration: 0.01ms !important;
  }
}
```

> 注：`.hero__welcome` 的 CSS 入场只控制容器 div 的 opacity/transform。内部的 `.hero__welcome-text` 打字动画由 GSAP 在入场完成后触发，两者不冲突——打字动画操作的是子元素的 textContent，入场动画操作的是父容器的 transform/opacity。

**GSAP 负责"何时动"**：

- 现有 `handleReveal()` 改为：GSAP 给 `.hero` 元素添加 `.hero--revealed` class，CSS 接管动画
- `showSplash` watcher 同样改为加 class 触发
- 打字动画（`setupTitleAnimation()` 的 TextPlugin）在 CSS 入场完成后触发（delay 对齐到 0.08s + 0.60s = 0.68s 之后）
- 顶栏（`.site-top-bar`）和 dashboard 区域的入场保留 GSAP timeline，缓动改用 `EASE.outExpo`

### 4.4 关键约束

- **不碰打字动画逻辑**：`setupTitleAnimation()` 内部逻辑保持原样，只调整触发时机
- **Splash 路径和非 Splash 路径统一**：两个入口都改为加 `.hero--revealed` class
- **dashboard 子元素入场保留 GSAP**：stagger 逻辑不变，缓动改为 `EASE.outExpo`
- **`prefers-reduced-motion`**：CSS keyframes 用媒体查询将 duration 设为 0.01ms

### 4.5 文件变更

| 文件 | 操作 | 说明 |
|---|---|---|
| `src/components/home/HeroSection.vue` | 修改 | 新增 CSS keyframes + `.hero--revealed` 触发逻辑；调整 `setupTitleAnimation` 触发时机 |
| `src/views/HomeView.vue` | 修改 | `handleReveal()` 和 `showSplash` watcher 改为加 class 触发；缓动改用 `EASE.outExpo` |

### 4.6 验证标准

- [ ] 首次加载（无 Splash）：副标题→标题→描述→按钮→metrics 依次入场，间隔约 80-120ms
- [ ] Splash 消失后：同样 5 级阶梯入场
- [ ] 打字动画在标题 CSS 入场完成后开始
- [ ] `prefers-reduced-motion` 下所有元素立即显示
- [ ] 深色模式下入场动画正常
- [ ] 移动端入场动画正常（位移量可适当减小）
- [ ] `npm run build` 通过

---

## 五、阶段 3：滚动触发系统 + 错时 transition

### 5.1 目标

新建 IntersectionObserver 封装 composable，让首页 Hero 以下的区块在滚动进入视口时触发入场动画。入场时 opacity（1s）慢于 transform（0.8s），营造"先到位再完全显现"效果。

### 5.2 新建 composable

**`src/composables/useScrollReveal.ts`**：

```ts
import { onMounted, onUnmounted, ref, type Ref } from 'vue';

interface ScrollRevealOptions {
  /** 视口交叉比例阈值，默认 0.15 */
  threshold?: number;
  /** root margin，默认 '0px 0px -10% 0px'（元素进入视口下方 10% 时触发） */
  rootMargin?: string;
  /** 是否只触发一次，默认 true */
  once?: boolean;
}

/**
 * 附加到元素上，当元素进入视口时添加 .is-revealed class。
 * 配合 CSS [data-reveal] / [data-reveal-stagger] 选择器使用。
 *
 * 用法：
 *   const { target } = useScrollReveal();
 *   // <div ref="target" data-reveal>...</div>
 */
export function useScrollReveal(options?: ScrollRevealOptions): { target: Ref<HTMLElement | null> } {
  const target = ref<HTMLElement | null>(null);
  let observer: IntersectionObserver | null = null;

  const opts = {
    threshold: options?.threshold ?? 0.15,
    rootMargin: options?.rootMargin ?? '0px 0px -10% 0px',
    once: options?.once ?? true,
  };

  onMounted(() => {
    if (!target.value) return;

    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          if (opts.once && observer) {
            observer.unobserve(entry.target);
          }
        } else if (!opts.once) {
          entry.target.classList.remove('is-revealed');
        }
      }
    }, {
      threshold: opts.threshold,
      rootMargin: opts.rootMargin,
    });

    observer.observe(target.value);
  });

  onUnmounted(() => {
    observer?.disconnect();
    observer = null;
  });

  return { target };
}
```

### 5.3 CSS 声明

**新建 `src/styles/scroll-reveal.css`**（在 `main.ts` 中引入）：

```css
/* ===== 滚动入场动画 ===== */

/* 基础入场：单个元素 */
[data-reveal] {
  opacity: 0;
  transform: translateY(20px);
  /* 错时 transition：transform 0.8s 先结束，opacity 1s 后结束 */
  transition:
    opacity 1s var(--ease-standard),
    transform 0.8s var(--ease-standard);
}
[data-reveal].is-revealed {
  opacity: 1;
  transform: none;
}

/* Stagger 入场：子元素依次出现 */
[data-reveal-stagger] > * {
  opacity: 0;
  transform: translateY(14px);
  transition:
    opacity 1s var(--ease-standard),
    transform 0.8s var(--ease-standard);
}
[data-reveal-stagger].is-revealed > * {
  opacity: 1;
  transform: none;
}
[data-reveal-stagger].is-revealed > *:nth-child(1) { transition-delay: 0ms; }
[data-reveal-stagger].is-revealed > *:nth-child(2) { transition-delay: 80ms; }
[data-reveal-stagger].is-revealed > *:nth-child(3) { transition-delay: 160ms; }
[data-reveal-stagger].is-revealed > *:nth-child(4) { transition-delay: 240ms; }

/* 无障碍：尊重 reduced-motion */
@media (prefers-reduced-motion: reduce) {
  [data-reveal],
  [data-reveal-stagger] > * {
    opacity: 1 !important;
    transform: none !important;
    transition: none !important;
  }
}
```

### 5.4 HomeView 接入点

| 区块 | 选择器 | 方式 | 效果 |
|---|---|---|---|
| ProfileBanner | `.home-view__profile` | `data-reveal` | 滚入时淡入上滑 |
| BlogPreviewPanel + Timeline entry | `.home-view__dashboard-main` | `data-reveal-stagger` | 2 个子元素依次入场 |
| HomeHighlights | `.home-view__dashboard-side` | `data-reveal` | 滚入时淡入上滑 |

接入方式：HomeView 调用 `useScrollReveal()` 三次，每次返回一个 `target` ref 绑定到一个区块元素。3 个 IntersectionObserver 各观察一个元素，性能开销可接受（3 个 observer << 性能阈值）。

```ts
// HomeView.vue <script setup>
const { target: profileRef } = useScrollReveal();
const { target: dashboardMainRef } = useScrollReveal();
const { target: dashboardSideRef } = useScrollReveal();
```

```html
<!-- HomeView.vue <template> -->
<section ref="profileRef" data-reveal class="home-view__profile">...</section>
<div ref="dashboardMainRef" data-reveal-stagger class="home-view__dashboard-main">...</div>
<aside ref="dashboardSideRef" data-reveal class="home-view__dashboard-side">...</aside>
```

### 5.5 关键约束

- **不替换 Hero 入场**：Hero 用阶段 2 的 CSS keyframes，不用滚动触发（Hero 在首屏，不需要 IntersectionObserver）
- **与现有 GSAP timeline 不冲突**：现有 `handleReveal()` 动画的是 Hero + 顶栏，滚动触发系统管的是 Hero 以下的区块。两者作用域不重叠
- **BlogListView 和 TimelineView 暂不接入**：本轮只管首页，后续作为增量迁移的一部分
- **首屏可见区域不触发滚动动画**：如果元素在页面加载时已在视口内，IntersectionObserver 会立即触发，效果等同于入场动画（可接受）

### 5.6 文件变更

| 文件 | 操作 | 说明 |
|---|---|---|
| `src/composables/useScrollReveal.ts` | **新建** | IntersectionObserver 封装 |
| `src/styles/scroll-reveal.css` | **新建** | 滚动入场 CSS |
| `src/main.ts` | 修改 | 引入 `scroll-reveal.css` |
| `src/views/HomeView.vue` | 修改 | 3 个区块加 `data-reveal` 属性 + composable 接入 |

### 5.7 验证标准

- [ ] 首页加载时，ProfileBanner / BlogPreviewPanel / HomeHighlights 在滚动到可见区域时触发淡入上滑
- [ ] Stagger 区块的子元素依次出现（间隔 80ms）
- [ ] opacity 比 transform 慢结束（视觉上"先到位再显形"）
- [ ] `prefers-reduced-motion` 下元素立即显示
- [ ] 滚动回上方再向下，元素不重复触发动画（once: true）
- [ ] 深色模式下动画正常
- [ ] `npm run build` 通过

---

## 六、阶段 4：卡片光泽扫过 + clamp() 流体字号

### 6.1 目标

为卡片增加悬停光泽扫过效果（与现有 radial glow 叠加）；将字号变量改为 clamp() 实现流体缩放。

### 6.2 卡片光泽扫过

**冲突点**：HomeView.vue 第 813 行有 `.home-view :deep(.card::before) { display: none !important; }`，屏蔽了默认 `::before`。不能直接复用。

**解决方案**：用 `.card-shine` 专属 class 标记，通过更高优先级重新启用 `::before`：

```css
.home-view :deep(.card.card-shine::before) {
  display: block !important;
  content: '';
  position: absolute;
  top: 0;
  left: -100%;
  width: 100%;
  height: 100%;
  background: linear-gradient(
    105deg,
    transparent 40%,
    rgba(255, 255, 255, 0.06) 50%,
    transparent 60%
  );
  transition: left 0.6s var(--ease-standard);
  pointer-events: none;
  border-radius: inherit;
  z-index: 0;
}

.home-view :deep(.card.card-shine:hover::before) {
  left: 100%;
}

/* 深色模式：光泽更明显 */
[data-theme="dark"] .home-view :deep(.card.card-shine::before) {
  background: linear-gradient(
    105deg,
    transparent 40%,
    rgba(255, 255, 255, 0.04) 50%,
    transparent 60%
  );
}
```

**与现有 `::after` 的层叠关系**：
- `::before`：z-index 0，光泽扫过，在内容下方
- `::after`：z-index auto，radial glow 跟随鼠标，在内容上方但 `pointer-events: none`
- 两者不冲突

**接入点**：BlogPreviewPanel 和 HomeHighlights 的卡片添加 `card-shine` class。通用 `.card` 不受影响。

### 6.3 clamp() 流体字号

**直接改造现有变量**（用户选择 D9）：

以下为 `:root`（浅色模式）中的变量。深色模式（`[data-theme="dark"]`）中的变量值不同，本阶段同步改造但缩放幅度按比例对应。

| 变量 | 旧值（:root） | 旧值（dark） | 新值（:root） | 说明 |
|---|---|---|---|---|
| `--font-size-sm` | `0.875rem` (14px) | `0.8rem` (12.8px) | `clamp(0.8125rem, 0.8rem + 0.1vw, 0.875rem)` | 微幅缩放 |
| `--font-size-base` | `1rem` (16px) | `0.9rem` (14.4px) | 不变 | 基准不动，保证正文可读性 |
| `--font-size-lg` | `1.125rem` (18px) | `1rem` (16px) | `clamp(1rem, 0.95rem + 0.3vw, 1.125rem)` | 小幅缩放 |
| `--font-size-xl` | `1.25rem` (20px) | `1.1rem` (17.6px) | `clamp(1.0625rem, 0.95rem + 0.5vw, 1.25rem)` | 中幅缩放 |
| `--font-size-2xl` | `1.5rem` (24px) | `1.3rem` (20.8px) | `clamp(1.25rem, 1.05rem + 0.9vw, 1.5rem)` | 大幅缩放 |
| `--font-size-3xl` | `1.875rem` (30px) | `1.6rem` (25.6px) | `clamp(1.5rem, 1.2rem + 1.4vw, 1.875rem)` | 最大缩放幅度 |

> 注：新值的 min/max 严格对齐现有固定值，确保不会比当前更大或更小。中间的 vw 系数控制缩放斜率。深色模式的 clamp() 值需按比例单独计算，不能直接复用浅色模式的值。

**原则**：
- `--font-size-base` 保持 `1rem` 不变（正文不能缩放，影响可读性）
- `--font-size-sm` 变化极小（小字号缩放无视觉意义，但保持一致性）
- 大字号（xl/2xl/3xl）缩放幅度大，这是流体字号的视觉价值所在

### 6.4 回归检查清单

因为直接改现有变量，实施后必须验证：

- [ ] BlogPreviewPanel 卡片标题在 768px-1024px 宽度下不溢出
- [ ] HomeHighlights 友链卡片文字不截断
- [ ] ProfileBanner 标题在平板宽度下不换行异常
- [ ] Timeline entry 卡片标题不溢出
- [ ] 深色模式下所有字号显示正常
- [ ] 移动端（375px）字号不过小
- [ ] `npm run build`（vue-tsc + vite build）通过

### 6.5 文件变更

| 文件 | 操作 | 说明 |
|---|---|---|
| `src/styles/design-tokens.css` | 修改 | 5 个字号变量改为 clamp() |
| `src/views/HomeView.vue` | 修改 | 新增 `.card-shine` CSS + 深色模式变体 |
| `src/components/home/BlogPreviewPanel.vue` | 修改 | 卡片加 `card-shine` class |
| `src/components/home/HomeHighlights.vue` | 修改 | 卡片加 `card-shine` class |

### 6.6 验证标准

- [ ] 卡片悬停时有光泽从左扫到右（0.6s）
- [ ] 光泽与现有 radial glow 叠加，不互相干扰
- [ ] 深色模式下光泽效果可见
- [ ] 字号在 375px-1920px 范围内平滑缩放
- [ ] 回归检查清单全部通过
- [ ] `npm run build` 通过

---

## 七、整体文件变更清单

| 文件 | 阶段 | 操作 | 说明 |
|---|---|---|---|
| `src/styles/design-tokens.css` | 1, 4 | 修改 | 新增 3 条缓动变量 + 改造 5 个字号变量 |
| `src/styles/easing.ts` | 1 | **新建** | GSAP ease 常量 |
| `src/components/home/HeroSection.vue` | 2 | 修改 | CSS keyframes + `.hero--revealed` 触发 |
| `src/views/HomeView.vue` | 2, 3, 4 | 修改 | Hero 触发改写 + 滚动接入 + `.card-shine` CSS |
| `src/composables/useScrollReveal.ts` | 3 | **新建** | IntersectionObserver 封装 |
| `src/styles/scroll-reveal.css` | 3 | **新建** | 滚动入场 CSS |
| `src/main.ts` | 3 | 修改 | 引入 scroll-reveal.css |
| `src/components/home/BlogPreviewPanel.vue` | 4 | 修改 | 加 `card-shine` class |
| `src/components/home/HomeHighlights.vue` | 4 | 修改 | 加 `card-shine` class |

**总计**：7 个文件修改 + 2 个文件新建。不涉及后端、路由、数据结构。

---

## 八、阶段间依赖与执行顺序

```
阶段 1（缓动地基）
  ↓ 必须先完成
阶段 2（Hero 阶梯入场）── 依赖 --ease-out-expo
  ↓ 可并行
阶段 3（滚动触发系统）── 依赖 --ease-standard
  ↓ 可并行
阶段 4（光泽扫过 + clamp）── 依赖 --ease-standard
```

- 阶段 1 必须最先完成
- 阶段 2、3、4 理论上可并行，但建议按顺序执行（降低同时改 HomeView.vue 的合并冲突风险）
- 每阶段一个独立 git commit，出问题可单独 revert

---

## 九、不在本轮范围内的事项

以下事项明确排除，避免范围蔓延：

- **BlogListView / TimelineView 滚动入场**：后续增量迁移
- **现有缓动全量替换**：仅新代码强制使用标准曲线，旧代码增量迁移
- **CustomEase 精确复刻**：使用 GSAP 近似值，不引入 CustomEase 插件
- **深色模式专属动画调整**：仅确保深色模式下动画正常工作，不新增深色专属动效
- **后端 / API / 数据结构变更**：完全不涉及
- **新组件创建**（除 composable 和 CSS 文件外）：不创建新 Vue 组件，只修改现有组件

---

## 十、相关文档

- Pyisland 分析报告：本对话前序分析
- Tab 导航重构记录：`docs/tab-navigation-redesign.md`
- 设计系统：`DESIGN_SYSTEM.md`
- 项目指南：`AGENTS.md`
