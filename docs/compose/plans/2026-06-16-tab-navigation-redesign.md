# Tab Navigation Redesign Implementation Plan

> **Status: ✅ ALL TASKS COMPLETE** — See [tab-navigation-redesign.md](../../tab-navigation-redesign.md) for execution results.

> **For agentic workers:** REQUIRED SUB-SKILL: Use compose:subagent (recommended) or compose:execute to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace route-based page transitions with a bottom tab bar navigation (Home/Blog/Timeline), add iOS 26-style liquid glass tab bar, and convert BlogPreviewPanel and friend links to card-carousel style.

**Architecture:** A new `TabShell` component wraps the three main pages as tab panels. Vue Router stays for URL sync but tab switching is state-driven. Blog detail and admin routes remain independent. The bottom tab bar uses CSS liquid glass effects (high blur + saturate + animated gradient highlight).

**Tech Stack:** Vue 3, Vue Router, GSAP, CSS backdrop-filter, Lucide icons

---

## File Structure

| File | Action | Purpose |
|------|--------|---------|
| `src/components/layout/TabBar.vue` | **Create** | Bottom tab bar with liquid glass effect |
| `src/components/layout/TabShell.vue` | **Create** | Tab panel manager with transition animations |
| `src/components/common/CardCarousel.vue` | **Create** | Reusable card carousel with left/right switching |
| `src/App.vue` | **Modify** | Integrate TabShell, remove route transitions |
| `src/router/index.ts` | **Modify** | Add tab metadata to routes |
| `src/components/home/BlogPreviewPanel.vue` | **Modify** | Convert to use CardCarousel |
| `src/components/home/HomeHighlights.vue` | **Modify** | Convert friend links to card carousel with avatars |
| `src/views/HomeView.vue` | **Modify** | Remove SiteTopBar (moved to TabShell) |
| `src/views/blog/BlogListView.vue` | **Modify** | Remove PageLayout wrapper for tab integration |
| `src/views/TimelineView.vue` | **Modify** | Remove PageLayout wrapper for tab integration |
| `src/styles/design-tokens.css` | **Modify** | Add liquid glass CSS variables |

---

### Task 1: Add liquid glass CSS variables

**Covers:** S1

**Files:**
- Modify: `src/styles/design-tokens.css:60-100`

- [ ] **Step 1: Add glass variables to design-tokens.css**

Add after the existing glass variables section in `:root`:

```css
/* iOS 26 Liquid Glass 动态玻璃 */
--glass-liquid-blur: 40px;
--glass-liquid-saturate: 180%;
--glass-liquid-bg: rgba(255, 252, 248, 0.72);
--glass-liquid-border: rgba(255, 255, 255, 0.45);
--glass-liquid-shadow: 0 -1px 24px rgba(245, 158, 66, 0.06), 0 -2px 8px rgba(0, 0, 0, 0.04);
--glass-liquid-highlight: rgba(255, 255, 255, 0.6);
```

Also add dark mode variants in the `[data-theme="dark"]` section:

```css
--glass-liquid-bg: rgba(28, 25, 22, 0.78);
--glass-liquid-border: rgba(255, 255, 255, 0.1);
--glass-liquid-shadow: 0 -1px 24px rgba(0, 0, 0, 0.2), 0 -2px 8px rgba(0, 0, 0, 0.15);
--glass-liquid-highlight: rgba(255, 255, 255, 0.08);
```

- [ ] **Step 2: Verify types**

Run: `npx vue-tsc -b`
Expected: PASS (CSS-only change)

- [ ] **Step 3: Commit**

```bash
git add src/styles/design-tokens.css
git commit -m "feat: add liquid glass CSS variables for tab bar"
```

---

### Task 2: Create TabBar component

**Covers:** S1

**Files:**
- Create: `src/components/layout/TabBar.vue`

- [ ] **Step 1: Create TabBar.vue**

