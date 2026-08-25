<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';

type CursorState = 'default' | 'hover' | 'text' | 'spotlight';

const dotPos = ref<HTMLElement | null>(null);
const textPos = ref<HTMLElement | null>(null);
const ringPos = ref<HTMLElement | null>(null);
const rippleHost = ref<HTMLElement | null>(null);
const state = ref<CursorState>('default');
const pressed = ref(false);
const label = ref('');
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
  // 歌单抽屉的可点行：点击=播放/暂停，不能因为它是 <li> 就落进文本态
  // （文本态会隐藏圆点与拖尾环，看起来像"光标在歌单位置不显示"）
  '.music-daily-track',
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

// === 指针状态（纯变量，不进响应式） ===
let pointerX = -100;
let pointerY = -100;
// 点/文本条：近即时跟随；环：拖尾跟随
let dotX = -100;
let dotY = -100;
let ringX = -100;
let ringY = -100;
let rafId: number | null = null;
let idleFrames = 0;
let pointerDirty = false;
let reducedMotion = false;

const rootClass = computed(() => [
  `cursor--${state.value}`,
  { 'cursor--press': pressed.value, 'cursor--labeled': label.value !== '', 'cursor--visible': isVisible.value },
]);

function classifyTarget(target: Element | null): CursorState {
  if (!target) return 'default';
  if (target.closest('[disabled], [aria-disabled="true"]')) return 'default';
  if (target.closest(INTERACTIVE_SELECTOR)) return 'hover';
  if (target.closest('.spotlight-card')) return 'spotlight';
  if (target.closest(TEXT_SELECTOR)) return 'text';
  return 'default';
}

function updateStateFrom(target: Element | null) {
  const next = classifyTarget(target);
  if (state.value !== next) state.value = next;
  const labeled = target?.closest('[data-cursor-label]');
  const nextLabel = labeled?.getAttribute('data-cursor-label') ?? '';
  if (label.value !== nextLabel) label.value = nextLabel;
}

// === 渲染循环：三个图层各写一次 transform；静止收敛后自停 ===
function frame() {
  rafId = null;
  const k = reducedMotion ? 1 : 0.55; // 点/文本条：轻微平滑去抖
  const kr = reducedMotion ? 1 : 0.18; // 环：拖尾
  dotX += (pointerX - dotX) * k;
  dotY += (pointerY - dotY) * k;
  ringX += (pointerX - ringX) * kr;
  ringY += (pointerY - ringY) * kr;

  const dotEl = dotPos.value;
  const textEl = textPos.value;
  const ringEl = ringPos.value;
  if (dotEl) dotEl.style.transform = `translate3d(${dotX.toFixed(2)}px, ${dotY.toFixed(2)}px, 0)`;
  if (textEl) textEl.style.transform = `translate3d(${dotX.toFixed(2)}px, ${dotY.toFixed(2)}px, 0)`;
  if (ringEl) ringEl.style.transform = `translate3d(${ringX.toFixed(2)}px, ${ringY.toFixed(2)}px, 0)`;

  const settled =
    Math.abs(pointerX - dotX) < 0.05
    && Math.abs(pointerY - dotY) < 0.05
    && Math.abs(pointerX - ringX) < 0.05
    && Math.abs(pointerY - ringY) < 0.05;

  if (settled && !pointerDirty) {
    idleFrames += 1;
    if (idleFrames > 45) return; // 完全静止：循环自停，下次移动重启
  } else {
    idleFrames = 0;
  }
  pointerDirty = false;
  rafId = requestAnimationFrame(frame);
}

function ensureLoop() {
  if (rafId === null) rafId = requestAnimationFrame(frame);
}

// === 点击涟漪：3 个预建节点轮转 + WAAPI 合成器动画，零 DOM 增删 ===
const RIPPLE_COUNT = 3;
let rippleIndex = 0;
const rippleEls: HTMLElement[] = [];
const coreEls: HTMLElement[] = [];

