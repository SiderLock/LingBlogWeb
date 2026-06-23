# 黑胶唱片首页重构 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将首页从传统纵向滚动重构为黑胶唱片轨道切换交互——5 轨（Hero/个人信息/博客/友链/时间线），wheel 事件劫持 + @vueuse/motion useSpring 驱动，唱片背景旋转，Hero FLIP 飞行到顶栏，颜文字效果，移除 TabShell/TabBar，全面迁移 GSAP 到 @vueuse/motion。

**Architecture:** 首页变为唯一的全功能页面，5 个全屏轨道通过 wheel 事件 + useSpring 切换。背景层唱片旋转，前景层内容过渡。Hero 文字首次滚动时 FLIP 飞行到顶栏。TabShell/TabBar 删除，/blog 和 /timeline 路由删除（内容嵌入轨道）。

**Tech Stack:** Vue 3, @vueuse/motion, CSS custom properties, TypeScript

**Source Spec:** `docs/compose/plans/2026-06-23-vinyl-homepage-design.md`

**Testing:** 项目无测试框架。每个任务用 `npx vue-tsc -b`（类型检查）+ `npm run build`（构建）+ 浏览器视觉验证。

---

## Phase 1: 基础设施（依赖安装 + 数据结构）

### Task 1: 安装 @vueuse/motion，卸载 gsap

**Files:**
- Modify: `package.json`

**Step 1: 安装 @vueuse/motion**

Run: `npm install @vueuse/motion`

**Step 2: 卸载 gsap**

Run: `npm uninstall gsap`

**Step 3: 验证构建**

Run: `npx vue-tsc -b && npm run build`
Expected: 构建失败（因为现有代码引用了 gsap）。这是预期的——后续 task 会修复所有 gsap 引用。

**Step 4: Commit**

```bash
git add package.json package-lock.json
git commit -m "deps: add @vueuse/motion, remove gsap"
```

> 注：此 commit 后构建会失败，直到 Phase 2 完成所有 gsap 引用迁移。

---

### Task 2: 创建轨道配置数据

**Files:**
- Create: `src/data/tracks.ts`

**Step 1: 创建 tracks.ts**

```ts
export interface TrackConfig {
  id: number;
  title: string;
  kaomoji: string;
  accentColor: string;
}

export const TRACKS: TrackConfig[] = [
  { id: 0, title: '欢迎', kaomoji: '(｡･ω･｡)', accentColor: 'var(--color-primary)' },
  { id: 1, title: '关于我', kaomoji: '(´・ω・`)', accentColor: 'var(--color-secondary)' },
  { id: 2, title: '博客', kaomoji: '(￣▽￣)', accentColor: 'var(--color-accent)' },
  { id: 3, title: '友链', kaomoji: '(＾▽＾)', accentColor: 'var(--color-mint)' },
  { id: 4, title: '编年史', kaomoji: '(｡•̀ᴗ-)✧', accentColor: 'var(--color-primary-light)' },
];

export const TOTAL_TRACKS = TRACKS.length;
export const DEGREES_PER_TRACK = 360 / TOTAL_TRACKS; // 72
```

**Step 2: Commit**

```bash
git add src/data/tracks.ts
git commit -m "feat: add track configuration data with kaomoji"
```

---

## Phase 2: 核心 Composable（useVinylScroll）

### Task 3: 创建 useVinylScroll composable

**Files:**
- Create: `src/composables/useVinylScroll.ts`

**Step 1: 创建 composable**

```ts
import { ref, onMounted, onUnmounted } from 'vue';
import { TOTAL_TRACKS, DEGREES_PER_TRACK } from '../data/tracks';

const currentTrack = ref(0);
const isTransitioning = ref(false);
const vinylRotation = ref(0);

// 回调函数，由 HomeView 注入
let onTrackChange: ((newTrack: number, oldTrack: number) => void) | null = null;

function setOnTrackChange(cb: (newTrack: number, oldTrack: number) => void) {
  onTrackChange = cb;
}

