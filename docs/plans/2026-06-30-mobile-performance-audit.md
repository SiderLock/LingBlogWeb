# Mobile & Performance Audit Remediation — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Remediate 13+ issues across 5 categories from comprehensive UI/UX audit — mobile nav, scroll behavior, performance, CSS architecture, Vue 3 code quality.

**Architecture:** Category-centric approach. Each task is a coherent, verifiable unit. New `useScrollDrivenStyle` composable bypasses Vue reactivity for scroll-bound animations. CSS cleanup enforces design token usage.

**Tech Stack:** Vue 3, TypeScript, @vueuse/core, PrimeVue 4, lucide-vue-next, CSS custom properties

**Design Spec:** `docs/superpowers/specs/2026-06-30-mobile-performance-audit-design.md`

**Verification:** No test framework configured. Use `npx vue-tsc -b` + `npm run build` + manual QA via Playwright.

---

## Execution Order

```
Task 1 (SiteTopBar) ─────────────────────────────────┐
Task 2 (HomeView scroll behavior) ────────────────────┤
Task 3 (useScrollDrivenStyle composable) ──┐          │
                                            ▼          │
Task 4 (HomeView performance refactor) ────┘          │
                                                       ▼
Task 5 (main.css !important)  ─┐
Task 6 (design-tokens easing) ─┼── parallel ── Task 8 (verification)
Task 7 (App.vue easing)  ─────┘
```

Tasks 1-2 are independent. Task 3 blocks Task 4. Tasks 5-7 are independent of each other and of 1-4. Task 8 runs after all.

---

### Task 1: SiteTopBar — Mobile Navigation, Touch Targets, Scroll Throttle, Tokens

**Files:**
- Modify: `src/components/layout/SiteTopBar.vue`

**Step 1: Add Blog and Timeline buttons to mobile-actions**

In the `<template>`, add two new buttons inside `.mobile-actions` after the Home button (line 123), before the theme toggle (line 126):

```vue
<button
  class="mobile-actions__btn"
  :class="{ 'mobile-actions__btn--active': activeRoute === 'blog' }"
  aria-label="博客"
  @click="router.push('/blog')"
>
  <BookOpen :size="20" />
</button>
<button
  class="mobile-actions__btn"
  :class="{ 'mobile-actions__btn--active': activeRoute === 'timeline' }"
  aria-label="编年史"
  @click="router.push('/timeline')"
>
  <Clock :size="20" />
</button>
```

Add imports at line 4:
```typescript
import { ArrowLeft, Home, Sun, Moon, Volume2, VolumeX, BookOpen, Clock } from 'lucide-vue-next';
```

**Step 2: Add active state CSS**

Add to the `@media (max-width: 768px)` block:

```css
.mobile-actions__btn--active {
  color: #ffc44d;
  background: rgba(255, 196, 77, 0.12);
}
```

**Step 3: Resize touch targets**

Change `.mobile-actions__btn` from `36px × 36px` to `44px × 44px`:

```css
.mobile-actions__btn {
  width: 44px;
  height: 44px;
  /* ... rest stays same ... */
}
```

Reduce pill padding from `6px` to `4px`:

```css
.mobile-actions {
  /* ... */
  padding: 4px;
  /* ... */
}
```

**Step 4: Throttle scroll listener**

Replace the scroll handler (lines 46-51):

```typescript
// Before:
const handleScroll = () => {
  isScrolled.value = window.scrollY > 50;
};
onMounted(() => window.addEventListener('scroll', handleScroll));
onUnmounted(() => window.removeEventListener('scroll', handleScroll));

// After:
let ticking = false;
const handleScroll = () => {
  if (!ticking) {
    requestAnimationFrame(() => {
      isScrolled.value = window.scrollY > 50;
      ticking = false;
    });
    ticking = true;
  }
};
onMounted(() => window.addEventListener('scroll', handleScroll, { passive: true }));
onUnmounted(() => window.removeEventListener('scroll', handleScroll));
```

**Step 5: Replace hardcoded z-index with tokens**

| Line | Current | Replace with |
|------|---------|-------------|
| 150 | `z-index: 999` | `z-index: var(--z-fixed)` |
| 356 | `z-index: 1001` | `z-index: var(--z-popover)` |
| 412 | `z-index: 1001` | `z-index: var(--z-popover)` |
| 466 | `z-index: 999` | `z-index: var(--z-fixed)` |

