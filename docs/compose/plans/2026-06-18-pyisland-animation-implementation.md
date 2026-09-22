# Pyisland 动效借鉴 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将 Pyisland 网页的 5 项动效/设计技巧（三曲线缓动、Hero 阶梯入场、滚动触发错时 transition、卡片光泽扫过、clamp 流体字号）适配到弦迹 / StringTrace 项目。

**Architecture:** 分 4 阶段递进实施。阶段 1 定义 3 条标准缓动曲线（CSS 变量 + TS 常量双轨）作为地基；阶段 2 用 CSS keyframes + GSAP 触发的混合模式实现 Hero 5 级阶梯入场；阶段 3 新建 IntersectionObserver composable 实现滚动触发 + 错时 transition；阶段 4 为卡片加光泽扫过 + 改造字号变量为 clamp()。每阶段独立提交，可单独 revert。

**Tech Stack:** Vue 3, GSAP, CSS custom properties, IntersectionObserver, TypeScript

**Source Spec:** `docs/compose/plans/2026-06-18-pyisland-animation-design.md`

**Testing:** 项目无测试框架。每个任务用 `npx vue-tsc -b`（类型检查）+ `npm run build`（构建）+ 浏览器视觉验证替代单元测试。

---

## Phase 1: 缓动地基

### Task 1: 新增 3 条缓动曲线 CSS 变量

**Files:**
- Modify: `src/styles/design-tokens.css`（`:root` 段，约第 100-115 行附近的字号变量之前）

**Step 1: 在 `:root` 中添加缓动变量**

在 `src/styles/design-tokens.css` 的 `:root {` 块内，字号变量（`--font-size-sm`）之前插入：

```css
/* ===== 标准缓动曲线 — 全站只允许这 3 条 ===== */
--ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
--ease-standard: cubic-bezier(0.4, 0, 0.2, 1);
```

**Step 2: 验证类型检查通过**

Run: `npx vue-tsc -b`
Expected: 无错误（CSS-only 改动不影响 TS）

**Step 3: 验证构建通过**

Run: `npm run build`
Expected: `✓ built in` 成功

**Step 4: Commit**

```bash
git add src/styles/design-tokens.css
git commit -m "feat: add 3 standard easing curve CSS variables"
```

---

### Task 2: 新建 GSAP ease 常量文件

**Files:**
- Create: `src/styles/easing.ts`

**Step 1: 创建 easing.ts**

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

**Step 2: 验证类型检查通过**

Run: `npx vue-tsc -b`
Expected: 无错误

**Step 3: 验证构建通过**

Run: `npm run build`
Expected: 成功

**Step 4: Commit**

```bash
git add src/styles/easing.ts
git commit -m "feat: add GSAP ease constants aligned with CSS variables"
```

---

## Phase 2: Hero 阶梯入场

### Task 3: HeroSection.vue — 添加 CSS keyframes 阶梯入场

**Files:**
- Modify: `src/components/home/HeroSection.vue`（`<style scoped>` 段）

**Step 1: 添加阶梯入场 CSS**

在 HeroSection.vue 的 `<style scoped>` 中添加（放在现有 `.hero` 相关样式附近）：