function goToTrack(index: number) {
  if (index < 0 || index >= TOTAL_TRACKS) return;
  if (isTransitioning.value) return;
  if (index === currentTrack.value) return;

  const oldTrack = currentTrack.value;
  isTransitioning.value = true;
  currentTrack.value = index;
  vinylRotation.value = index * DEGREES_PER_TRACK;

  onTrackChange?.(index, oldTrack);

  setTimeout(() => {
    isTransitioning.value = false;
  }, 600);
}

// wheel 事件处理
function onWheel(e: WheelEvent) {
  e.preventDefault();
  if (isTransitioning.value) return;

  const direction = e.deltaY > 0 ? 1 : -1;
  goToTrack(currentTrack.value + direction);
}

// 移动端触摸
let touchStartY = 0;

function onTouchStart(e: TouchEvent) {
  touchStartY = e.touches[0].clientY;
}

function onTouchEnd(e: TouchEvent) {
  const deltaY = touchStartY - e.changedTouches[0].clientY;
  if (Math.abs(deltaY) < 50) return;

  const direction = deltaY > 0 ? 1 : -1;
  goToTrack(currentTrack.value + direction);
}

export function useVinylScroll() {
  onMounted(() => {
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
  });

  onUnmounted(() => {
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('touchstart', onTouchStart);
    window.removeEventListener('touchend', onTouchEnd);
  });

  return {
    currentTrack,
    isTransitioning,
    vinylRotation,
    goToTrack,
    setOnTrackChange,
  };
}
```

**Step 2: 验证类型**

Run: `npx vue-tsc -b`
Expected: 可能失败（其他文件引用 gsap）。此 task 只验证新文件无类型错误。

**Step 3: Commit**

```bash
git add src/composables/useVinylScroll.ts
git commit -m "feat: add useVinylScroll composable with wheel hijack + touch"
```

---

## Phase 3: 新组件（唱片 + 指示器 + 颜文字）

### Task 4: 创建 VinylDisc 唱片组件

**Files:**
- Create: `src/components/home/VinylDisc.vue`

**Step 1: 创建组件**

```vue
<script setup lang="ts">
import { computed } from 'vue';
import { TRACKS, DEGREES_PER_TRACK } from '../../data/tracks';

interface Props {
  currentTrack: number;
  vinylRotation: number;
}

const props = defineProps<Props>();

const currentKaomoji = computed(() => TRACKS[props.currentTrack]?.kaomoji ?? '');
</script>

<template>
  <div
    class="vinyl-disc"
    :style="{ transform: `translate(-50%, -50%) rotate(${vinylRotation}deg)` }"
  >
    <div class="vinyl-disc__label">
      <span class="vinyl-disc__kaomoji">{{ currentKaomoji }}</span>
    </div>
  </div>
</template>

<style scoped>
.vinyl-disc {
  position: absolute;
  top: 50%;
  left: 50%;
  width: min(120vh, 120vw);
  height: min(120vh, 120vw);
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
  transition: transform 0.5s cubic-bezier(0.4, 0, 0.2, 1);
  opacity: 0.2;
}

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
  font-size: clamp(16px, 2.5vw, 24px);
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  color: white;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.15);
}

.vinyl-disc__kaomoji {
  /* 反向旋转抵消唱片旋转，保持颜文字正向 */
  display: block;
  transform: rotate(calc(-1 * var(--vinyl-rotation, 0deg)));
}

/* 深色模式 */
:global([data-theme="dark"]) .vinyl-disc {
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
</style>
```

> 注：颜文字需要反向旋转抵消唱片旋转，否则文字会跟着转。通过 CSS 变量 `--vinyl-rotation` 实现。

**Step 2: Commit**

```bash
git add src/components/home/VinylDisc.vue
git commit -m "feat: add VinylDisc background component with grooves and kaomoji label"
```

---

### Task 5: 创建 TrackIndicator 轨道指示器

**Files:**
- Create: `src/components/home/TrackIndicator.vue`

**Step 1: 创建组件**

```vue
<script setup lang="ts">
import { TRACKS } from '../../data/tracks';

interface Props {
  currentTrack: number;
}

defineProps<Props>();
</script>

<template>
  <div class="track-indicator">
    <div class="track-indicator__dots">
      <span
        v-for="track in TRACKS"
        :key="track.id"
        class="track-indicator__dot"
        :class="{ 'track-indicator__dot--active': track.id === currentTrack }"
      />
    </div>
    <span class="track-indicator__count">{{ currentTrack + 1 }}/{{ TRACKS.length }}</span>
    <span class="track-indicator__kaomoji">{{ TRACKS[currentTrack]?.kaomoji }}</span>
  </div>
</template>

<style scoped>
.track-indicator {
  position: fixed;
  bottom: 24px;
  right: 24px;
  z-index: 100;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: rgba(255, 255, 255, 0.8);
  backdrop-filter: blur(12px);
  border-radius: 20px;
  border: 1px solid rgba(0, 0, 0, 0.06);
  font-size: 13px;
  color: var(--color-text-secondary);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.track-indicator__dots {
  display: flex;
  gap: 4px;
}

.track-indicator__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-text-tertiary);
  opacity: 0.3;
  transition: all 0.3s ease;
}