**Step 6: Replace hardcoded easing with tokens**

| Line | Current | Replace with |
|------|---------|-------------|
| 182 | `cubic-bezier(0.34, 1.56, 0.64, 1)` | `var(--ease-jelly)` |
| 375 | `cubic-bezier(0.34, 1.56, 0.64, 1)` | `var(--ease-jelly)` |
| 433 | `cubic-bezier(0.16, 1, 0.3, 1)` | `var(--ease-out-expo)` |

**Step 7: Verify**

Run: `npx vue-tsc -b`
Expected: No errors

---

### Task 2: HomeView — Scroll Behavior Fixes

**Files:**
- Modify: `src/views/HomeView.vue`

**Step 1: Change scroll-snap to proximity on mobile**

In the `<style scoped>` section, add inside the existing `@media (max-width: 768px)` block (around line 695):

```css
@media (max-width: 768px) {
  /* ... existing mobile styles ... */

  .scroll-container {
    scroll-snap-type: y proximity;
  }
}
```

**Step 2: Remove forced scroll-to-top loop**

Delete lines 177-182:

```typescript
// DELETE THIS BLOCK:
watch(scrollTop, (val) => {
  if (!windowHeight.value || !scrollContainer.value) return;
  if (val > windowHeight.value * 4.3) {
    scrollContainer.value.scrollTo({ top: 0, behavior: 'smooth' });
  }
});
```

**Step 3: Fix skeleton responsive height**

Replace hardcoded skeleton heights (around lines 262, 270, 284):

```vue
<!-- Before: -->
<Skeleton v-if="store.loading" height="500px" border-radius="24px" />

<!-- After: -->
<Skeleton v-if="store.loading" height="min(500px, 60dvh)" border-radius="24px" />
```

Apply to all three skeleton instances (blog track, friends track).

**Step 4: Fix hover media query**

In `handleBentoSpotlight` (line 57):

```typescript
// Before:
if (!window.matchMedia('(hover: hover)').matches) return;

// After:
if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
```

**Step 5: Replace hardcoded z-index**

| Line | Current | Replace with |
|------|---------|-------------|
| 433 | `z-index: 110` | `z-index: var(--z-sticky)` |
| 782 | `z-index: 100` | `z-index: var(--z-sticky)` |

**Step 6: Verify**

Run: `npx vue-tsc -b`
Expected: No errors

---

### Task 3: New Composable — useScrollDrivenStyle

**Files:**
- Create: `src/composables/useScrollDrivenStyle.ts`

**Step 1: Create the composable**

```typescript
import { type Ref, watch } from 'vue';
import { useScroll } from '@vueuse/core';

/**
 * Delivers scroll position via native DOM manipulation,
 * bypassing Vue reactivity to avoid per-frame VNode diffing.
 *
 * Use for scroll-bound animations (transform, opacity, etc.)
 * where Vue's computed → :style pipeline is too expensive.
 */
export function useScrollDrivenStyle(
  container: Ref<HTMLElement | null>,
  callback: (scrollTop: number) => void
) {
  const { y } = useScroll(container);
  watch(y, (val) => callback(val), { flush: 'sync' });
}
```

**Step 2: Verify**

Run: `npx vue-tsc -b`
Expected: No errors (composable is not imported anywhere yet)

---

### Task 4: HomeView — Performance Refactor (Scroll-Driven Style + Backdrop-Filter)

**Files:**
- Modify: `src/views/HomeView.vue`

**Step 1: Add template refs for flying elements**

In the `<template>`, add `ref` attributes:

```vue
<div v-if="heroTitle" class="flying-hero-title" ref="flyingTitleEl">
  <div class="flying-hero-bg" ref="flyingBgEl"></div>
  <h1 class="hero-text">{{ heroTitle }}</h1>
</div>
```

**Step 2: Import the new composable**

Add to imports (around line 17):

```typescript
import { useScrollDrivenStyle } from '../composables/useScrollDrivenStyle';
```

**Step 3: Add template refs in script**

```typescript
const flyingTitleEl = ref<HTMLElement>();
const flyingBgEl = ref<HTMLElement>();
```

**Step 4: Replace computed properties with useScrollDrivenStyle**

Delete `flyingTitleStyle` computed (lines 71-100) and `flyingBgStyle` computed (lines 103-139).

Add the scroll-driven callback:

```typescript
useScrollDrivenStyle(scrollContainer, (scrollTop) => {
  const p = windowHeight.value ? Math.min(scrollTop / windowHeight.value, 1) : 0;

  // easeInOutQuart
  const ease = p < 0.5
    ? 8 * p * p * p * p
    : 1 - Math.pow(-2 * p + 2, 4) / 2;

  // Flying title
  const scale = 1 - ease * 0.82;
  const translateY = -ease * 45;
  let opacity = 1;
  if (p > 0.6) {
    opacity = Math.max(0, 1 - (p - 0.6) / 0.3);
  } else if (p > 0.05) {
    opacity = Math.min(1, (0.6 - p) / 0.55 + (p / 0.6) * 0.4 + 0.2);
  }
  const letterSpacing = 0.1 - ease * 0.06;

  if (flyingTitleEl.value) {
    flyingTitleEl.value.style.transform = `translate(-50%, -50%) translate(0, ${translateY}vh) scale(${scale})`;
    flyingTitleEl.value.style.opacity = String(opacity);
    flyingTitleEl.value.style.letterSpacing = `${letterSpacing}em`;
  }

  // Flying bg
  let bgOpacity = 0;
  if (p > 0.15 && p <= 0.5) {
    bgOpacity = (p - 0.15) / 0.35;
  } else if (p > 0.5) {
    bgOpacity = Math.max(0, 1 - (p - 0.5) / 0.35);
  }
  const width = 600 - ease * 400;
  const radius = 36 - ease * 16;
  const height = 80 - ease * 36;
  const bgTranslateY = -ease * 45;
  const rotate = -ease * 8;

  if (flyingBgEl.value) {
    flyingBgEl.value.style.width = `${width}px`;
    flyingBgEl.value.style.height = `${height}px`;
    flyingBgEl.value.style.borderRadius = `${radius}px`;
    flyingBgEl.value.style.transform = `translate(-50%, -50%) translate(0, ${bgTranslateY}vh) rotate(${rotate}deg)`;
    flyingBgEl.value.style.opacity = String(bgOpacity);
  }
});
```

**Step 5: Remove `:style` bindings from template**

The `flying-hero-title` div no longer needs `:style="flyingTitleStyle"`.
The `flying-hero-bg` div no longer needs `:style="flyingBgStyle"`.

These were already removed in Step 1 when we added refs instead.

**Step 6: Add backdrop-filter mobile mitigation**

In the `@media (max-width: 768px)` block:

```css
.bento-card {
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  background: var(--bg-glass-strong);
}
```

**Step 7: Verify**

Run: `npx vue-tsc -b`
Expected: No errors

---

### Task 5: main.css — !important Cleanup

**Files:**
- Modify: `src/styles/main.css`

**Step 1: Replace desktop card override (lines 138-148)**

```css
/* Before: */
.p-card,
.card {
  background: ... !important;
  backdrop-filter: ... !important;
  border: ... !important;
  box-shadow: ... !important;
}

/* After: */
:is(.p-card, .card) {
  background: linear-gradient(135deg, var(--glass-bg-strong), var(--glass-bg));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturation)) brightness(var(--glass-brightness));
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturation)) brightness(var(--glass-brightness));
  border: 1px solid var(--glass-border);
  box-shadow:
    0 4px 24px rgba(245, 158, 66, 0.1),
    0 2px 8px rgba(0, 0, 0, 0.03),
    inset 0 1px 0 rgba(255, 255, 255, 0.7);
}
```

**Step 2: Keep mobile PrimeVue overrides with comment**

The `!important` in the mobile `@media` block (lines 254-261) overrides PrimeVue's runtime inline styles. Keep these but add a comment:

```css
/* !important required: PrimeVue injects inline styles at runtime that cannot be specificity-overridden */
```

**Step 3: Verify**

Run: `npx vue-tsc -b`
Expected: No errors

---

### Task 6: design-tokens.css — Easing Cleanup

**Files:**
- Modify: `src/styles/design-tokens.css`

**Step 1: Remove duplicate easing aliases (lines 187-192)**

Delete these lines:

```css
/* DELETE: */
--ease-in: cubic-bezier(0.4, 0, 1, 1);
--ease-out: cubic-bezier(0, 0, 0.2, 1);
--ease-in-out: cubic-bezier(0.4, 0, 0.2, 1);
--ease-bounce: cubic-bezier(0.68, -0.55, 0.265, 1.55);
--ease-smooth: cubic-bezier(0.25, 0.1, 0.25, 1);
--ease-elastic: cubic-bezier(0.68, -0.3, 0.265, 1.3);
```