function spawnRipple(x: number, y: number) {
  if (reducedMotion) return;
  const host = rippleHost.value;
  if (!host) return;
  const slot = rippleIndex % RIPPLE_COUNT;
  rippleIndex += 1;

  let el = rippleEls[slot];
  if (!el) {
    el = document.createElement('span');
    el.className = 'cursor-ripple';
    host.appendChild(el);
    rippleEls[slot] = el;
  }
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.35)', opacity: 0.6 },
      { transform: 'translate(-50%, -50%) scale(1.6)', opacity: 0 },
    ],
    { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  );

  // 内芯：实心小盘快速迸发后消失，给点击"按下水面"的触感
  let core = coreEls[slot];
  if (!core) {
    core = document.createElement('span');
    core.className = 'cursor-ripple-core';
    host.appendChild(core);
    coreEls[slot] = core;
  }
  core.style.left = `${x}px`;
  core.style.top = `${y}px`;
  core.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.4)', opacity: 0.85 },
      { transform: 'translate(-50%, -50%) scale(1.15)', opacity: 0 },
    ],
    { duration: 300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  );
}

// === 指针事件 ===
function onPointerMove(event: PointerEvent) {
  if (event.pointerType && event.pointerType !== 'mouse') return;
  pointerX = event.clientX;
  pointerY = event.clientY;
  pointerDirty = true;
  idleFrames = 0;
  if (!isVisible.value) isVisible.value = true;
  ensureLoop();
  updateStateFrom(event.target instanceof Element ? event.target : null);
}

function onPointerDown(event: PointerEvent) {
  if (event.pointerType && event.pointerType !== 'mouse') return;
  if (event.button !== 0) return;
  pressed.value = true;
  spawnRipple(event.clientX, event.clientY);
}

function onPointerUp(event: PointerEvent) {
  if (event.pointerType && event.pointerType !== 'mouse') return;
  pressed.value = false;
  updateStateFrom(document.elementFromPoint(event.clientX, event.clientY));
}

function hideCursor() {
  isVisible.value = false;
  pressed.value = false;
  state.value = 'default';
  label.value = '';
}

let mediaQuery: MediaQueryList | undefined;
let listenersBound = false;

function onScrollRefresh() {
  updateStateFrom(document.elementFromPoint(pointerX, pointerY));
}

function bindListeners() {
  if (listenersBound) return;
  listenersBound = true;
  document.documentElement.classList.add('custom-cursor-active');
  document.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerdown', onPointerDown, { passive: true });
  document.addEventListener('pointerup', onPointerUp, { passive: true });
  document.addEventListener('pointercancel', hideCursor, { passive: true });
  document.addEventListener('scroll', onScrollRefresh, { passive: true, capture: true });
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
  document.removeEventListener('scroll', onScrollRefresh, true);
  document.removeEventListener('visibilitychange', onVisibilityChange);
  document.documentElement.removeEventListener('mouseleave', hideCursor);
  window.removeEventListener('blur', hideCursor);
  cancelPendingFrames();
  hideCursor();
}

function onVisibilityChange() {
  if (document.hidden) hideCursor();
}

function cancelPendingFrames() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

function handleCapabilityChange(event: MediaQueryListEvent | MediaQueryList) {
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
});
</script>

<template>
  <!-- 挂到 body 根部：此前挂在 SceneShell 的 global-overlays 插槽里，被
       .scene-shell__overlays（z-index: var(--z-modal)=1050）的堆叠上下文锁住，
       而 Teleport 到 body 的浮层（如歌单抽屉 z-index 1064）会整体盖住光标层，
       表现为"光标在歌单位置不显示"。脱离到 body 后，本层的最大 z-index 才
       对所有浮层真正生效。 -->
  <Teleport to="body">
    <div class="cursor-root" :class="rootClass" aria-hidden="true">
      <div ref="dotPos" class="cursor-layer">
        <span class="cursor-dot"></span>
      </div>
      <div ref="textPos" class="cursor-layer">
        <span class="cursor-textbar"></span>
      </div>
      <div ref="ringPos" class="cursor-layer">
        <span class="cursor-ring"></span>
        <span v-if="label" class="cursor-label">{{ label }}</span>
      </div>
      <div ref="rippleHost" class="cursor-ripples"></div>
    </div>
  </Teleport>
</template>