.track-indicator__dot--active {
  opacity: 1;
  background: var(--color-primary);
  transform: scale(1.2);
}

.track-indicator__count {
  font-variant-numeric: tabular-nums;
  min-width: 24px;
  text-align: center;
}

.track-indicator__kaomoji {
  font-size: 14px;
}

/* 深色模式 */
:global([data-theme="dark"]) .track-indicator {
  background: rgba(36, 31, 26, 0.8);
  border-color: rgba(255, 255, 255, 0.1);
  color: var(--color-text-secondary);
}

@media (max-width: 768px) {
  .track-indicator {
    bottom: 16px;
    right: 16px;
    padding: 6px 10px;
    font-size: 12px;
  }
}
</style>
```

**Step 2: Commit**

```bash
git add src/components/home/TrackIndicator.vue
git commit -m "feat: add TrackIndicator with dots, count, and kaomoji"
```

---

### Task 6: 创建 KaomojiPop 颜文字弹出组件

**Files:**
- Create: `src/components/home/KaomojiPop.vue`

**Step 1: 创建组件**

```vue
<script setup lang="ts">
import { ref, watch } from 'vue';

interface Props {
  kaomoji: string;
  trigger: number; // 变化时触发弹出动画
}

const props = defineProps<Props>();
const isVisible = ref(false);
const animating = ref(false);

watch(() => props.trigger, () => {
  if (animating.value) return;
  animating.value = true;
  isVisible.value = true;

  setTimeout(() => {
    isVisible.value = false;
    setTimeout(() => { animating.value = false; }, 300);
  }, 400);
});
</script>

<template>
  <Transition name="kaomoji-pop">
    <span v-if="isVisible" class="kaomoji-pop">{{ kaomoji }}</span>
  </Transition>
</template>

<style scoped>
.kaomoji-pop {
  position: fixed;
  bottom: 80px;
  right: 24px;
  font-size: 24px;
  z-index: 101;
  pointer-events: none;
}

