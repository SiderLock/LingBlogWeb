<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';

type CursorState = 'default' | 'hover' | 'click' | 'text' | 'spotlight';

const cursorEl = ref<HTMLElement | null>(null);
const state = ref<CursorState>('default');
const isVisible = ref(false);

const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button:not(:disabled)',
  'select:not(:disabled)',
  'summary',
  '[role="button"]',
  '[role="link"]',
  '[tabindex]:not([tabindex="-1"])',
  'label',
  '.bento-card',
  '.capsule',
  '.sound-toggle',
].join(',');

const TEXT_SELECTOR = [
  'input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"])',
  'textarea',
  '[contenteditable="true"]',
  '.ProseMirror',
  'p',
  'li',
  'blockquote',
  'pre',
  'code',
  'h1',
  'h2',
  'h3',
  'h4',
].join(',');

let pointerX = -100;
let pointerY = -100;
let rafId: number | null = null;
let stateRefreshRafId: number | null = null;
let mediaQuery: MediaQueryList | undefined;
let listenersBound = false;

function classifyTarget(target: Element | null): CursorState {
  if (!target) return 'default';
  if (target.closest('[disabled], [aria-disabled="true"]')) return 'default';
  if (target.closest(INTERACTIVE_SELECTOR)) return 'hover';
  if (target.closest('.spotlight-card')) return 'spotlight';
  if (target.closest(TEXT_SELECTOR)) return 'text';
  return 'default';
}

function applyPointerFrame() {
  rafId = null;
  const element = cursorEl.value;
  if (!element) return;
  element.style.transform = `translate3d(${pointerX}px, ${pointerY}px, 0)`;
}

function schedulePointerFrame() {
  if (rafId === null) rafId = requestAnimationFrame(applyPointerFrame);
}

function applyStateAtPointer() {
  stateRefreshRafId = null;
  if (!isVisible.value) return;
  const target = document.elementFromPoint(pointerX, pointerY);
  const nextState = classifyTarget(target);
  if (state.value !== nextState) state.value = nextState;
}

function scheduleStateRefresh() {
  if (stateRefreshRafId !== null) return;
  stateRefreshRafId = requestAnimationFrame(applyStateAtPointer);
}

function refreshStateAtPointer() {
  if (!isVisible.value) return;
  scheduleStateRefresh();
}

function onPointerMove(event: PointerEvent) {
  if (event.pointerType && event.pointerType !== 'mouse') return;
  pointerX = event.clientX;
  pointerY = event.clientY;
  if (!isVisible.value) isVisible.value = true;
  schedulePointerFrame();

  const nextState = classifyTarget(event.target instanceof Element ? event.target : null);
  if (state.value !== nextState) state.value = nextState;
}

function onPointerDown(event: PointerEvent) {
  if (event.pointerType && event.pointerType !== 'mouse') return;
  if (event.button === 0) state.value = 'click';
}

function onPointerUp(event: PointerEvent) {
  if (event.pointerType && event.pointerType !== 'mouse') return;
  refreshStateAtPointer();
}

function hideCursor() {
  isVisible.value = false;
  state.value = 'default';
}

function cancelPendingFrames() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (stateRefreshRafId !== null) {
    cancelAnimationFrame(stateRefreshRafId);
    stateRefreshRafId = null;
  }
}

function onVisibilityChange() {
  if (document.hidden) hideCursor();
}

function bindListeners() {
  if (listenersBound) return;
  listenersBound = true;
  document.documentElement.classList.add('custom-cursor-active');
  document.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerdown', onPointerDown, { passive: true });
  document.addEventListener('pointerup', onPointerUp, { passive: true });
  document.addEventListener('pointercancel', hideCursor, { passive: true });
  document.addEventListener('scroll', refreshStateAtPointer, { passive: true, capture: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
  document.documentElement.addEventListener('mouseleave', hideCursor);
  window.addEventListener('blur', hideCursor);
}

function unbindListeners() {
  if (!listenersBound) return;
  listenersBound = false;
  document.documentElement.classList.remove('custom-cursor-active');
  document.removeEventListener('pointermove', onPointerMove);
  document.removeEventListener('pointerdown', onPointerDown);
  document.removeEventListener('pointerup', onPointerUp);
  document.removeEventListener('pointercancel', hideCursor);
  document.removeEventListener('scroll', refreshStateAtPointer, true);
  document.removeEventListener('visibilitychange', onVisibilityChange);
  document.documentElement.removeEventListener('mouseleave', hideCursor);
  window.removeEventListener('blur', hideCursor);
  cancelPendingFrames();
  hideCursor();
}

function handleCapabilityChange(event: MediaQueryListEvent | MediaQueryList) {
  if (event.matches) bindListeners();
  else unbindListeners();
}

onMounted(() => {
  mediaQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
  handleCapabilityChange(mediaQuery);
  mediaQuery.addEventListener('change', handleCapabilityChange);
});

onUnmounted(() => {
  mediaQuery?.removeEventListener('change', handleCapabilityChange);
  unbindListeners();
  cancelPendingFrames();
});
</script>

<template>
  <div
    ref="cursorEl"
    class="cursor"
    :class="[`cursor--${state}`, { 'cursor--visible': isVisible }]"
    aria-hidden="true"
  >
    <span class="cursor__shape"></span>
  </div>
</template>

<style scoped>
.cursor {
  position: fixed;
  left: 0;
  top: 0;
  width: 1px;
  height: 1px;
  pointer-events: none;
  z-index: 2147483646;
  opacity: 0;
  transform: translate3d(-100px, -100px, 0);
  transition: opacity 0.1s ease;
  display: none;
  will-change: transform;
}

.cursor--visible {
  opacity: 1;
}

.cursor__shape {
  position: absolute;
  left: 0;
  top: 0;
  width: 8px;
  height: 8px;
  border: 1.5px solid transparent;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 4px rgba(255, 255, 255, 0.46);
  transform: translate(-50%, -50%);
  transition:
    width 0.11s var(--ease-standard),
    height 0.11s var(--ease-standard),
    border-color 0.1s ease,
    border-radius 0.1s ease,
    background-color 0.1s ease,
    box-shadow 0.12s ease,
    transform 0.08s ease;
  will-change: width, height, transform;
}

.cursor--hover .cursor__shape {
  width: 30px;
  height: 30px;
  background: rgba(245, 158, 66, 0.08);
  border-color: var(--accent);
  box-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.16) inset,
    0 0 14px var(--accent-glow);
}

.cursor--click .cursor__shape {
  transform: translate(-50%, -50%) scale(0.62);
  background: var(--accent);
  border-color: transparent;
}

.cursor--text .cursor__shape {
  width: 2px;
  height: 22px;
  border: 0;
  border-radius: 2px;
  background: var(--accent);
  box-shadow: 0 0 7px var(--accent-glow);
}

.cursor--spotlight .cursor__shape {
  width: 5px;
  height: 5px;
  border: 0;
  background: rgba(255, 255, 255, 0.72);
  box-shadow: 0 0 8px rgba(255, 255, 255, 0.34);
}

@media (hover: hover) and (pointer: fine) {
  .cursor {
    display: block;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cursor,
  .cursor__shape {
    transition-duration: 0.01ms;
  }
}
</style>

<style>
@media (hover: hover) and (pointer: fine) {
  html.custom-cursor-active,
  html.custom-cursor-active body,
  html.custom-cursor-active *,
  html.custom-cursor-active *::before,
  html.custom-cursor-active *::after {
    cursor: none !important;
  }
}
</style>