```vue
<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from '../common/AppIcon.vue';

interface Props {
  activeTab: string;
}

const props = defineProps<Props>();
const emit = defineEmits<{ (e: 'update:activeTab', value: string): void }>();

const tabs = [
  { id: 'home', label: '首页', icon: 'home' },
  { id: 'blog', label: '博客', icon: 'file-text' },
  { id: 'timeline', label: '时间线', icon: 'clock' },
];

const activeIndex = computed(() => tabs.findIndex(t => t.id === props.activeTab));

function selectTab(id: string) {
  emit('update:activeTab', id);
}
</script>

<template>
  <nav class="tab-bar" role="tablist">
    <div class="tab-bar__glass">
      <div class="tab-bar__highlight" />
      <div
        class="tab-bar__indicator"
        :style="{ transform: `translateX(${activeIndex * 100}%)` }"
      />
      <button
        v-for="tab in tabs"
        :key="tab.id"
        class="tab-bar__item"
        :class="{ 'tab-bar__item--active': activeTab === tab.id }"
        role="tab"
        :aria-selected="activeTab === tab.id"
        @click="selectTab(tab.id)"
      >
        <AppIcon :name="tab.icon" :size="20" />
        <span class="tab-bar__label">{{ tab.label }}</span>
      </button>
    </div>
  </nav>
</template>

<style scoped>
.tab-bar {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 9000;
  display: flex;
  justify-content: center;
  padding: 0 16px 8px;
  pointer-events: none;
}

.tab-bar__glass {
  position: relative;
  display: flex;
  width: 100%;
  max-width: 420px;
  padding: 6px;
  border-radius: 28px;
  background: var(--glass-liquid-bg);
  backdrop-filter: blur(var(--glass-liquid-blur)) saturate(var(--glass-liquid-saturate));
  -webkit-backdrop-filter: blur(var(--glass-liquid-blur)) saturate(var(--glass-liquid-saturate));
  border: 1px solid var(--glass-liquid-border);
  box-shadow: var(--glass-liquid-shadow);
  pointer-events: auto;
  overflow: hidden;
}

.tab-bar__glass::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(
    135deg,
    var(--glass-liquid-highlight) 0%,
    transparent 40%,
    transparent 60%,
    var(--glass-liquid-highlight) 100%
  );
  opacity: 0.5;
  pointer-events: none;
  animation: liquid-shimmer 8s ease-in-out infinite alternate;
}

@keyframes liquid-shimmer {
  0% { transform: translateX(-20%) rotate(0deg); }
  100% { transform: translateX(20%) rotate(0deg); }
}

.tab-bar__highlight {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent 0%,
    var(--glass-liquid-highlight) 30%,
    var(--glass-liquid-highlight) 70%,
    transparent 100%
  );
  pointer-events: none;
}

.tab-bar__indicator {
  position: absolute;
  top: 6px;
  left: 6px;
  width: calc(100% / 3 - 4px);
  height: calc(100% - 12px);
  border-radius: 22px;
  background: rgba(var(--color-primary-rgb), 0.15);
  border: 1px solid rgba(var(--color-primary-rgb), 0.25);
  transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
  pointer-events: none;
}

.tab-bar__item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 8px 4px;
  border: none;
  background: none;
  cursor: pointer;
  color: var(--text-tertiary, #997964);
  transition: color 0.25s ease;
  position: relative;
  z-index: 1;
  border-radius: 22px;
}

.tab-bar__item--active {
  color: var(--color-primary);
}

.tab-bar__item:hover:not(.tab-bar__item--active) {
  color: var(--text-secondary, #6b5447);
}

.tab-bar__label {
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.01em;
  line-height: 1;
}

@media (max-width: 768px) {
  .tab-bar {
    padding: 0 12px 4px;
  }
  .tab-bar__glass {
    max-width: 100%;
    border-radius: 24px;
    padding-bottom: env(safe-area-inset-bottom, 4px);
  }
}
</style>
```

- [ ] **Step 2: Verify types**

