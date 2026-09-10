<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  classifyCursorTarget,
  CURSOR_IDLE_BREATH_MS,
  isSelectionDrag,
  resolveChargeProgress,
  resolveClickKind,
  resolveCursorShape,
  type CursorClickKind,
  type CursorState,
} from '@/utils/cursorInteraction';

const dotPos = ref<HTMLElement | null>(null);
const textPos = ref<HTMLElement | null>(null);
const ringPos = ref<HTMLElement | null>(null);
const rippleHost = ref<HTMLElement | null>(null);
const state = ref<CursorState>('default');
const pressed = ref(false);
const charging = ref(false);
const selecting = ref(false);
const idle = ref(false);
const scrolling = ref(false);
const label = ref('');
const isVisible = ref(false);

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
// 形变：环沿运动方向拉伸。0 = 正圆；带标签时不形变（标签需要稳定姿态）
let shapeAngle = 0;
let shapeStretch = 0;
let hasLabel = false;
let lastIdleCheck = 0;
let lastMoveAt = 0;
let pressedAt = 0;
let pressOriginX = 0;
let pressOriginY = 0;
let chargeRafPending = false;
let scrollTimer: number | undefined;

const rootClass = computed(() => [
  `cursor--${state.value}`,
  {
    'cursor--press': pressed.value,
    'cursor--charging': charging.value,
    'cursor--selecting': selecting.value,
    'cursor--idle': idle.value,
    'cursor--scrolling': scrolling.value,
    'cursor--labeled': label.value !== '',
    'cursor--visible': isVisible.value,
  },
]);

function updateStateFrom(target: Element | null) {
  const next = classifyCursorTarget(target);
  if (state.value !== next) state.value = next;
  const labeled = target?.closest('[data-cursor-label]');
  const nextLabel = labeled?.getAttribute('data-cursor-label') ?? '';
  if (label.value !== nextLabel) label.value = nextLabel;
  hasLabel = nextLabel !== '';
}

