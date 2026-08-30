# Mobile & Performance Audit Remediation

**Date:** 2026-06-30
**Scope:** Full remediation of 13+ issues across 4 categories from comprehensive UI/UX audit
**Approach:** Category-centric (audit order) — each category is a coherent, testable unit

---

## Category I: Mobile UI/UX Breakage

### 1.1 Mobile Navigation Restoration

**Problem:** `/blog` and `/timeline` are completely inaccessible on mobile. `.nav-links { display: none }` hides the entire nav, and `mobile-actions` only has back/home/theme/mute.

**Solution:** Expand the existing `mobile-actions` floating pill with Blog and Timeline buttons.

- Add `BookOpen` (博客) and `Clock` (编年史) icons from lucide-vue-next
- Button order: `[Back?] → Home → Blog → Timeline → Theme → Mute`
- Wire `@click` to `router.push('/blog')` and `router.push('/timeline')`
- Add `.mobile-actions__btn--active` class with gold accent `#ffc44d` for current route highlight
- Use `activeRoute` computed (already exists in SiteTopBar) to determine active state

**File:** `src/components/layout/SiteTopBar.vue`

### 1.2 Touch Target Resize

**Problem:** `.mobile-actions__btn` is 36×36px, below the 44px minimum from Apple HIG and Material Design.

**Solution:** Increase to 44×44px. Reduce pill padding from 6px to 4px to compensate visually.

- `width: 44px; height: 44px` on `.mobile-actions__btn`
- Icon size stays 20px — the extra 12px is invisible tap area

**File:** `src/components/layout/SiteTopBar.vue`

### 1.3 Scroll Event Throttling

**Problem:** `handleScroll` in SiteTopBar fires raw on every scroll event (100+/sec), blocking main thread.

**Solution:** Wrap with `requestAnimationFrame`.

```typescript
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
```

**File:** `src/components/layout/SiteTopBar.vue`

---

## Category II: Scroll Behavior

### 2.1 Scroll-Snap Mode

**Problem:** `scroll-snap-type: y mandatory` + `100dvh` causes jitter on mobile Safari (calculation偏差, stuck between snaps).

**Solution:** Keep mandatory on desktop, switch to `proximity` on mobile.

```css
.scroll-container {
  scroll-snap-type: y mandatory;
}

@media (max-width: 768px) {
  .scroll-container {
    scroll-snap-type: y proximity;
  }
}
```

**File:** `src/views/HomeView.vue`

### 2.2 Remove Forced Scroll-to-Top Loop

**Problem:** `watch(scrollTop)` forces `scrollTo({ top: 0 })` at 4.3× threshold, disorienting users.

**Solution:** Delete the watcher at lines 177-182. Keep `.dummy-loop-section` as visual padding. Users can return to top via the Home button in mobile-actions.

**File:** `src/views/HomeView.vue`

### 2.3 Skeleton Responsive Height

**Problem:** `<Skeleton height="500px" />` overflows on small screens (iPhone SE = 667px viewport).

**Solution:** Replace with `min(500px, 60dvh)` for responsive clamping.

**File:** `src/views/HomeView.vue`

### 2.4 Hover Media Query Hardening

**Problem:** `handleBentoSpotlight` uses `(hover: hover)` which matches iPad with Magic Keyboard (touch + hover).

**Solution:** Change to `(hover: hover) and (pointer: fine)`.

**File:** `src/views/HomeView.vue`

---

## Category III: Performance

### 3.1 Scroll-Bound Animation — Bypass Vue Reactivity

**Problem:** `flyingTitleStyle` and `flyingBgStyle` computed properties bind `scrollTop` to `:style`, triggering Vue's full reactivity cycle (dependency collection → computed recalc → VNode diff → DOM update) on every scroll frame. Combined with `backdrop-filter: blur(24px)`, this causes per-frame repaints.

**Solution:** Create `useScrollDrivenStyle` composable that delivers scroll values via native DOM manipulation, bypassing Vue reactivity entirely.

**New file:** `src/composables/useScrollDrivenStyle.ts`

```typescript
import { type Ref, watch } from 'vue';
import { useScroll } from '@vueuse/core';

export function useScrollDrivenStyle(
  container: Ref<HTMLElement | null>,
  callback: (scrollTop: number) => void
) {
  const { y } = useScroll(container);
  watch(y, (val) => callback(val), { flush: 'sync' });
}
```

**Refactor in `HomeView.vue`:**
- Add template refs: `flyingTitleEl`, `flyingBgEl`
- Remove `flyingTitleStyle` and `flyingBgStyle` computed properties
- Add `useScrollDrivenStyle(scrollContainer, (scrollTop) => { ... })` that directly sets `element.style.transform`, `.opacity`, `.letterSpacing` on the template refs
- Math (easing, scale, translateY) stays identical — only delivery mechanism changes

### 3.2 Backdrop-Filter Stacking Mitigation

**Problem:** Multiple stacked `backdrop-filter: blur()` causes severe perf on iOS Safari.

**Solution:** On mobile (≤768px), remove blur from `.bento-card` — keep only top-layer glass (nav, mobile-actions).