Run: `npx vue-tsc -b`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/components/layout/TabBar.vue
git commit -m "feat: add TabBar component with liquid glass effect"
```

---

### Task 3: Create TabShell component

**Covers:** S3

**Files:**
- Create: `src/components/layout/TabShell.vue`

- [ ] **Step 1: Create TabShell.vue**

```vue
<script setup lang="ts">
import { ref, watch, provide, nextTick, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import TabBar from './TabBar.vue';

const router = useRouter();
const route = useRoute();

const tabs = ['home', 'blog', 'timeline'] as const;
type TabId = typeof tabs[number];

const routeTabMap: Record<string, TabId> = {
  '/': 'home',
  '/blog': 'blog',
  '/timeline': 'timeline',
};

const tabRouteMap: Record<TabId, string> = {
  home: '/',
  blog: '/blog',
  timeline: '/timeline',
};

const activeTab = ref<TabId>('home');
const previousTab = ref<TabId>('home');
const mounted = ref<Set<TabId>>(new Set(['home']));
const transitioning = ref(false);

function resolveTab(path: string): TabId {
  if (path.startsWith('/blog/') && path !== '/blog') return 'blog';
  return routeTabMap[path] ?? 'home';
}

activeTab.value = resolveTab(route.path);
mounted.value.add(activeTab.value);

watch(() => route.path, (path) => {
  const tab = resolveTab(path);
  if (tab !== activeTab.value) {
    previousTab.value = activeTab.value;
    activeTab.value = tab;
    mounted.value.add(tab);
  }
});

function handleTabChange(tabId: TabId) {
  if (tabId === activeTab.value || transitioning.value) return;
  previousTab.value = activeTab.value;
  transitioning.value = true;
  activeTab.value = tabId;
  mounted.value.add(tabId);
  router.replace(tabRouteMap[tabId]);
  setTimeout(() => { transitioning.value = false; }, 400);
}

provide('activeTab', activeTab);
</script>

<template>
  <div class="tab-shell">
    <div class="tab-shell__panels">
      <Transition :name="activeTab === previousTab ? '' : 'tab-slide'" mode="out-in">
        <div
          v-if="activeTab === 'home'"
          key="home"
          class="tab-shell__panel"
        >
          <slot name="home" />
        </div>
        <div
          v-else-if="activeTab === 'blog'"
          key="blog"
          class="tab-shell__panel"
        >
          <slot name="blog" />
        </div>
        <div
          v-else-if="activeTab === 'timeline'"
          key="timeline"
          class="tab-shell__panel"
        >
          <slot name="timeline" />
        </div>
      </Transition>
    </div>
    <TabBar :active-tab="activeTab" @update:active-tab="handleTabChange" />
  </div>
</template>

<style scoped>
.tab-shell {
  min-height: 100vh;
  position: relative;
}

.tab-shell__panels {
  position: relative;
  min-height: 100vh;
}

.tab-shell__panel {
  min-height: 100vh;
}

.tab-slide-enter-active {
  animation: tab-slide-in 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94);
}

.tab-slide-leave-active {
  animation: tab-slide-out 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}