```css
/* ===== Hero 阶梯入场动画 ===== */
.hero__badge,
.hero__welcome,
.hero__subtitle,
.hero__signature,
.hero__cta {
  opacity: 0;
  will-change: opacity, transform;
}

.hero--revealed .hero__badge {
  --stagger-distance: 12px;
  animation: hero-in 0.45s var(--ease-out-expo) 0.00s both;
}
.hero--revealed .hero__welcome {
  --stagger-distance: 20px;
  animation: hero-in 0.60s var(--ease-out-expo) 0.08s both;
}
.hero--revealed .hero__subtitle {
  --stagger-distance: 16px;
  animation: hero-in 0.55s var(--ease-out-expo) 0.18s both;
}
.hero--revealed .hero__signature {
  --stagger-distance: 14px;
  animation: hero-in 0.50s var(--ease-out-expo) 0.30s both;
}
.hero--revealed .hero__cta {
  --stagger-distance: 12px;
  animation: hero-in 0.45s var(--ease-out-expo) 0.42s both;
}

@keyframes hero-in {
  from {
    opacity: 0;
    transform: translateY(var(--stagger-distance, 16px));
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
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

**Step 2: 验证类型检查通过**

Run: `npx vue-tsc -b`
Expected: 无错误

**Step 3: 验证构建通过**

Run: `npm run build`
Expected: 成功

> 注：此阶段 CSS 不会自动触发——`.hero--revealed` class 由 Task 4 的 GSAP 逻辑添加。此刻页面加载后 Hero 元素会保持 `opacity: 0`，这是预期的（下一 task 修复触发）。

**Step 4: Commit**

```bash
git add src/components/home/HeroSection.vue
git commit -m "feat: add Hero 5-level stagger entrance CSS keyframes"
```

---

### Task 4: HeroSection.vue — GSAP 触发逻辑改为加 class

**Files:**
- Modify: `src/components/home/HeroSection.vue`（`<script setup>` 段，`setupTitleAnimation` 函数及相关逻辑）

**Step 1: 添加 `.hero--revealed` class 触发**

在 HeroSection.vue 的 `<script setup>` 中：

1. 在文件顶部 import 区添加：
```ts
import { EASE } from '../styles/easing';
```

2. 找到 `setupTitleAnimation` 函数（约第 50-180 行），在函数开头（`if (!heroRef.value) return;` 之后）添加 class 触发：
```ts
// 触发 CSS 阶梯入场动画
const heroEl = heroRef.value.closest('.hero') as HTMLElement | null;
if (heroEl) {
  heroEl.classList.add('hero--revealed');
}
```

3. 调整打字动画的 delay：现有 `setupTitleAnimation` 中 welcome text 的打字动画有 delay。将打字动画的开始时间推迟到 CSS 入场完成后。找到 welcome text 相关的 GSAP tween（包含 `text:` 属性的 tween），将其 `delay` 改为 `0.68`（= 0.08s CSS delay + 0.60s CSS duration）。

> **关键约束**：不修改 `setupTitleAnimation` 的内部逻辑结构，只调整 delay 值和添加 class 触发。现有的 signature 打字动画和 CTA 动画的 delay 也需要相应推迟（在原值基础上 +0.68s，或改为在 welcome 打字完成后触发）。

**Step 2: 验证类型检查通过**

Run: `npx vue-tsc -b`
Expected: 无错误（注意 `erasableSyntaxOnly` — 不能用 enum）

**Step 3: 验证构建通过**

Run: `npm run build`
Expected: 成功

**Step 4: 浏览器视觉验证**

Run: `npm run dev`
- 打开首页，观察 Hero 区：badge→welcome→subtitle→signature→cta 应依次淡入上滑
- 打字动画应在 welcome 元素 CSS 入场完成后开始
- 检查 `prefers-reduced-motion`（浏览器 DevTools → Rendering → 勾选 reduce motion）：所有元素应立即显示

**Step 5: Commit**

```bash
git add src/components/home/HeroSection.vue
git commit -m "feat: trigger Hero stagger entrance via .hero--revealed class"
```

---

### Task 5: HomeView.vue — handleReveal 和 showSplash 改用 class 触发

**Files:**
- Modify: `src/views/HomeView.vue`（`handleReveal` 函数约第 311-365 行，`showSplash` watcher 约第 420-463 行）

**Step 1: 导入 EASE 常量**

在 HomeView.vue `<script setup>` 顶部 import 区添加：
```ts
import { EASE } from '../styles/easing';
```

**Step 2: 改写 `handleReveal` 函数**

现有 `handleReveal` 中有一个 GSAP timeline 动画 Hero content。改为：

1. 保留 `contentRef` 的整体淡入（opacity/y/filter/scale tween）——这个不变
2. 保留 `.site-top-bar` 的入场 tween——缓动改为 `EASE.outExpo`
3. **删除** `.hero__content` 的 GSAP tween（`timeline.fromTo('.hero__content', ...)`）——Hero 入场已由 HeroSection 的 CSS keyframes 接管
4. 保留 dashboard 子元素 stagger tween——缓动改为 `EASE.outExpo`

具体修改 `handleReveal` 函数中的 timeline：

```ts
// 保留这段不变
gsap.fromTo(
  contentRef.value,
  { opacity: 0, y: isMobile ? 16 : 32, filter: isMobile ? 'blur(6px)' : 'blur(10px)', scale: 0.98 },
  {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    scale: 1,
    duration: isMobile ? 0.42 : 0.72,
    ease: EASE.outExpo,  // ← 改这里
    clearProps: 'transform,filter,opacity',
  },
);