.kaomoji-pop-enter-active {
  animation: kaomoji-in 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.kaomoji-pop-leave-active {
  animation: kaomoji-out 0.3s ease-in forwards;
}

@keyframes kaomoji-in {
  0% {
    opacity: 0;
    transform: translateY(30px) scale(0);
  }
  60% {
    transform: translateY(-5px) scale(1.2);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes kaomoji-out {
  0% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  100% {
    opacity: 0;
    transform: translateY(-30px) scale(0);
  }
}

@media (max-width: 768px) {
  .kaomoji-pop {
    bottom: 60px;
    right: 16px;
    font-size: 20px;
  }
}
</style>
```

**Step 2: Commit**

```bash
git add src/components/home/KaomojiPop.vue
git commit -m "feat: add KaomojiPop animation component"
```

---

## Phase 4: 路由 + App 清理

### Task 7: 移除 /blog 和 /timeline 路由

**Files:**
- Modify: `src/router/index.ts`

**Step 1: 修改路由**

删除 `/blog` 列表路由和 `/timeline` 路由，保留 `/blog/:slug`。移除所有 `meta.tab`。

```ts
import { createRouter, createWebHistory } from 'vue-router';
import { getAdminToken } from '../services/adminToken';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'Home',
      component: () => import('../views/HomeView.vue'),
    },
    {
      path: '/blog/:slug',
      name: 'BlogDetail',
      component: () => import('../views/blog/BlogDetailView.vue'),
      props: true,
    },
    {
      path: '/admin/login',
      name: 'AdminLogin',
      component: () => import('../views/admin/AdminLoginView.vue'),
      meta: { layout: 'blank' },
    },
    {
      path: '/admin',
      name: 'AdminDashboard',
      component: () => import('../views/admin/AdminDashboardView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/admin/analytics',
      name: 'AdminAnalytics',
      component: () => import('../views/admin/AdminAnalyticsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'NotFound',
      component: () => import('../views/NotFoundView.vue'),
    },
  ],
  scrollBehavior() {
    return { top: 0, behavior: 'smooth' };
  },
});

router.beforeEach((to) => {
  if (to.meta.requiresAuth) {
    const token = getAdminToken();
    if (!token) {
      return { name: 'AdminLogin', query: { redirect: to.fullPath } };
    }
  }
});

export default router;
```

**Step 2: Commit**

```bash
git add src/router/index.ts
git commit -m "refactor: remove /blog and /timeline routes, keep /blog/:slug"
```

---

### Task 8: 移除 App.vue 中的 TabShell

**Files:**
- Modify: `src/App.vue`

**Step 1: 修改 App.vue**

移除 TabShell 导入和使用，直接渲染 `<RouterView />`。

```vue
<script setup lang="ts">
import { RouterView } from 'vue-router';
import Toast from 'primevue/toast';
import ConfirmDialog from 'primevue/confirmdialog';
</script>

<template>
  <RouterView v-slot="{ Component, route }">
    <Transition
      :name="typeof route.meta.transition === 'string' ? route.meta.transition : 'page-fade'"
      mode="out-in"
    >
      <component :is="Component" :key="route.path" />
    </Transition>
  </RouterView>

  <Toast position="top-right" />
  <ConfirmDialog />
</template>

<style>
/* 页面过渡动画 */
.page-fade-enter-active {
  animation: page-fade-in 0.4s cubic-bezier(0.25, 0.1, 0.25, 1);
}

.page-fade-leave-active {
  animation: page-fade-out 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}

@keyframes page-fade-in {
  from { opacity: 0; transform: translateY(12px); }
  to { opacity: 1; transform: none; }
}

@keyframes page-fade-out {
  from { opacity: 1; transform: none; }
  to { opacity: 0; transform: translateY(-8px); }
}

@media (max-width: 768px) {
  .page-fade-enter-active { animation-duration: 0.3s; }
  .page-fade-leave-active { animation-duration: 0.25s; }
}
</style>
```

**Step 2: Commit**

```bash
git add src/App.vue
git commit -m "refactor: remove TabShell, render RouterView directly"
```

---

### Task 9: 删除 TabShell 和 TabBar

**Files:**
- Delete: `src/components/layout/TabShell.vue`
- Delete: `src/components/layout/TabBar.vue`

**Step 1: 删除文件**

Run:
```bash
rm src/components/layout/TabShell.vue
rm src/components/layout/TabBar.vue
```

**Step 2: 验证无引用**

Run: `grep -r "TabShell\|TabBar" src/ --include="*.vue" --include="*.ts"`
Expected: 无结果（除了可能的注释）

**Step 3: Commit**

```bash
git add -u
git commit -m "refactor: delete TabShell and TabBar components"
```

---

## Phase 5: HomeView 重构

### Task 10: HomeView 基础结构重构

**Files:**
- Modify: `src/views/HomeView.vue`

**Step 1: 重构 script setup**

移除所有 GSAP 相关代码，引入新的 composable 和组件。保留 SplashScreen、背景图轮播、store bootstrap 逻辑。

关键变更：
- 移除 `import { gsap } from 'gsap'`
- 移除 `import { EASE } from '../styles/easing'`
- 移除 `import { useScrollReveal } from '../composables/useScrollReveal'`
- 添加 `import { useVinylScroll } from '../composables/useVinylScroll'`
- 添加 `import VinylDisc from '../components/home/VinylDisc.vue'`
- 添加 `import TrackIndicator from '../components/home/TrackIndicator.vue'`
- 添加 `import KaomojiPop from '../components/home/KaomojiPop.vue'`
- 移除 `handleReveal()` 函数中的 GSAP timeline
- 移除 `showSplash` watcher 中的 GSAP timeline
- 移除 `profileRevealRef` / `dashboardMainRevealRef` / `dashboardSideRevealRef`
- 添加 `const { currentTrack, vinylRotation, goToTrack, setOnTrackChange } = useVinylScroll()`

**Step 2: 重构 template**

将首页改为 5 轨道结构：

```html
<template>
  <div class="vinyl-home">
    <!-- 背景层 -->
    <div v-if="!leaving" class="vinyl-home__background" :style="currentBackgroundStyle"></div>
    <div v-if="!leaving" class="vinyl-home__overlay"></div>

    <!-- 唱片背景 -->
    <VinylDisc :current-track="currentTrack" :vinyl-rotation="vinylRotation" />

    <!-- 顶栏（初始隐藏） -->
    <SiteTopBar v-show="currentTrack > 0" />

    <!-- 轨道内容 -->
    <div class="vinyl-home__tracks">
      <!-- 轨道 0: Hero -->
      <section v-show="currentTrack === 0" class="vinyl-track vinyl-track--hero">
        <HeroSection ... />
      </section>

      <!-- 轨道 1: 个人信息 -->
      <section v-show="currentTrack === 1" class="vinyl-track">
        <ProfileBanner ... />
      </section>

      <!-- 轨道 2: 博客预览 -->
      <section v-show="currentTrack === 2" class="vinyl-track">
        <BlogPreviewPanel ... />
      </section>

      <!-- 轨道 3: 友链 -->
      <section v-show="currentTrack === 3" class="vinyl-track">
        <!-- HomeHighlights 友链部分 -->
      </section>

      <!-- 轨道 4: 时间线 -->
      <section v-show="currentTrack === 4" class="vinyl-track">
        <!-- 时间线入口 + 摘要 -->
      </section>
    </div>

    <!-- 轨道指示器 -->
    <TrackIndicator :current-track="currentTrack" />

    <!-- 颜文字弹出 -->
    <KaomojiPop :kaomoji="TRACKS[currentTrack]?.kaomoji" :trigger="currentTrack" />

    <!-- SplashScreen -->
    <SplashScreen v-if="splashEnabled" ... />
  </div>
</template>
```

**Step 3: 添加轨道样式**

```css
.vinyl-home {
  position: relative;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
}

.vinyl-home__background {
  position: fixed;
  inset: 0;
  z-index: -1000;
  background-size: cover;
  background-position: center;
}

.vinyl-home__overlay {
  position: fixed;
  inset: 0;
  z-index: -998;
  background: rgba(255, 255, 255, 0.055);
  backdrop-filter: blur(20px) saturate(154%);
}

.vinyl-home__tracks {
  position: relative;
  z-index: 10;
  height: 100vh;
  height: 100dvh;
}

.vinyl-track {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 80px 24px 120px;
}
```

**Step 4: 验证构建**

Run: `npx vue-tsc -b && npm run build`
Expected: 可能仍有 gsap 引用错误（HeroSection 等组件）。后续 task 修复。

**Step 5: Commit**

```bash
git add src/views/HomeView.vue
git commit -m "refactor: HomeView to 5-track vinyl structure with useVinylScroll"
```

---

### Task 11: HeroSection 移除 GSAP，适配 FLIP

**Files:**
- Modify: `src/components/home/HeroSection.vue`

**Step 1: 移除 GSAP 导入和使用**

- 删除 `import { gsap } from 'gsap'`
- 删除 `import { TextPlugin } from 'gsap/TextPlugin'`
- 删除 `gsap.registerPlugin(TextPlugin)`
- 删除 `setupTitleAnimation()` 中的 GSAP 打字动画
- 改用纯 JS `requestAnimationFrame` 逐字追加：

```ts
function setupTitleAnimation() {
  if (!heroRef.value) return;
  const welcomeText = heroRef.value.querySelector('.hero__welcome-text') as HTMLElement | null;
  if (!welcomeText) return;

  const text = props.title || welcomeText.textContent || '';
  if (!text.trim()) return;
  if (animatedTitle === text) return;
  animatedTitle = text;

  if (prefersReducedMotion() || isMobileViewport()) {
    welcomeText.textContent = text;
    return;
  }

  welcomeText.textContent = '';
  let i = 0;
  function typeNext() {
    if (i < text.length) {
      welcomeText.textContent += text[i];
      i++;
      requestAnimationFrame(typeNext);
    }
  }
  requestAnimationFrame(typeNext);
}
```

- 删除 `onMounted` 中的 GSAP 签名动画和 CTA 动画
- 添加 `data-flip-target` 属性到 Hero 文字元素

**Step 2: 添加 FLIP 标识**

在 template 中给 Hero 标题添加 `data-flip-target`：

```html
<h1 class="hero__welcome" data-flip-target>
  <span class="hero__welcome-text">{{ props.title }}</span>
  <span class="hero__welcome-cursor"></span>
</h1>
```

**Step 3: 验证构建**

Run: `npx vue-tsc -b && npm run build`

**Step 4: Commit**

```bash
git add src/components/home/HeroSection.vue
git commit -m "refactor: HeroSection remove GSAP, use requestAnimationFrame typing, add data-flip-target"
```

---

## Phase 6: 清理 + 验证

### Task 12: 清理 easing.ts 和残留 GSAP 引用

**Files:**
- Delete: `src/styles/easing.ts`
- Modify: 任何仍引用 gsap 的文件

**Step 1: 删除 easing.ts**

Run: `rm src/styles/easing.ts`

**Step 2: 搜索残留 gsap 引用**

Run: `grep -r "from 'gsap'" src/ --include="*.vue" --include="*.ts"`
Expected: 无结果

**Step 3: 修复任何残留引用**

如果 grep 有结果，逐一移除 gsap 导入并用 @vueuse/motion 或 CSS 替代。

**Step 4: 验证构建**

Run: `npx vue-tsc -b && npm run build`
Expected: 构建成功

**Step 5: Commit**

```bash
git add -u
git commit -m "cleanup: remove easing.ts and all residual gsap references"
```

---

### Task 13: 全量构建验证

**Step 1: 类型检查**

Run: `npx vue-tsc -b`
Expected: 无错误

**Step 2: 构建**

Run: `npm run build`
Expected: 成功

**Step 3: 浏览器验证**

Run: `npm run dev`

验证清单：
- [ ] 首页加载显示轨道 0（Hero），无顶栏
- [ ] 滚轮向下：唱片旋转 72°，切换到轨道 1，顶栏出现
- [ ] 继续滚动：依次切换轨道 2/3/4
- [ ] 轨道 4 触底不循环
- [ ] 反向滚动：回到轨道 0，顶栏消失
- [ ] 颜文字弹出动画正常
- [ ] 轨道指示器显示正确
- [ ] 深色模式正常
- [ ] 移动端滑动手势正常
- [ ] 博客详情页 `/blog/:slug` 路由正常
- [ ] 管理后台 `/admin` 路由正常

---

## 文件变更总览

| Phase | Task | 文件 | 操作 |
|---|---|---|---|
| 1 | T1 | `package.json` | 修改（+@vueuse/motion, -gsap） |
| 1 | T2 | `src/data/tracks.ts` | 新建 |
| 2 | T3 | `src/composables/useVinylScroll.ts` | 新建 |
| 3 | T4 | `src/components/home/VinylDisc.vue` | 新建 |
| 3 | T5 | `src/components/home/TrackIndicator.vue` | 新建 |
| 3 | T6 | `src/components/home/KaomojiPop.vue` | 新建 |
| 4 | T7 | `src/router/index.ts` | 修改（移除路由） |
| 4 | T8 | `src/App.vue` | 修改（移除 TabShell） |
| 4 | T9 | `TabShell.vue` + `TabBar.vue` | 删除 |
| 5 | T10 | `src/views/HomeView.vue` | 重构 |
| 5 | T11 | `src/components/home/HeroSection.vue` | 修改（移除 GSAP） |
| 6 | T12 | `src/styles/easing.ts` + 残留引用 | 删除 + 清理 |
| 6 | T13 | 全量验证 | — |