@keyframes tab-slide-in {
  0% {
    opacity: 0;
    transform: translateY(24px);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}

@keyframes tab-slide-out {
  0% {
    opacity: 1;
    transform: none;
  }
  100% {
    opacity: 0;
    transform: translateY(-16px);
  }
}

.tab-shell__panels > .tab-slide-leave-active {
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}
</style>
```

- [ ] **Step 2: Verify types**

Run: `npx vue-tsc -b`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/components/layout/TabShell.vue
git commit -m "feat: add TabShell component for tab-based navigation"
```

---

### Task 4: Create CardCarousel component

**Covers:** S2

**Files:**
- Create: `src/components/common/CardCarousel.vue`

- [ ] **Step 1: Create CardCarousel.vue**

```vue
<script setup lang="ts">
import { ref, computed } from 'vue';
import AppIcon from './AppIcon.vue';

interface Props {
  total: number;
  autoPlay?: boolean;
  interval?: number;
}

const props = withDefaults(defineProps<Props>(), {
  autoPlay: false,
  interval: 5000,
});

const currentIndex = ref(0);
let autoTimer: number | undefined;

const canPrev = computed(() => currentIndex.value > 0);
const canNext = computed(() => currentIndex.value < props.total - 1);

function prev() {
  if (canPrev.value) currentIndex.value--;
}

function next() {
  if (canNext.value) currentIndex.value++;
}

function goTo(index: number) {
  currentIndex.value = index;
}

function startAutoPlay() {
  if (!props.autoPlay) return;
  stopAutoPlay();
  autoTimer = window.setInterval(() => {
    if (canNext.value) {
      currentIndex.value++;
    } else {
      currentIndex.value = 0;
    }
  }, props.interval);
}

function stopAutoPlay() {
  if (autoTimer) {
    window.clearInterval(autoTimer);
    autoTimer = undefined;
  }
}

if (props.autoPlay) startAutoPlay();

defineExpose({ prev, next, goTo, currentIndex });
</script>

<template>
  <div class="carousel" @mouseenter="stopAutoPlay" @mouseleave="startAutoPlay">
    <header class="carousel__header">
      <slot name="header" />
      <div class="carousel__nav">
        <button
          class="carousel__arrow"
          :disabled="!canPrev"
          aria-label="上一个"
          @click="prev"
        >
          <AppIcon name="chevron-left" :size="18" />
        </button>
        <span class="carousel__counter">{{ currentIndex + 1 }} / {{ total }}</span>
        <button
          class="carousel__arrow"
          :disabled="!canNext"
          aria-label="下一个"
          @click="next"
        >
          <AppIcon name="chevron-right" :size="18" />
        </button>
      </div>
    </header>

    <div class="carousel__track">
      <Transition name="carousel-slide" mode="out-in">
        <div :key="currentIndex" class="carousel__slide">
          <slot :index="currentIndex" />
        </div>
      </Transition>
    </div>

    <div v-if="total > 1" class="carousel__dots">
      <button
        v-for="i in total"
        :key="i"
        class="carousel__dot"
        :class="{ 'carousel__dot--active': currentIndex === i - 1 }"
        :aria-label="`第 ${i} 项`"
        @click="goTo(i - 1)"
      />
    </div>
  </div>
</template>

<style scoped>
.carousel {
  display: grid;
  gap: var(--spacing-lg);
}

.carousel__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.carousel__nav {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
}

.carousel__arrow {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  border: 1px solid var(--color-border-light);
  background: var(--color-bg-primary);
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s ease;
}

.carousel__arrow:hover:not(:disabled) {
  border-color: var(--color-primary);
  color: var(--color-primary);
  background: rgba(var(--color-primary-rgb), 0.05);
}

.carousel__arrow:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.carousel__counter {
  font-size: 0.8rem;
  color: var(--text-tertiary);
  min-width: 36px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.carousel__track {
  overflow: hidden;
  min-height: 180px;
}

.carousel__slide {
  width: 100%;
}

.carousel-slide-enter-active {
  animation: carousel-in 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94);
}

.carousel-slide-leave-active {
  animation: carousel-out 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

@keyframes carousel-in {
  0% {
    opacity: 0;
    transform: translateX(20px);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}

@keyframes carousel-out {
  0% {
    opacity: 1;
    transform: none;
  }
  100% {
    opacity: 0;
    transform: translateX(-20px);
  }
}

.carousel__dots {
  display: flex;
  justify-content: center;
  gap: 6px;
}

.carousel__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  border: none;
  background: var(--color-border-light);
  cursor: pointer;
  transition: all 0.25s ease;
  padding: 0;
}

.carousel__dot--active {
  background: var(--color-primary);
  width: 18px;
  border-radius: 3px;
}

.carousel__dot:hover:not(.carousel__dot--active) {
  background: var(--color-primary-light);
}
</style>
```

- [ ] **Step 2: Verify types**

Run: `npx vue-tsc -b`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/components/common/CardCarousel.vue
git commit -m "feat: add CardCarousel component for card switching"
```

---

### Task 5: Modify BlogPreviewPanel to use CardCarousel

**Covers:** S2

**Files:**
- Modify: `src/components/home/BlogPreviewPanel.vue`

- [ ] **Step 1: Rewrite BlogPreviewPanel template and script**

Replace the entire file content. The key changes:
- Import and use `CardCarousel` instead of a list layout
- Each blog post becomes a single card in the carousel
- Keep the glass card styling

```vue
<script setup lang="ts">
import Tag from 'primevue/tag';
import CardCarousel from '../common/CardCarousel.vue';
import type { BlogPostMeta } from '../../types/models';

interface Props {
  posts: BlogPostMeta[];
}

const props = defineProps<Props>();
const emit = defineEmits<{
  (event: 'open', slug: string): void;
  (event: 'viewAll'): void;
}>();

function openPost(slug: string) {
  emit('open', slug);
}

function formatDate(input: string) {
  return new Date(input).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
</script>

<template>
  <div class="preview card">
    <CardCarousel :total="props.posts.length" :auto-play="false">
      <template #header>
        <div>
          <h2>最新发布</h2>
          <p class="preview__subtitle">自动生成并按时间排序的博客内容</p>
        </div>
      </template>

      <template #default="{ index }">
        <article
          v-if="props.posts[index]"
          class="preview__card"
          @click="openPost(props.posts[index].slug)"
        >
          <h3 class="preview__title">{{ props.posts[index].title }}</h3>
          <p class="preview__summary">{{ props.posts[index].summary }}</p>
          <div class="preview__meta">
            <div class="preview__tags">
              <Tag
                v-for="tag in props.posts[index].tags"
                :key="tag"
                :value="tag"
                severity="info"
                rounded
              />
            </div>
            <span class="preview__date">{{ formatDate(props.posts[index].createdAt) }}</span>
          </div>
        </article>
      </template>
    </CardCarousel>

    <div v-if="props.posts.length === 0" class="preview__empty">
      <p>暂时还没有文章，快去管理后台发布第一篇内容吧。</p>
    </div>
  </div>
</template>

<style scoped>
.preview {
  padding: var(--spacing-xl);
  min-height: 390px;
  transition: all var(--transition-normal);
  position: relative;
  overflow: hidden;
}

.preview::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 4px;
  background: linear-gradient(90deg, transparent, #f59e42, #ff8a80, transparent);
  transform: translateX(-100%);
  transition: transform 0.6s ease;
}

.preview:hover::before {
  transform: translateX(100%);
}

.preview:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow-xl);
  border-color: rgba(245, 158, 66, 0.3);
}