const timeline = gsap.timeline({ delay: isMobile ? 0.04 : 0.08 });

timeline.fromTo(
  '.site-top-bar',
  { opacity: 0, y: -14 },
  { opacity: 1, y: 0, duration: 0.36, ease: EASE.outExpo, clearProps: 'transform,opacity' },  // ← 改 ease
  0
);

// 删除 .hero__content 的 tween（HeroSection 的 CSS keyframes 接管）

timeline.fromTo(
  '.home-view__profile > *, .home-view__dashboard-main > *, .home-view__dashboard-side > *',
  { opacity: 0, y: 18 },
  {
    opacity: 1,
    y: 0,
    duration: 0.38,
    stagger: isMobile ? 0.04 : 0.08,
    ease: EASE.outExpo,  // ← 改这里
    clearProps: 'all'
  },
  0.18
);
```

**Step 3: 改写 `showSplash` watcher 中的 timeline**

同样模式：
1. 保留 `contentRef` 整体淡入
2. 保留 `.site-top-bar` tween——缓动改 `EASE.outExpo`
3. **删除** `.hero` 的 GSAP tween——CSS keyframes 接管
4. 保留 dashboard stagger——缓动改 `EASE.outExpo`，删除其中的 `scale: 0.99`（避免 scale）

**Step 4: 验证类型检查通过**

Run: `npx vue-tsc -b`
Expected: 无错误

**Step 5: 验证构建通过**

Run: `npm run build`
Expected: 成功

**Step 6: 浏览器视觉验证**

- 首次加载（无 Splash）：Hero 5 级阶梯入场 + 顶栏 + dashboard 依次出现
- 触发 Splash 路径（清除 localStorage `splash_last_seen` 后刷新）：Splash 消失后同样阶梯入场
- 深色模式下动画正常

**Step 7: Commit**

```bash
git add src/views/HomeView.vue
git commit -m "refactor: HomeView Hero entrance delegates to CSS keyframes, use EASE constants"
```

---

## Phase 3: 滚动触发系统

### Task 6: 新建 useScrollReveal composable

**Files:**
- Create: `src/composables/useScrollReveal.ts`

**Step 1: 创建 composable 文件**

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

    observer = new IntersectionObserver(
      (entries) => {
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
      },
      {
        threshold: opts.threshold,
        rootMargin: opts.rootMargin,
      },
    );

    observer.observe(target.value);
  });

  onUnmounted(() => {
    observer?.disconnect();
    observer = null;
  });

  return { target };
}
```

**Step 2: 验证类型检查通过**

Run: `npx vue-tsc -b`
Expected: 无错误

**Step 3: Commit**

```bash
git add src/composables/useScrollReveal.ts
git commit -m "feat: add useScrollReveal composable with IntersectionObserver"
```

---

### Task 7: 新建 scroll-reveal CSS 并引入

**Files:**
- Create: `src/styles/scroll-reveal.css`
- Modify: `src/main.ts`（添加 import）

**Step 1: 创建 scroll-reveal.css**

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

[data-reveal-stagger].is-revealed > *:nth-child(1) {
  transition-delay: 0ms;
}
[data-reveal-stagger].is-revealed > *:nth-child(2) {
  transition-delay: 80ms;
}
[data-reveal-stagger].is-revealed > *:nth-child(3) {
  transition-delay: 160ms;
}
[data-reveal-stagger].is-revealed > *:nth-child(4) {
  transition-delay: 240ms;
}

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

**Step 2: 在 main.ts 中引入**

在 `src/main.ts` 的 CSS import 区（其他样式 import 附近）添加：
```ts
import './styles/scroll-reveal.css';
```

**Step 3: 验证类型检查通过**

Run: `npx vue-tsc -b`
Expected: 无错误

**Step 4: 验证构建通过**

Run: `npm run build`
Expected: 成功