// === 渲染循环：三个图层各写一次 transform；静止收敛后自停 ===
function frame(now: number) {
  rafId = null;
  const k = reducedMotion ? 1 : 0.55; // 点/文本条：轻微平滑去抖
  const kr = reducedMotion ? 1 : 0.18; // 环：拖尾
  const previousRingX = ringX;
  const previousRingY = ringY;
  dotX += (pointerX - dotX) * k;
  dotY += (pointerY - dotY) * k;
  ringX += (pointerX - ringX) * kr;
  ringY += (pointerY - ringY) * kr;

  // 形变方向取环自身的每帧位移（而不是指针位移）：拖尾环才是被拉长的那个，
  // 用它自己的速度算出来的拉伸方向与视觉运动方向一致。
  if (reducedMotion || selecting || hasLabel || !isVisible.value) {
    shapeStretch = 0;
    shapeAngle = 0;
  } else {
    const shape = resolveCursorShape(ringX - previousRingX, ringY - previousRingY);
    shapeAngle = shape.angle;
    // 形变本身也做一点平滑，避免抖动方向时环"抽搐"
    shapeStretch += (shape.stretch - shapeStretch) * 0.25;
    if (shapeStretch < 0.002) shapeStretch = 0;
  }

  const dotEl = dotPos.value;
  const textEl = textPos.value;
  const ringEl = ringPos.value;
  const dotTransform = `translate3d(${dotX.toFixed(2)}px, ${dotY.toFixed(2)}px, 0)`;
  if (dotEl) dotEl.style.transform = dotTransform;
  if (textEl) textEl.style.transform = dotTransform;
  if (ringEl) {
    ringEl.style.transform = shapeStretch > 0
      ? `translate3d(${ringX.toFixed(2)}px, ${ringY.toFixed(2)}px, 0) rotate(${shapeAngle.toFixed(2)}deg) scale(${(1 + shapeStretch).toFixed(3)}, ${(1 - shapeStretch).toFixed(3)})`
      : `translate3d(${ringX.toFixed(2)}px, ${ringY.toFixed(2)}px, 0)`;
  }

  // 空闲呼吸：移动停止一段时间后给环一个"我还醒着"的提示。
  // 用 40ms 粒度抽查即可，没必要每帧比较时间戳。
  if (now - lastIdleCheck > 40) {
    lastIdleCheck = now;
    const nextIdle = !pressed.value && now - lastMoveAt >= CURSOR_IDLE_BREATH_MS;
    if (idle.value !== nextIdle) idle.value = nextIdle;
  }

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

// === 点击涟漪 ===
// 单池复用 + 每类点击换 class + WAAPI 合成器动画：零 DOM 增删。
// 四类点击走四套节奏，构成"点击语言"：
//   action  落到真实控件上——外环扩散 + 内芯迸发（最重）；
//   surface 落到聚光卡片/展示面上——单层中等扩散；
//   blank   落到空白处（空点击）——虚线圈缓慢散开 + 极轻落尘（最轻、最慢）；
//   text    落到正文里——光标条一次快速脉冲（不抢阅读）。
const RIPPLE_SLOTS = 5;
let rippleIndex = 0;
const rippleEls: HTMLElement[] = [];
const coreEls: HTMLElement[] = [];

const BURST_TIMING: Record<CursorClickKind, {
  ringSize: number;
  ringFrom: number;
  ringTo: number;
  ringOpacity: number;
  ringDuration: number;
  ringEasing: string;
  core: boolean;
}> = {
  action: { ringSize: 52, ringFrom: 0.35, ringTo: 1.6, ringOpacity: 0.6, ringDuration: 520, ringEasing: 'cubic-bezier(0.22, 1, 0.36, 1)', core: true },
  surface: { ringSize: 46, ringFrom: 0.3, ringTo: 1.2, ringOpacity: 0.42, ringDuration: 470, ringEasing: 'cubic-bezier(0.22, 1, 0.36, 1)', core: false },
  blank: { ringSize: 30, ringFrom: 0.5, ringTo: 2.6, ringOpacity: 0.3, ringDuration: 760, ringEasing: 'cubic-bezier(0.16, 1, 0.3, 1)', core: false },
  text: { ringSize: 22, ringFrom: 0.8, ringTo: 1.5, ringOpacity: 0.5, ringDuration: 300, ringEasing: 'cubic-bezier(0.22, 1, 0.36, 1)', core: false },
};

function spawnBurst(x: number, y: number, kind: CursorClickKind, charge = 0) {
  if (reducedMotion) return;
  const host = rippleHost.value;
  if (!host) return;
  const slot = rippleIndex % RIPPLE_SLOTS;
  rippleIndex += 1;

  const timing = BURST_TIMING[kind];
  // 蓄力放大：长按越久，松手时外环越大越慢（最多 +45% 尺寸、+30% 时长）
  const scaleBoost = 1 + charge * 0.45;

  let el = rippleEls[slot];
  if (!el) {
    el = document.createElement('span');
    host.appendChild(el);
    rippleEls[slot] = el;
  }
  el.className = `cursor-ripple cursor-ripple--${kind}`;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.width = `${timing.ringSize * scaleBoost}px`;
  el.style.height = `${timing.ringSize * scaleBoost}px`;
  el.animate(
    [
      { transform: `translate(-50%, -50%) scale(${timing.ringFrom})`, opacity: timing.ringOpacity },
      { transform: `translate(-50%, -50%) scale(${timing.ringTo})`, opacity: 0 },
    ],
    { duration: timing.ringDuration * (1 + charge * 0.3), easing: timing.ringEasing },
  ).finished.catch(() => undefined);

  const core = coreEls[slot];
  if (!timing.core) {
    if (core) core.style.opacity = '0';
    return;
  }
  let coreEl = core;
  if (!coreEl) {
    coreEl = document.createElement('span');
    coreEl.className = 'cursor-ripple-core';
    host.appendChild(coreEl);
    coreEls[slot] = coreEl;
  }
  coreEl.style.left = `${x}px`;
  coreEl.style.top = `${y}px`;
  coreEl.style.opacity = '';
  coreEl.style.width = `${18 * scaleBoost}px`;
  coreEl.style.height = `${18 * scaleBoost}px`;
  coreEl.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.4)', opacity: 0.85 },
      { transform: 'translate(-50%, -50%) scale(1.15)', opacity: 0 },
    ],
    { duration: 300 + charge * 160, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  ).finished.catch(() => undefined);
}

/** 蓄力进度写进 CSS 变量：环用 conic-gradient 画出可读的"充能弧"。 */
function paintCharge(progress: number) {
  const ringEl = ringPos.value;
  if (!ringEl) return;
  ringEl.style.setProperty('--cursor-charge', progress.toFixed(3));
}