.preview h2 {
  margin: 0;
  font-size: var(--font-size-2xl);
  font-weight: 700;
  background: linear-gradient(135deg, #f59e42, #ff8a80);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.preview__subtitle {
  margin: var(--spacing-xs) 0 0;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}

.preview__card {
  padding: var(--spacing-lg);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-light);
  cursor: pointer;
  transition: all var(--transition-normal);
  background: rgba(var(--color-primary-rgb), 0.02);
}

.preview__card:hover {
  transform: translateY(-2px);
  border-color: rgba(245, 158, 66, 0.3);
  background: rgba(245, 158, 66, 0.04);
  box-shadow: var(--shadow-sm);
}

.preview__title {
  margin: 0 0 var(--spacing-sm);
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
  transition: color var(--transition-fast);
}

.preview__card:hover .preview__title {
  color: #f59e42;
}

.preview__summary {
  margin: 0 0 var(--spacing-md);
  color: var(--color-text-secondary);
  line-height: var(--line-height-relaxed);
  font-size: var(--font-size-base);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.preview__meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
}

.preview__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-xs);
}

.preview__date {
  color: var(--text-tertiary);
  font-size: var(--font-size-sm);
}

.preview__empty {
  display: grid;
  place-items: center;
  color: var(--color-text-secondary);
  border: 2px dashed var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--spacing-3xl);
  text-align: center;
}