**Step 5: Commit**

```bash
git add src/styles/scroll-reveal.css src/main.ts
git commit -m "feat: add scroll-reveal CSS with staggered transition timing"
```

---

### Task 8: HomeView.vue — 接入滚动触发到 3 个区块

**Files:**
- Modify: `src/views/HomeView.vue`（`<script setup>` + `<template>`）

**Step 1: 导入 composable**

在 HomeView.vue `<script setup>` import 区添加：
```ts
import { useScrollReveal } from '../composables/useScrollReveal';
```

**Step 2: 创建 3 个 ref**

在 `<script setup>` 中（`highlightsAnchor` ref 附近）添加：
```ts
const { target: profileRevealRef } = useScrollReveal();
const { target: dashboardMainRevealRef } = useScrollReveal();
const { target: dashboardSideRevealRef } = useScrollReveal();
```

**Step 3: 在 template 中绑定 ref 和 data 属性**

修改 `<template>` 中的 3 个区块：

1. ProfileBanner section（约第 593 行）：
```html
<!-- 旧 -->
<section ref="highlightsAnchor" class="home-view__profile">
<!-- 新 -->
<section ref="highlightsAnchor" class="home-view__profile" data-reveal>
```
> 注：`highlightsAnchor` 是现有的 scroll anchor，保留不动。`data-reveal` 触发滚动入场。但 `profileRevealRef` 需要绑定——这里有个冲突：一个元素不能有两个 ref。解决方案：将 `data-reveal` 放在 section 上，但 composable 的 ref 绑定到父级 wrapper 或改用 `data-reveal` 不需要 ref（CSS-only 触发不需要 JS ref）。
>
> **修正**：`useScrollReveal` 需要 ref 来 observe 元素。但 `data-reveal` 的 CSS 触发靠 `.is-revealed` class，这个 class 由 composable 添加。所以必须绑定 ref。对于 `highlightsAnchor` 冲突，方案：将 `data-reveal` 和 composable ref 放在 section 上，`highlightsAnchor` 改为绑定到内部元素或用 `ref` 回调合并。

**实际操作**：对 3 个区块分别处理：

```html
<!-- 1. ProfileBanner -->
<!-- 将 highlightsAnchor ref 移到内部元素，section 用 profileRevealRef -->
<section ref="profileRevealRef" data-reveal class="home-view__profile">
  <div ref="highlightsAnchor"></div>
  <Skeleton v-if="store.loading" ... />
  <ProfileBanner v-else ... />
</section>

<!-- 2. dashboard-main -->
<div ref="dashboardMainRevealRef" data-reveal-stagger class="home-view__dashboard-main">
  ...
</div>

<!-- 3. dashboard-side -->
<aside ref="dashboardSideRevealRef" data-reveal class="home-view__dashboard-side">
  ...
</aside>
```

> 注：`highlightsAnchor` 原来绑定在 section 上用于 `scrollIntoView`。改为内部空 div 后，`handleExplore` 函数中的 `highlightsAnchor.value.scrollIntoView` 仍然有效（空 div 作为锚点）。

**Step 4: 验证类型检查通过**

Run: `npx vue-tsc -b`
Expected: 无错误

**Step 5: 验证构建通过**

Run: `npm run build`
Expected: 成功

**Step 6: 浏览器视觉验证**

Run: `npm run dev`
- 首页加载后向下滚动：ProfileBanner 淡入上滑
- 继续滚动：dashboard-main 的 2 个子元素（BlogPreviewPanel + Timeline entry）依次入场（间隔 80ms）
- dashboard-side 淡入上滑
- opacity 比 transform 慢结束（视觉上"先到位再显形"）
- 滚动回上方再向下，元素不重复触发
- DevTools → Rendering → 勾选 reduce motion：元素立即显示

**Step 7: Commit**

```bash
git add src/views/HomeView.vue
git commit -m "feat: integrate scroll-reveal into HomeView profile, dashboard-main, dashboard-side"
```

---

## Phase 4: 卡片光泽扫过 + clamp 字号

### Task 9: HomeView.vue — 添加 .card-shine 光泽扫过 CSS