function startChargeLoop() {
  const tick = () => {
    const progress = resolveChargeProgress(performance.now() - pressedAt);
    paintCharge(progress);
    // 只有真的越过长按阈值才切换到充能外观：普通快点的按下态不该闪一下进度环
    if (progress > 0 && !charging.value) charging.value = true;
    if (progress >= 1 || !pressed.value) {
      chargeRafPending = false;
      return;
    }
    chargeRafPending = true;
    requestAnimationFrame(tick);
  };
  if (chargeRafPending) return;
  chargeRafPending = true;
  requestAnimationFrame(tick);
}

function endCharge(): number {
  const progress = resolveChargeProgress(performance.now() - pressedAt);
  charging.value = false;
  chargeRafPending = false;
  paintCharge(0);
  return progress;
}

// === 指针事件 ===
function onPointerMove(event: PointerEvent) {
  if (event.pointerType && event.pointerType !== 'mouse') return;
  pointerX = event.clientX;
  pointerY = event.clientY;
  pointerDirty = true;
  idleFrames = 0;
  lastMoveAt = performance.now();
  if (idle.value) idle.value = false;
  if (!isVisible.value) isVisible.value = true;
  ensureLoop();
  updateStateFrom(event.target instanceof Element ? event.target : null);

  // 文本态按下拖动 = 正在选字：此时收起涟漪与形变，只留一条选择透镜
  if (pressed.value) {
    const travel = Math.hypot(event.clientX - pressOriginX, event.clientY - pressOriginY);
    const nextSelecting = isSelectionDrag(state.value, true, travel);
    if (selecting.value !== nextSelecting) selecting.value = nextSelecting;
  }
}

function onPointerDown(event: PointerEvent) {
  if (event.pointerType && event.pointerType !== 'mouse') return;
  if (event.button !== 0) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target) updateStateFrom(target);
  pressed.value = true;
  pressedAt = performance.now();
  pressOriginX = event.clientX;
  pressOriginY = event.clientY;
  selecting.value = false;
  startChargeLoop();
}

function onPointerUp(event: PointerEvent) {
  if (event.pointerType && event.pointerType !== 'mouse') return;
  pressed.value = false;
  const charge = endCharge();
  const wasSelecting = selecting.value;
  selecting.value = false;
  const target = document.elementFromPoint(event.clientX, event.clientY);
  if (target) updateStateFrom(target);
  // 拖选结束不补爆点：用户要的是选中的文本，不是特效
  if (wasSelecting) return;
  spawnBurst(event.clientX, event.clientY, resolveClickKind(state.value), charge);
}

/** 双击补两圈错峰扩散，给"连击"一个明确的第二拍。 */
function onDoubleClick(event: MouseEvent) {
  if (reducedMotion) return;
  const kind = resolveClickKind(state.value);
  window.setTimeout(() => spawnBurst(event.clientX, event.clientY, kind, 0.35), 40);
  window.setTimeout(() => spawnBurst(event.clientX, event.clientY, kind === 'blank' ? 'surface' : kind, 0.6), 150);
}

function hideCursor() {
  isVisible.value = false;
  pressed.value = false;
  charging.value = false;
  selecting.value = false;
  idle.value = false;
  state.value = 'default';
  label.value = '';
  hasLabel = false;
  chargeRafPending = false;
  paintCharge(0);
}

let mediaQuery: MediaQueryList | undefined;
let listenersBound = false;

function onScrollRefresh() {
  const target = document.elementFromPoint(pointerX, pointerY);
  if (target) updateStateFrom(target);
}

/** 滚动中环轻微收拢，提示"页面在动"，停手后 140ms 复位。 */
function onScroll() {
  onScrollRefresh();
  if (!reducedMotion) scrolling.value = true;
  if (scrollTimer !== undefined) window.clearTimeout(scrollTimer);
  scrollTimer = window.setTimeout(() => {
    scrolling.value = false;
    scrollTimer = undefined;
  }, 140);
}