@media (max-width: 600px) {
  .preview {
    padding: var(--spacing-lg);
  }
  .preview:hover {
    transform: none;
  }
}

/* Dark mode */
[data-theme="dark"] .preview.card {
  background: linear-gradient(135deg, rgba(36, 31, 26, 0.9), rgba(46, 40, 34, 0.9));
  backdrop-filter: blur(12px) saturate(120%);
  border: 1px solid rgba(255, 179, 105, 0.2);
}

[data-theme="dark"] .preview__card {
  border-color: rgba(255, 179, 105, 0.15);
  background: rgba(255, 179, 105, 0.02);
}

[data-theme="dark"] .preview__card:hover {
  background: rgba(255, 179, 105, 0.08);
  border-color: rgba(255, 179, 105, 0.3);
}

[data-theme="dark"] .preview__title {
  color: #fff;
}

[data-theme="dark"] .preview__card:hover .preview__title {
  color: var(--color-primary);
}

[data-theme="dark"] .preview__summary {
  color: rgba(255, 255, 255, 0.8);
}
</style>
```

- [ ] **Step 2: Verify types**

Run: `npx vue-tsc -b`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/components/home/BlogPreviewPanel.vue
git commit -m "feat: convert BlogPreviewPanel to card carousel style"
```

---

### Task 6: Modify HomeHighlights friend links to card carousel

**Covers:** S2

**Files:**
- Modify: `src/components/home/HomeHighlights.vue:127-151` (friend links section)
- Modify: `src/components/home/HomeHighlights.vue` (script - add carousel import)

- [ ] **Step 1: Add CardCarousel import to script**

In the `<script setup>` section, add after existing imports:

```typescript
import CardCarousel from '../common/CardCarousel.vue';
```

- [ ] **Step 2: Replace the friend links article template**

Replace the second `<article class="secondary-card">` block (lines 127-150) with:

```vue
<article class="secondary-card">
  <CardCarousel :total="friendSpotlight.length" :auto-play="friendSpotlight.length > 3">
    <template #header>
      <header class="secondary-card__header">
        <AppIcon name="link" :size="20" />
        <h3>友情链接</h3>
      </header>
    </template>

    <template #default="{ index }">
      <div v-if="friendSpotlight[index]" class="friend-card" @click="openExternal(friendSpotlight[index].url)">
        <div class="friend-card__avatar-row">
          <span class="friend-card__avatar">{{ getInitial(friendSpotlight[index].name) }}</span>
          <div class="friend-card__edge-avatars" v-if="friendSpotlight.length > 1">
            <span
              v-for="(edge, ei) in friendSpotlight.filter((_, i) => i !== index).slice(0, 3)"
              :key="ei"
              class="friend-card__edge-avatar"
            >{{ getInitial(edge.name) }}</span>
          </div>
        </div>
        <div class="friend-card__info">
          <strong>{{ friendSpotlight[index].name }}</strong>
          <small>{{ friendSpotlight[index].description ?? friendSpotlight[index].url }}</small>
        </div>
      </div>
    </template>
  </CardCarousel>

  <p v-if="friendSpotlight.length === 0" class="secondary-empty">
    在管理后台添加友链。
  </p>
</article>
```

- [ ] **Step 3: Add friend card styles**

Add to the `<style scoped>` section:

```css
.friend-card {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
  padding: var(--spacing-lg);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-light);
  cursor: pointer;
  transition: all var(--transition-normal);
}

.friend-card:hover {
  border-color: rgba(245, 158, 66, 0.3);
  background: rgba(245, 158, 66, 0.04);
  transform: translateY(-2px);
}

.friend-card__avatar-row {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
}

.friend-card__avatar {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.1rem;
  font-weight: 600;
  flex-shrink: 0;
}

.friend-card__edge-avatars {
  display: flex;
  margin-left: -8px;
}

.friend-card__edge-avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--color-accent), var(--color-mint));
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.7rem;
  font-weight: 600;
  border: 2px solid var(--color-bg-primary);
  margin-left: -8px;
}

.friend-card__info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.friend-card__info strong {
  font-size: var(--font-size-base);
  color: var(--color-text-primary);
}

.friend-card__info small {
  font-size: var(--font-size-sm);
  color: var(--text-tertiary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Dark mode */
[data-theme="dark"] .friend-card {
  border-color: rgba(255, 179, 105, 0.15);
}

[data-theme="dark"] .friend-card:hover {
  background: rgba(255, 179, 105, 0.08);
  border-color: rgba(255, 179, 105, 0.3);
}

[data-theme="dark"] .friend-card__info strong {
  color: #fff;
}

[data-theme="dark"] .friend-card__edge-avatar {
  border-color: var(--color-bg-primary);
}
```

- [ ] **Step 4: Verify types**

Run: `npx vue-tsc -b`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/home/HomeHighlights.vue
git commit -m "feat: convert friend links to card carousel with avatars"
```

---

### Task 7: Update router with tab metadata

**Covers:** S4

**Files:**
- Modify: `src/router/index.ts`

- [ ] **Step 1: Add meta.tab to the three main routes**

Change the Home route:
```typescript
{
  path: '/',
  name: 'Home',
  component: () => import('../views/HomeView.vue'),
  meta: { tab: 'home' },
},
```

Change the Blog route:
```typescript
{
  path: '/blog',
  name: 'Blog',
  component: () => import('../views/blog/BlogListView.vue'),
  meta: { tab: 'blog' },
},
```

Change the Timeline route:
```typescript
{
  path: '/timeline',
  name: 'Timeline',
  component: () => import('../views/TimelineView.vue'),
  meta: { tab: 'timeline' },
},
```

- [ ] **Step 2: Verify types**

Run: `npx vue-tsc -b`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/router/index.ts
git commit -m "feat: add tab metadata to main routes"
```

---

### Task 8: Integrate TabShell in App.vue

**Covers:** S3, S4

**Files:**
- Modify: `src/App.vue`

- [ ] **Step 1: Rewrite App.vue to use TabShell**

Replace the entire `<script setup>`, `<template>`, and `<style>` sections:

```vue
<script setup lang="ts">
import { computed } from 'vue';
import { RouterView, useRoute } from 'vue-router';
import Toast from 'primevue/toast';
import ConfirmDialog from 'primevue/confirmdialog';
import TabShell from './components/layout/TabShell.vue';
import HomeView from './views/HomeView.vue';
import BlogListView from './views/blog/BlogListView.vue';
import TimelineView from './views/TimelineView.vue';

const route = useRoute();

const isTabRoute = computed(() => {
  const tab = route.meta.tab;
  return tab === 'home' || tab === 'blog' || tab === 'timeline';
});
</script>

<template>
  <TabShell v-if="isTabRoute">
    <template #home>
      <HomeView />
    </template>
    <template #blog>
      <BlogListView />
    </template>
    <template #timeline>
      <TimelineView />
    </template>
  </TabShell>

  <RouterView v-else v-slot="{ Component, route: r }">
    <Transition name="page-fade" mode="out-in">
      <component :is="Component" :key="r.path" />
    </Transition>
  </RouterView>

  <Toast position="top-right" />
  <ConfirmDialog />
</template>

<style>
/* Non-tab route transitions only */
.page-fade-enter-active {
  animation: page-fade-in 0.4s cubic-bezier(0.25, 0.1, 0.25, 1);
}

.page-fade-leave-active {
  animation: page-fade-out 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}

@keyframes page-fade-in {
  0% {
    opacity: 0;
    transform: translateY(12px);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}

@keyframes page-fade-out {
  0% {
    opacity: 1;
    transform: none;
  }
  100% {
    opacity: 0;
    transform: translateY(-8px);
  }
}

/* 移动端优化 */
@media (max-width: 768px) {
  .page-fade-enter-active {
    animation-duration: 0.3s;
  }
  .page-fade-leave-active {
    animation-duration: 0.2s;
  }
}
</style>
```