**Files:**
- Modify: `src/views/HomeView.vue`（`<style scoped>` 段，在现有 `.card::after` 样式之后）

**Step 1: 添加光泽扫过 CSS**

在 HomeView.vue `<style scoped>` 中，现有 `.home-view :deep(.card::before) { display: none !important; }` 之后添加：

```css
/* ===== 卡片光泽扫过（与 ::after radial glow 叠加）===== */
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
[data-theme='dark'] .home-view :deep(.card.card-shine::before),
.dark-theme .home-view :deep(.card.card-shine::before) {
  background: linear-gradient(
    105deg,
    transparent 40%,
    rgba(255, 255, 255, 0.04) 50%,
    transparent 60%
  );
}
```

**Step 2: 验证构建通过**

Run: `npm run build`
Expected: 成功

**Step 3: Commit**

```bash
git add src/views/HomeView.vue
git commit -m "feat: add card-shine hover sweep effect CSS"
```

---

### Task 10: BlogPreviewPanel + HomeHighlights — 添加 card-shine class

**Files:**
- Modify: `src/components/home/BlogPreviewPanel.vue`
- Modify: `src/components/home/HomeHighlights.vue`

**Step 1: BlogPreviewPanel 卡片加 class**

在 BlogPreviewPanel.vue `<template>` 中，找到卡片容器元素（使用 `card` class 或 ModernCard 组件的位置），添加 `card-shine` class。

> 注：BlogPreviewPanel 使用了 CardCarousel，卡片在 slot 内渲染。需要找到实际的卡片元素（可能是 `ModernCard` 或带 `card` class 的 div）添加 class。实施时先 Read 文件确认实际结构。

**Step 2: HomeHighlights 卡片加 class**

同上，在 HomeHighlights.vue 中找到卡片元素添加 `card-shine` class。

**Step 3: 验证构建通过**

Run: `npm run build`
Expected: 成功

**Step 4: 浏览器视觉验证**

- 鼠标悬停博客卡片：一道光泽从左扫到右（0.6s）
- 光泽与现有 radial glow（鼠标跟随光晕）叠加，不互相干扰
- 深色模式下光泽可见

**Step 5: Commit**

```bash
git add src/components/home/BlogPreviewPanel.vue src/components/home/HomeHighlights.vue
git commit -m "feat: add card-shine class to blog preview and highlights cards"
```

---

### Task 11: design-tokens.css — 字号变量改为 clamp()

**Files:**
- Modify: `src/styles/design-tokens.css`（`:root` 段约第 108-113 行 + `[data-theme="dark"]` 段约第 563-568 行）

**Step 1: 修改 `:root` 中的字号变量**

将以下变量（约第 108-113 行）：
```css
--font-size-sm: 0.875rem;   /* 14px */
--font-size-base: 1rem;     /* 16px */
--font-size-lg: 1.125rem;   /* 18px */
--font-size-xl: 1.25rem;    /* 20px */
--font-size-2xl: 1.5rem;    /* 24px */
--font-size-3xl: 1.875rem;  /* 30px */
```

改为：
```css
--font-size-sm: clamp(0.8125rem, 0.8rem + 0.1vw, 0.875rem);      /* 13-14px */
--font-size-base: 1rem;                                            /* 16px 不变 */
--font-size-lg: clamp(1rem, 0.95rem + 0.3vw, 1.125rem);          /* 16-18px */
--font-size-xl: clamp(1.0625rem, 0.95rem + 0.5vw, 1.25rem);      /* 17-20px */
--font-size-2xl: clamp(1.25rem, 1.05rem + 0.9vw, 1.5rem);        /* 20-24px */
--font-size-3xl: clamp(1.5rem, 1.2rem + 1.4vw, 1.875rem);        /* 24-30px */
```

**Step 2: 修改 `[data-theme="dark"]` 中的字号变量**

将以下变量（约第 563-568 行）：
```css
--font-size-sm: 0.8rem;     /* 12.8px */
--font-size-base: 0.9rem;   /* 14.4px */
--font-size-lg: 1rem;       /* 16px */
--font-size-xl: 1.1rem;     /* 17.6px */
--font-size-2xl: 1.3rem;    /* 20.8px */
--font-size-3xl: 1.6rem;    /* 25.6px */
```