function bindListeners() {
  if (listenersBound) return;
  listenersBound = true;
  document.documentElement.classList.add('custom-cursor-active');
  document.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerdown', onPointerDown, { passive: true });
  document.addEventListener('pointerup', onPointerUp, { passive: true });
  document.addEventListener('dblclick', onDoubleClick, { passive: true });
  document.addEventListener('pointercancel', hideCursor, { passive: true });
  document.addEventListener('scroll', onScroll, { passive: true, capture: true });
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
  document.removeEventListener('dblclick', onDoubleClick);
  document.removeEventListener('pointercancel', hideCursor);
  document.removeEventListener('scroll', onScroll, true);
  document.removeEventListener('visibilitychange', onVisibilityChange);
  document.documentElement.removeEventListener('mouseleave', hideCursor);
  window.removeEventListener('blur', hideCursor);
  if (scrollTimer !== undefined) {
    window.clearTimeout(scrollTimer);
    scrollTimer = undefined;
  }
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
      <div ref="ringPos" class="cursor-layer cursor-layer--ring">
        <span class="cursor-ring"></span>
        <span class="cursor-halo"></span>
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

/* 环层是唯一被旋转/拉伸的层：transform-origin 落在 0×0 盒子的原点，
   也就是环心，所以朝向形变天然绕环心发生 */
.cursor-layer--ring {
  transform-origin: 0 0;
}

/* === 定位层内的视觉件：尺寸固定，状态变化全走 transform/opacity === */

.cursor-dot,
.cursor-textbar,
.cursor-ring,
.cursor-halo {
  position: absolute;
  left: 0;
  top: 0;
  display: block;
  transition:
    transform 0.22s var(--ease-spring),
    opacity 0.16s ease,
    background-color 0.18s ease,
    border-color 0.18s ease,
    box-shadow 0.18s ease;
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

/* 极淡的外晕：只在"可点击"与蓄力时出现，给环一层体积感 */
.cursor-halo {
  width: 62px;
  height: 62px;
  margin: -31px 0 0 -31px;
  border-radius: 50%;
  background: radial-gradient(circle, color-mix(in srgb, var(--color-primary) 16%, transparent), transparent 68%);
  opacity: 0;
  transform: scale(0.5);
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
.cursor--hover .cursor-halo {
  opacity: 1;
  transform: scale(1);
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
.cursor--press .cursor-textbar {
  transform: scale(0.35);
}

/* 蓄力（长按）：环用 conic-gradient 画出充能弧，进度由 --cursor-charge 驱动 */
.cursor--charging .cursor-ring {
  transform: scale(1.08);
  border-color: color-mix(in srgb, var(--color-primary) 30%, transparent);
  background:
    conic-gradient(
      from -90deg,
      color-mix(in srgb, var(--color-primary) 78%, transparent) calc(var(--cursor-charge, 0) * 360deg),
      transparent 0
    );
}
.cursor--charging .cursor-halo {
  opacity: calc(0.35 + var(--cursor-charge, 0) * 0.65);
  transform: scale(calc(0.8 + var(--cursor-charge, 0) * 0.5));
}

/* 文本拖选：环收成"选择透镜"，点与文本条让位 */
.cursor--selecting .cursor-ring {
  opacity: 1;
  transform: scaleX(0.16) scaleY(1.25);
  border-color: color-mix(in srgb, var(--color-primary) 78%, transparent);
}
.cursor--selecting .cursor-dot,
.cursor--selecting .cursor-textbar {
  opacity: 0;
}

/* 空闲呼吸：长时间不动时环极缓地明暗起伏，提示指针仍然在位 */
.cursor--idle .cursor-ring {
  animation: cursor-idle-breath 3.4s ease-in-out infinite;
}
.cursor--idle .cursor-dot {
  opacity: 0.72;
}

@keyframes cursor-idle-breath {
  0%, 100% { opacity: 0.45; }
  50% { opacity: 1; }
}

/* 滚动中：环收拢一档，表示页面正在移动 */
.cursor--scrolling .cursor-ring {
  transform: scale(0.5);
}
.cursor--scrolling.cursor--hover .cursor-ring {
  transform: scale(0.84);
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

/* 点击涟漪：单池复用，四类点击各自一套节奏（见 BURST_TIMING） */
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
  transform: translate(-50%, -50%);
}
/* 空点击：虚线圈 + 低对比度，只做"点到空气里"的轻回声，不喧宾夺主 */
.cursor-ripple--blank {
  border-style: dashed;
  border-width: 1px;
  border-color: color-mix(in srgb, var(--text-main) 45%, transparent);
}
/* 表面点击：介于动作与空白之间 */
.cursor-ripple--surface {
  border-color: color-mix(in srgb, var(--color-primary) 52%, transparent);
}
/* 文本点击：贴住光标条的一记短脉冲 */
.cursor-ripple--text {
  border-width: 1px;
  border-color: color-mix(in srgb, var(--color-primary) 70%, transparent);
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
  .cursor-halo,
  .cursor-root {
    transition-duration: 0.01ms;
  }
  .cursor--idle .cursor-ring {
    animation: none;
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