```css
@media (max-width: 768px) {
  .bento-card {
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    background: var(--bg-glass-strong);
  }
}
```

**File:** `src/views/HomeView.vue`

---

## Category IV: CSS Architecture

### 4.1 Z-Index Token Enforcement

**Problem:** Hardcoded z-index values bypass `design-tokens.css` layer system.

**Replacements:**

| File | Line | Current | Token |
|------|------|---------|-------|
| `SiteTopBar.vue` | 150 | `z-index: 999` | `var(--z-fixed)` |
| `SiteTopBar.vue` | 356 | `z-index: 1001` | `var(--z-popover)` |
| `SiteTopBar.vue` | 466 | `z-index: 999` | `var(--z-fixed)` |
| `HomeView.vue` | 433 | `z-index: 110` | `var(--z-sticky)` |
| `HomeView.vue` | 782 | `z-index: 100` | `var(--z-sticky)` |

Keep `z-index: 10` on content layers (`.scroll-container`, `.bento-matrix`) — these are intentionally below sticky/fixed.

### 4.2 `!important` Cleanup

**Problem:** `main.css` uses `!important` on card backgrounds, borders, shadows — creates maintenance cascade.

**Strategy:** Use `:is()` pseudo-class for specificity boost without `!important`.

```css
:is(.p-card, .card) {
  background: linear-gradient(135deg, var(--glass-bg-strong), var(--glass-bg));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturation)) brightness(var(--glass-brightness));
  /* ... */
}
```

**Exception:** Mobile media query `!important` overrides for PrimeVue runtime styles are **necessary** — keep those with explanatory comment.

### 4.3 Easing Curve Unification

**Problem:** `design-tokens.css` defines 4 standard curves, but `App.vue` and `SiteTopBar.vue` hardcode cubic-bezier values.

**Replacements:**

| File | Current | Token |
|------|---------|-------|
| `App.vue:28` | `cubic-bezier(0.25, 0.1, 0.25, 1)` | `var(--ease-standard)` |
| `App.vue:34` | `cubic-bezier(0.4, 0, 0.2, 1)` | `var(--ease-standard)` |
| `App.vue:63` | `cubic-bezier(0.25, 0.1, 0.25, 1)` | `var(--ease-standard)` |
| `App.vue:94` | `cubic-bezier(0.68, -0.3, 0.265, 1.3)` | `var(--ease-spring)` |
| `App.vue:98` | `cubic-bezier(0.4, 0, 1, 1)` | `var(--ease-in)` |
| `SiteTopBar.vue:182` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | `var(--ease-jelly)` |
| `SiteTopBar.vue:375` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | `var(--ease-jelly)` |

**Also:** Remove duplicate easing aliases from `design-tokens.css` lines 187-192. Keep only the 4 authoritative curves (lines 99-104) plus `--ease-in` as an alias for `--ease-standard`.

---

## Category V: Vue 3 & TypeScript

### 5.1 View Transition API Fix

**Problem:** `document.startViewTransition(async () => { router.push(path); await router.isReady(); })` — `router.isReady()` resolves immediately after app init, not after the new route renders.

**Fix:**

```typescript
import { nextTick } from 'vue';

function navigateWithTransition(path: string) {
  if (!document.startViewTransition) {
    router.push(path);
    return;
  }
  document.startViewTransition(async () => {
    await router.push(path);
    await nextTick();
  });
}
```

### 5.2 LocalStorage Parsing Hardening

**Problem:** `parseInt(lastSeenStr, 10)` on corrupted cache produces `NaN`, causing logic to break silently.

**Fix:**

```typescript
const parsed = Number(lastSeenStr);
if (!Number.isFinite(parsed)) return true; // corrupted → show splash
return Date.now() - parsed >= SPLASH_COOLDOWN_MS;
```

---

## Files Summary

| File | Changes |
|------|---------|
| `src/components/layout/SiteTopBar.vue` | +Blog/Timeline buttons, touch target resize, scroll throttle, z-index tokens, easing tokens |
| `src/views/HomeView.vue` | scroll-snap proximity, remove scroll loop, skeleton height, hover query, scroll-driven style refactor, backdrop-filter mobile, z-index tokens, View Transition fix, LocalStorage hardening |
| `src/composables/useScrollDrivenStyle.ts` | **NEW** — scroll-to-DOM composable |
| `src/styles/main.css` | !important cleanup via :is() specificity |
| `src/styles/design-tokens.css` | Remove duplicate easing aliases |
| `src/App.vue` | Replace hardcoded cubic-bezier with tokens |

## Verification

After implementation, verify:
1. `npx vue-tsc -b` passes (TypeScript)
2. `npm run build` passes (production build)
3. Mobile: Blog and Timeline accessible via expanded mobile-actions pill
4. Mobile: All buttons ≥44px touch target
5. Mobile: Scroll-snap uses proximity mode, no forced loop
6. Mobile: Bento cards render without backdrop-filter
7. Desktop: Flying title animation still smooth
8. Desktop: Scroll-snap mandatory still works
9. Console: No warnings about z-index or easing
10. Dark mode: All changes work in both themes
