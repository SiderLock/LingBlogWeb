<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  classifyCursorTarget,
  CURSOR_CHARGE_ROLLBACK_MS,
  CURSOR_EGG_KAOMOJI_POOL,
  CURSOR_IDLE_BREATH_MS,
  CURSOR_KAOMOJI_GAP_MS,
  CURSOR_KAOMOJI_LIFE_MS,
  CURSOR_KAOMOJI_POOL,
  isSelectionDrag,
  pickEggKind,
  resolveChargeProgress,
  resolveClickKind,
  resolveCursorShape,
  resolveEggProgress,
  resolveKaomojiCount,
  type CursorClickKind,
  type CursorEggKind,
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
// 长按彩蛋：转满后继续按住蓄势，蓄满触发；同一次按住只触发一次
let eggFired = false;
// 上一次出的彩蛋形态，随机时排除——连撞两次给人的观感就是"根本没随机"
let lastEggKind: CursorEggKind | null = null;
// 回退动画 rAF：松开后蓄力弧转回 0，这段过程同时用来冒颜文字
let rollbackRaf: number | null = null;
// 颜文字节点池：与点击涟漪同样单池复用，走 WAAPI，动画路径零 DOM 增删
const KAOMOJI_SLOTS = 26;
let kaomojiIndex = 0;
const kaomojiEls: (HTMLElement | null)[] = new Array(KAOMOJI_SLOTS).fill(null);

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
    const held = performance.now() - pressedAt;
    const progress = resolveChargeProgress(held);
    const egg = resolveEggProgress(held);

    if (egg > 0) {
      // 转满后继续按住：弧保持满格并轻微脉动，同时积蓄彩蛋。
      // 旧实现在 progress >= 1 时就停掉循环，所以转满之后没有任何反馈，
      // 用户也无从知道"再按一会还有东西"。
      paintCharge(Math.min(1, 1 + Math.sin(held / 90) * 0.035));
      if (egg >= 1 && !eggFired) {
        eggFired = true;
        lastEggKind = pickEggKind(lastEggKind);
        fireEgg(lastEggKind, pressOriginX, pressOriginY);
      }
    } else {
      paintCharge(progress);
      // 只有真的越过长按阈值才切换到充能外观：普通快点的按下态不该闪一下进度环
      if (progress > 0 && !charging.value) charging.value = true;
    }

    if (!pressed.value) {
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
  const progress = eggFired ? 1 : resolveChargeProgress(performance.now() - pressedAt);
  charging.value = false;
  chargeRafPending = false;
  startChargeRollback(progress, eggFired);
  eggFired = false;
  return progress;
}

/**
 * 松开后的回退：蓄力弧从当前进度转回 0，颜文字在这段过程里从指针位置飘散。
 *
 * 此前是 endCharge() 里一句 paintCharge(0) 直接清零——没有回退过程，所以"回退"
 * 这个概念在站内根本不存在，是从这次改动才有的。时长即 CURSOR_CHARGE_ROLLBACK_MS，
 * 也是颜文字能冒多久的窗口。
 */
function startChargeRollback(from: number, fromEgg: boolean) {
  if (rollbackRaf !== null) {
    cancelAnimationFrame(rollbackRaf);
    rollbackRaf = null;
  }
  if (reducedMotion) {
    paintCharge(0);
    return;
  }

  spawnChargeKaomoji(pressOriginX, pressOriginY, from, fromEgg);

  const duration = CURSOR_CHARGE_ROLLBACK_MS;
  const started = performance.now();
  const step = () => {
    const k = duration <= 0 ? 1 : Math.min(1, (performance.now() - started) / duration);
    // easeOutQuart：转回得快、收尾慢，与蓄力时的匀速拉开区别
    const eased = 1 - (1 - k) ** 4;
    paintCharge(from * (1 - eased));
    if (k < 1) {
      rollbackRaf = requestAnimationFrame(step);
      return;
    }
    rollbackRaf = null;
    paintCharge(0);
  };
  rollbackRaf = requestAnimationFrame(step);
}

/** 从池里取一个空闲的颜文字节点；池满则放弃本次（宁可少冒，不新建节点）。 */
function takeKaomojiEl(): HTMLElement | null {
  const host = rippleHost.value;
  if (!host) return null;
  for (let i = 0; i < KAOMOJI_SLOTS; i += 1) {
    const slot = (kaomojiIndex + i) % KAOMOJI_SLOTS;
    const existing = kaomojiEls[slot];
    if (!existing) {
      const el = document.createElement('span');
      el.className = 'cursor-kaomoji';
      host.appendChild(el);
      kaomojiEls[slot] = el;
      kaomojiIndex = (slot + 1) % KAOMOJI_SLOTS;
      return el;
    }
    if (existing.dataset.busy !== '1') {
      kaomojiIndex = (slot + 1) % KAOMOJI_SLOTS;
      return existing;
    }
  }
  return null;
}