<style scoped>
.cursor-root {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 2147483646;
  opacity: 0;
  transition: opacity 0.15s ease;
  display: none;
}

.cursor--visible {
  opacity: 1;
}

.cursor-layer {
  position: fixed;
  left: 0;
  top: 0;
  will-change: transform;
}

/* === 定位层内的视觉件：尺寸固定，状态变化全走 transform/opacity === */

.cursor-dot,
.cursor-textbar,
.cursor-ring {
  position: absolute;
  left: 0;
  top: 0;
  display: block;
  transition:
    transform 0.22s var(--ease-spring),
    opacity 0.16s ease,
    background-color 0.18s ease,
    border-color 0.18s ease;
}

/* 精准点：白芯 + 深色描边双色调。此前依赖 mix-blend-mode: difference 反色，
   但 .cursor-root（fixed + z-index）与 .cursor-layer（will-change）各自形成
   独立堆叠上下文，difference 只能对透明底混合——白色原样输出，在博客详情
   页的米白正文上几乎不可见。双色调在任何表面（图片/玻璃/明暗主题）都保精度 */
.cursor-dot {
  width: 7px;
  height: 7px;
  margin: -3.5px 0 0 -3.5px;
  border-radius: 50%;
  background: #fff;
  box-shadow:
    0 0 0 1px rgba(23, 18, 15, 0.62),
    0 1px 5px rgba(23, 18, 15, 0.38);
}

/* 拖尾环：44px 基准，默认缩至 28px 观感 */
.cursor-ring {
  width: 46px;
  height: 46px;
  margin: -23px 0 0 -23px;
  border-radius: 50%;
  border: 1.5px solid color-mix(in srgb, var(--color-primary) 62%, transparent);
  transform: scale(0.62);
  background: transparent;
}

/* 文本条：默认隐藏，text 态与环交叉淡替；同款双色调保证压浅色正文可读 */
.cursor-textbar {
  width: 2.5px;
  height: 21px;
  margin: -10.5px 0 0 -1.25px;
  border-radius: 2px;
  background: #fff;
  box-shadow:
    0 0 0 1px rgba(23, 18, 15, 0.62),
    0 1px 5px rgba(23, 18, 15, 0.38);
  opacity: 0;
  transform: scale(0.6);
}

/* === 状态语言 === */
.cursor--hover .cursor-ring {
  transform: scale(1);
  background: color-mix(in srgb, var(--color-primary) 9%, transparent);
}
.cursor--hover .cursor-dot {
  transform: scale(0.72);
}

.cursor--spotlight .cursor-ring {
  transform: scale(0.9);
  border-style: dashed;
  border-color: color-mix(in srgb, var(--text-main) 45%, transparent);
}

.cursor--text .cursor-ring {
  opacity: 0;
  transform: scale(0.4);
}
.cursor--text .cursor-textbar {
  opacity: 1;
  transform: scale(1);
}
.cursor--text .cursor-dot {
  opacity: 0;
}

/* 按压：点与环同步收缩加深（叠加在任意状态上） */
.cursor--press .cursor-dot {
  transform: scale(0.55);
}
.cursor--press .cursor-ring {
  transform: scale(0.8);
}

/* 带标签的悬停：环放大承载 mono 标签 */
.cursor--labeled .cursor-ring {
  transform: scale(1.25);
  background: color-mix(in srgb, var(--surface-card, #fff) 86%, transparent);
  border-color: var(--color-primary);
}
.cursor-label {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--color-primary);
  white-space: nowrap;
}

/* 点击涟漪：外环扩散 + 内芯迸发（双段水花） */
.cursor-ripples {
  position: absolute;
  inset: 0;
}
.cursor-ripple {
  position: absolute;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  border: 1.5px solid var(--color-primary);
  opacity: 0;
  pointer-events: none;
}
.cursor-ripple-core {
  position: absolute;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--color-primary) 55%, transparent);
  opacity: 0;
  pointer-events: none;
}

@media (hover: hover) and (pointer: fine) {
  .cursor-root {
    display: block;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cursor-dot,
  .cursor-textbar,
  .cursor-ring,
  .cursor-root {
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