改为（按比例计算 clamp，min/max 对齐现有深色值）：
```css
--font-size-sm: clamp(0.75rem, 0.74rem + 0.08vw, 0.8rem);        /* 12-12.8px */
--font-size-base: 0.9rem;                                          /* 14.4px 不变 */
--font-size-lg: clamp(0.9rem, 0.86rem + 0.25vw, 1rem);           /* 14.4-16px */
--font-size-xl: clamp(0.95rem, 0.86rem + 0.45vw, 1.1rem);        /* 15.2-17.6px */
--font-size-2xl: clamp(1.1rem, 0.95rem + 0.8vw, 1.3rem);         /* 17.6-20.8px */
--font-size-3xl: clamp(1.35rem, 1.1rem + 1.3vw, 1.6rem);         /* 21.6-25.6px */
```

**Step 3: 验证类型检查通过**

Run: `npx vue-tsc -b`
Expected: 无错误

**Step 4: 验证构建通过**

Run: `npm run build`
Expected: 成功

**Step 5: 回归检查清单（浏览器验证）**

Run: `npm run dev`
逐项验证：
- [ ] BlogPreviewPanel 卡片标题在 768px-1024px 宽度下不溢出
- [ ] HomeHighlights 友链卡片文字不截断
- [ ] ProfileBanner 标题在平板宽度下不换行异常
- [ ] Timeline entry 卡片标题不溢出
- [ ] 深色模式下所有字号显示正常
- [ ] 移动端（375px 模拟）字号不过小
- [ ] 字号在 375px-1920px 范围内平滑缩放

**Step 6: Commit**

```bash
git add src/styles/design-tokens.css
git commit -m "feat: convert font-size variables to fluid clamp() values"
```

---

## 完成验证

### Task 12: 全量构建验证 + 最终视觉检查

**Step 1: 全量构建**

Run: `npm run build`
Expected: `vue-tsc -b` 通过 + `vite build` 成功，无错误

**Step 2: 完整视觉验证清单**

Run: `npm run dev:full`（前端 + 后端）

**Hero 阶梯入场：**
- [ ] 首次加载：badge→welcome→subtitle→signature→cta 依次入场
- [ ] Splash 路径：同样阶梯入场
- [ ] 打字动画在 welcome CSS 入场后开始
- [ ] reduced-motion 下立即显示

**滚动触发：**
- [ ] ProfileBanner 滚入时淡入上滑
- [ ] dashboard-main 子元素 stagger 入场
- [ ] dashboard-side 淡入上滑
- [ ] opacity 慢于 transform 结束
- [ ] once: true 不重复触发

**光泽扫过：**
- [ ] 博客卡片悬停有光泽扫过
- [ ] 友链卡片悬停有光泽扫过
- [ ] 与 radial glow 叠加不冲突
- [ ] 深色模式可见

**流体字号：**
- [ ] 375px-1920px 平滑缩放
- [ ] 无文字溢出/截断

**深色模式：**
- [ ] 所有动画正常
- [ ] 光泽效果可见
- [ ] 字号正常

**Step 3: 标记完成**

如果全部通过，实施计划完成。

---

## 文件变更总览

| Task | 文件 | 操作 |
|---|---|---|
| 1 | `src/styles/design-tokens.css` | 修改（+3 CSS 变量） |
| 2 | `src/styles/easing.ts` | 新建 |
| 3 | `src/components/home/HeroSection.vue` | 修改（+CSS keyframes） |
| 4 | `src/components/home/HeroSection.vue` | 修改（GSAP 触发改写） |
| 5 | `src/views/HomeView.vue` | 修改（handleReveal + showSplash 改写） |
| 6 | `src/composables/useScrollReveal.ts` | 新建 |
| 7 | `src/styles/scroll-reveal.css` + `src/main.ts` | 新建 + 修改 |
| 8 | `src/views/HomeView.vue` | 修改（滚动触发接入） |
| 9 | `src/views/HomeView.vue` | 修改（+card-shine CSS） |
| 10 | `src/components/home/BlogPreviewPanel.vue` + `HomeHighlights.vue` | 修改（+class） |
| 11 | `src/styles/design-tokens.css` | 修改（字号 clamp） |