function paintKaomoji(el: HTMLElement, text: string, size: number, color: string) {
  el.textContent = text;
  el.style.fontSize = `${size}px`;
  el.style.color = color;
  el.dataset.busy = '1';
}

function releaseKaomoji(el: HTMLElement) {
  el.dataset.busy = '0';
  el.style.opacity = '0';
}

const pickFrom = (pool: readonly string[]) => pool[Math.floor(Math.random() * pool.length)] as string;

const KAOMOJI_COLORS = ['var(--color-primary)', 'var(--color-primary)', 'var(--color-primary-light)', 'var(--color-secondary)'];

/** 回退期飘散：个数按"回退时长 ÷ 间隔 × 松手时进度"给，短按不冒。 */
function spawnChargeKaomoji(x: number, y: number, progress: number, fromEgg: boolean) {
  const count = resolveKaomojiCount(progress);
  for (let i = 0; i < count; i += 1) {
    const el = takeKaomojiEl();
    if (!el) return;
    const pool = fromEgg && Math.random() < 0.5 ? CURSOR_EGG_KAOMOJI_POOL : CURSOR_KAOMOJI_POOL;
    paintKaomoji(el, pickFrom(pool), 12 + Math.random() * 4, KAOMOJI_COLORS[i % KAOMOJI_COLORS.length] as string);
    const dx = (Math.random() - 0.5) * 46;
    const up = 46 + Math.random() * 34;
    const rot = (Math.random() - 0.5) * 18;
    el.animate(
      [
        { transform: `translate3d(${x}px, ${y}px, 0) scale(.5) rotate(0deg)`, opacity: 0 },
        { transform: `translate3d(${x + dx * 0.35}px, ${y - up * 0.42}px, 0) scale(1.08) rotate(${rot * 0.5}deg)`, opacity: 1, offset: 0.32 },
        { transform: `translate3d(${x + dx}px, ${y - up}px, 0) scale(.94) rotate(${rot}deg)`, opacity: 0 },
      ],
      { duration: CURSOR_KAOMOJI_LIFE_MS, delay: i * CURSOR_KAOMOJI_GAP_MS * 0.9, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
    ).finished.then(() => releaseKaomoji(el), () => releaseKaomoji(el));
  }
}

/** 扩散环：与点击涟漪同款视觉，彩蛋用它做爆点。 */
function spawnEggRipple(x: number, y: number, duration: number, delay: number, toScale: number) {
  const host = rippleHost.value;
  if (!host) return;
  const el = document.createElement('span');
  el.className = 'cursor-egg-ripple';
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  host.appendChild(el);
  el.animate(
    [
      { transform: 'translate(-50%, -50%) scale(.35) rotate(0deg)', opacity: 0.55 },
      { transform: `translate(-50%, -50%) scale(${toScale}) rotate(60deg)`, opacity: 0 },
    ],
    { duration, delay, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
  ).finished.then(() => el.remove(), () => el.remove());
}

/** 彩蛋总入口：三种形态随机出，形态由调用方选好传进来。 */
function fireEgg(kind: CursorEggKind, x: number, y: number) {
  if (reducedMotion) return;

  if (kind === 'fountain') {
    for (let i = 0; i < 14; i += 1) {
      const el = takeKaomojiEl();
      if (!el) return;
      paintKaomoji(el, pickFrom(CURSOR_EGG_KAOMOJI_POOL), 12 + Math.random() * 4, KAOMOJI_COLORS[i % KAOMOJI_COLORS.length] as string);
      const vx = (Math.random() - 0.5) * 120;
      const vy = -(150 + Math.random() * 130);
      const rot = (Math.random() - 0.5) * 50;
      el.animate(
        [
          { transform: `translate3d(${x}px, ${y}px, 0) scale(.4) rotate(0deg)`, opacity: 0 },
          { transform: `translate3d(${x + vx * 0.55}px, ${y + vy * 0.62}px, 0) scale(1.1) rotate(${rot * 0.5}deg)`, opacity: 1, offset: 0.42 },
          { transform: `translate3d(${x + vx}px, ${y + vy * 0.3}px, 0) scale(.85) rotate(${rot}deg)`, opacity: 0 },
        ],
        { duration: CURSOR_KAOMOJI_LIFE_MS * 1.6, delay: i * 38, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
      ).finished.then(() => releaseKaomoji(el), () => releaseKaomoji(el));
    }
    spawnEggRipple(x, y, 620, 0, 2);
    return;
  }

  if (kind === 'ripple') {
    for (let i = 0; i < 3; i += 1) spawnEggRipple(x, y, 760 + i * 120, i * 150, 2.6 + i * 0.9);
    for (let i = 0; i < 10; i += 1) {
      const el = takeKaomojiEl();
      if (!el) return;
      paintKaomoji(el, pickFrom(CURSOR_EGG_KAOMOJI_POOL), 11.5 + Math.random() * 2.5, i % 2 ? 'var(--color-accent)' : 'var(--color-primary)');
      const from = (i / 10) * Math.PI * 2;
      const radius = 96;
      el.animate(
        [
          { transform: `translate3d(${x + Math.cos(from) * 18}px, ${y + Math.sin(from) * 18}px, 0) scale(.4)`, opacity: 0 },
          { transform: `translate3d(${x + Math.cos(from + 0.5) * radius}px, ${y + Math.sin(from + 0.5) * radius}px, 0) scale(1.12)`, opacity: 1, offset: 0.5 },
          { transform: `translate3d(${x + Math.cos(from + 1.1) * radius}px, ${y + Math.sin(from + 1.1) * radius}px, 0) scale(.92)`, opacity: 0 },
        ],
        { duration: CURSOR_KAOMOJI_LIFE_MS * 1.74, delay: i * 30, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
      ).finished.then(() => releaseKaomoji(el), () => releaseKaomoji(el));
    }
    return;
  }

  // ring：环炸开成一圈颜文字向外飞散，中心留一个"大奖"
  spawnEggRipple(x, y, 560, 0, 2.4);
  spawnEggRipple(x, y, 700, 70, 3.4);
  for (let i = 0; i < 12; i += 1) {
    const el = takeKaomojiEl();
    if (!el) return;
    paintKaomoji(el, pickFrom(CURSOR_EGG_KAOMOJI_POOL), 11 + Math.random() * 3, i % 3 === 0 ? 'var(--color-secondary)' : (i % 3 === 1 ? 'var(--color-accent)' : 'var(--color-primary)'));
    const angle = (i / 12) * Math.PI * 2;
    const radius = 78 + Math.random() * 26;
    el.animate(
      [
        { transform: `translate3d(${x}px, ${y}px, 0) scale(.3)`, opacity: 0 },
        { transform: `translate3d(${x + Math.cos(angle) * radius}px, ${y + Math.sin(angle) * radius}px, 0) scale(1.15)`, opacity: 1, offset: 0.55 },
        { transform: `translate3d(${x + Math.cos(angle) * radius * 1.22}px, ${y + Math.sin(angle) * radius * 1.22}px, 0) scale(.9)`, opacity: 0 },
      ],
      { duration: CURSOR_KAOMOJI_LIFE_MS * 1.25, delay: i * 22, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
    ).finished.then(() => releaseKaomoji(el), () => releaseKaomoji(el));
  }
  const big = takeKaomojiEl();
  if (big) {
    paintKaomoji(big, pickFrom(['( ✧Д✧ )', '★', '( ★ω★ )']), 30, 'var(--color-primary)');
    big.animate(
      [
        { transform: `translate3d(${x}px, ${y}px, 0) scale(.2)`, opacity: 0 },
        { transform: `translate3d(${x}px, ${y - 58}px, 0) scale(1.25)`, opacity: 1, offset: 0.45 },
        { transform: `translate3d(${x}px, ${y - 92}px, 0) scale(1.5)`, opacity: 0 },
      ],
      { duration: CURSOR_KAOMOJI_LIFE_MS * 1.6, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)', fill: 'forwards' },
    ).finished.then(() => releaseKaomoji(big), () => releaseKaomoji(big));
  }
}

/** 清掉所有在飞的颜文字（指针离开窗口/降级时调用）。 */
function clearKaomoji() {
  kaomojiEls.forEach(el => {
    if (!el) return;
    el.getAnimations().forEach(anim => anim.cancel());
    el.dataset.busy = '0';
    el.style.opacity = '0';
  });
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
  eggFired = false;
  if (rollbackRaf !== null) {
    cancelAnimationFrame(rollbackRaf);
    rollbackRaf = null;
  }
  clearKaomoji();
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
/* 光标的动态子节点（颜文字 / 彩蛋爆点）必须放在**非 scoped** 样式块里：
   它们是运行时 createElement 出来的，拿不到 Vue 的作用域属性（data-v-xxx），
   scoped 规则里的 .cursor-kaomoji 根本匹配不上——实测 position 会退回 static，
   颜文字全被排进正常流、堆在视口左上角。 */
.cursor-kaomoji {
  position: absolute;
  left: 0;
  top: 0;
  opacity: 0;
  pointer-events: none;
  white-space: nowrap;
  font-weight: 600;
  line-height: 1;
  text-shadow: 0 1px 2px rgba(255, 255, 255, 0.85);
  will-change: transform, opacity;
}

.cursor-egg-ripple {
  position: absolute;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  border: 1.5px solid color-mix(in srgb, var(--color-primary) 55%, transparent);
  opacity: 0;
  pointer-events: none;
  transform: translate(-50%, -50%);
}

</style>