**Step 2: Add `--ease-in` as alias for backward compat**

After the authoritative 4 curves (line 104), add:

```css
/* Backward-compat aliases */
--ease-in: var(--ease-standard);
```

**Step 3: Verify**

Run: `npx vue-tsc -b`
Expected: No errors

---

### Task 7: App.vue — Easing Unification

**Files:**
- Modify: `src/App.vue`

**Step 1: Replace all hardcoded cubic-bezier values**

| Line | Current | Replace with |
|------|---------|-------------|
| 28 | `cubic-bezier(0.25, 0.1, 0.25, 1)` | `var(--ease-standard)` |
| 34 | `cubic-bezier(0.4, 0, 0.2, 1)` | `var(--ease-standard)` |
| 63 | `cubic-bezier(0.25, 0.1, 0.25, 1)` | `var(--ease-standard)` |
| 67 | `cubic-bezier(0.4, 0, 0.2, 1)` | `var(--ease-standard)` |
| 94 | `cubic-bezier(0.68, -0.3, 0.265, 1.3)` | `var(--ease-spring)` |
| 98 | `cubic-bezier(0.4, 0, 1, 1)` | `var(--ease-in)` |

**Step 2: Verify**

Run: `npx vue-tsc -b`
Expected: No errors

---

### Task 8: HomeView — Vue 3 Code Quality

**Files:**
- Modify: `src/views/HomeView.vue`

**Step 1: Fix View Transition API**

In `navigateWithTransition` (lines 188-197):

```typescript
// Before:
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

// After (add nextTick):
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

// Before:
document.startViewTransition(async () => {
  router.push(path);
  await router.isReady();
});

// After:
document.startViewTransition(async () => {
  await router.push(path);
  await nextTick();
});
```

**Step 2: Harden LocalStorage parsing**

In `shouldShowSplash` (line 32):

```typescript
// Before:
return Date.now() - parseInt(lastSeenStr, 10) >= SPLASH_COOLDOWN_MS;

// After:
const parsed = Number(lastSeenStr);
if (!Number.isFinite(parsed)) return true;
return Date.now() - parsed >= SPLASH_COOLDOWN_MS;
```

**Step 3: Verify**

Run: `npx vue-tsc -b`
Expected: No errors

---

### Task 9: Final Verification

**Step 1: Type check**

Run: `npx vue-tsc -b`
Expected: No errors

**Step 2: Production build**

Run: `npm run build`
Expected: Exit code 0

**Step 3: Manual QA checklist**

Start dev server: `npm run dev:full`

| # | Test | Method | Expected |
|---|------|--------|----------|
| 1 | Mobile nav buttons visible | Resize to 375px, check mobile-actions | Home, Blog, Timeline, Theme, Mute all visible |
| 2 | Blog button navigates | Click Blog button in mobile pill | Routes to `/blog` |
| 3 | Timeline button navigates | Click Timeline button in mobile pill | Routes to `/timeline` |
| 4 | Active state highlights | On `/blog`, check Blog button | Gold accent color `#ffc44d` |
| 5 | Touch targets ≥44px | Inspect `.mobile-actions__btn` | `width: 44px; height: 44px` |
| 6 | Scroll-snap proximity mobile | On mobile, scroll homepage | Snaps loosely, no jitter |
| 7 | No forced scroll loop | Scroll to bottom on mobile | Does NOT jump to top |
| 8 | Skeleton fits mobile | Check skeleton on iPhone SE | No overflow |
| 9 | Flying title still works | Desktop, scroll homepage | Title flies to topbar smoothly |
| 10 | Backdrop-filter mobile | Inspect bento-card on mobile | No blur, solid bg |
| 11 | Z-index uses tokens | Inspect SiteTopBar | `var(--z-fixed)` not `999` |
| 12 | No hardcoded easing | Search App.vue for `cubic-bezier` | None found |
| 13 | View Transition works | Click timeline portal card | Smooth transition, no flash |
| 14 | Dark mode works | Toggle theme | All changes work in both modes |

**Step 4: Commit**

```bash
git add -A
git commit -m "fix: mobile nav, scroll perf, CSS tokens, code quality audit remediation"
```