Note: This eagerly imports all three views. For production optimization, you could use `defineAsyncComponent` with lazy loading, but since these are the main pages that users will visit, eager import avoids loading flashes.

- [ ] **Step 2: Verify types**

Run: `npx vue-tsc -b`
Expected: PASS

- [ ] **Step 3: Verify dev server**

Run: `npm run dev` and check:
- `/` shows HomeView with bottom tab bar
- `/blog` shows BlogListView with bottom tab bar
- `/timeline` shows TimelineView with bottom tab bar
- Tab switching animates with translateY + opacity (no scale)
- `/blog/:slug` shows BlogDetailView WITHOUT tab bar
- Tab bar has liquid glass appearance

- [ ] **Step 4: Commit**

```bash
git add src/App.vue
git commit -m "feat: integrate TabShell for tab-based navigation

Replace route transitions with tab switching for Home/Blog/Timeline.
Blog detail and admin routes keep independent route transitions.
Tab bar uses iOS 26-style liquid glass effect."
```

---

### Task 9: Adjust HomeView for tab integration

**Covers:** S3

**Files:**
- Modify: `src/views/HomeView.vue` (remove SiteTopBar from template if it's now in TabShell)

Note: SiteTopBar is already rendered inside HomeView's template. Since the TabShell wraps the views, the SiteTopBar should remain in HomeView for now (it provides the home-specific hero context). The TabBar sits below all content. If the SiteTopBar conflicts visually with the TabBar, we can adjust later.

- [ ] **Step 1: Add bottom padding to HomeView for TabBar clearance**

In `src/views/HomeView.vue`, find the `.home-view` style and add:

```css
padding-bottom: calc(var(--spacing-2xl) + 80px); /* Clear TabBar */
```

- [ ] **Step 2: Verify types**

Run: `npx vue-tsc -b`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/views/HomeView.vue
git commit -m "fix: add bottom padding for TabBar clearance"
```

---

### Task 10: Adjust BlogListView and TimelineView for tab integration

**Covers:** S3

**Files:**
- Modify: `src/views/blog/BlogListView.vue`
- Modify: `src/views/TimelineView.vue`

- [ ] **Step 1: Add bottom padding to BlogListView**

Find the outermost container style and add bottom padding:

```css
padding-bottom: 80px; /* Clear TabBar */
```

- [ ] **Step 2: Add bottom padding to TimelineView**

Same as above:

```css
padding-bottom: 80px; /* Clear TabBar */
```

- [ ] **Step 3: Verify types**

Run: `npx vue-tsc -b`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/views/blog/BlogListView.vue src/views/TimelineView.vue
git commit -m "fix: add bottom padding for TabBar clearance in blog and timeline"
```

---

### Task 11: Build verification

- [ ] **Step 1: Run full type check**

Run: `npx vue-tsc -b`
Expected: PASS

- [ ] **Step 2: Run production build**

Run: `npm run build`
Expected: PASS (vue-tsc + vite build)

- [ ] **Step 3: Test all routes**

Manually verify in dev server:
- `/` - Home tab, liquid glass tab bar visible
- `/blog` - Blog tab, tab bar visible, switching animation works
- `/timeline` - Timeline tab, tab bar visible
- `/blog/some-slug` - Blog detail, NO tab bar, route transition works
- `/admin/login` - Admin login, NO tab bar
- Browser back/forward works correctly
- Tab bar indicator animates with elastic easing

- [ ] **Step 4: Final commit if any fixes needed**

```bash
git add -A && git commit -m "fix: polish tab navigation integration"
```
