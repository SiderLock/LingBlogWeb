<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useMotionLifecycle } from '@/composables/useMotionLifecycle';
import {
  resolveLetterRadius,
  resolveLetterTargets,
  resolveWaveDelayMs,
  resolveWatermarkTilt,
  WM_MAX_LIFT_Y,
  WM_MAX_LIFT_Z,
  WM_WAVE_PULSE_MS,
} from '@/utils/watermarkProximity';

const props = withDefaults(defineProps<{
  /** 巨型字面，如 WELCOME / CHRONICLE */
  text: string;
  /** 底部 TRACK 题注 */
  caption: string;
  placement?: 'high' | 'low' | 'center';
  /** 目标轨到达时为 true：触发厚度「落版」（动效 B） */
  active?: boolean;
}>(), {
  placement: 'center',
  active: false,
});

const rootEl = ref<HTMLElement | null>(null);
const letterEls: (HTMLElement | null)[] = [];
const engaged = ref(false);

const letters = computed(() => [...props.text]);

function setLetterEl(el: unknown, index: number) {
  letterEls[index] = el instanceof HTMLElement ? el : null;
}

const lifecycle = useMotionLifecycle();
lifecycle.start();

// === 指针状态（纯变量，不进响应式） ===
let pointerClientX = 0;
let pointerClientY = 0;
let rafId: number | null = null;
let pointerDirty = false;
let interactive = false;
let weights: number[] = [];
let targets: number[] = [];
let letterRects: (DOMRect | null)[] = [];
let rootRect: DOMRect | null = null;
let pulseTimers: number[] = [];

// 矩形缓存失效：scroll/resize 后置空，下一帧再 getBoundingClientRect
function invalidateLayout() {
  rootRect = null;
  letterRects = [];
}

function ensureLayout() {
  if (rootRect !== null && letterRects.length === letterEls.length) return;
  const root = rootEl.value;
  if (!root) return;
  rootRect = root.getBoundingClientRect();
  letterRects = letterEls.map((el) => el?.getBoundingClientRect() ?? null);
}

function rebuildTargets() {
  const count = letterEls.length;
  if (weights.length !== count) {
    weights = new Array(count).fill(0);
    targets = new Array(count).fill(0);
  }
  if (!engaged.value || !rootRect) {
    targets = weights.map(() => 0);
    return;
  }
  const distances = letterRects.map((rect) => {
    if (!rect || rect.width <= 0) return Number.POSITIVE_INFINITY;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.hypot(pointerClientX - cx, pointerClientY - cy);
  });
  const sample = letterRects.find(rect => rect !== null && rect.height > 0);
  const radius = resolveLetterRadius(sample?.height ?? 0);
  targets = resolveLetterTargets(distances, radius, true);
}

function writeFrame() {
  rafId = null;
  const root = rootEl.value;
  if (!root) return;

  // 读：几何失效后本帧刷新一次矩形
  ensureLayout();

  if (engaged.value && rootRect && rootRect.width > 0 && rootRect.height > 0) {
    const nx = (pointerClientX - rootRect.left) / rootRect.width;
    const ny = (pointerClientY - rootRect.top) / rootRect.height;
    const tilt = resolveWatermarkTilt(nx, ny);
    root.style.setProperty('--wm-rx', `${tilt.rotateX.toFixed(3)}deg`);
    root.style.setProperty('--wm-ry', `${tilt.rotateY.toFixed(3)}deg`);
    root.style.setProperty('--wm-mx', `${(clamp01(nx) * 100).toFixed(2)}%`);
    root.style.setProperty('--wm-my', `${(clamp01(ny) * 100).toFixed(2)}%`);
  } else {
    root.style.setProperty('--wm-rx', '0deg');
    root.style.setProperty('--wm-ry', '0deg');
  }

  rebuildTargets();

  // lerp：接近手感同光标环拖尾；离开时自然收回 0
  const k = lifecycle.reducedMotion.value ? 1 : 0.18;
  let moving = pointerDirty;
  for (let i = 0; i < weights.length; i += 1) {
    const target = targets[i] ?? 0;
    const current = weights[i] ?? 0;
    const next = current + (target - current) * k;
    if (Math.abs(next - target) > 0.002) moving = true;
    weights[i] = next < 0.002 ? 0 : next;
    const el = letterEls[i];
    if (el) el.style.setProperty('--wm-w', weights[i]!.toFixed(4));
  }

  pointerDirty = false;
  if (moving || engaged.value) {
    rafId = requestAnimationFrame(writeFrame);
  } else {
    // 收敛且已离开：清一次倾斜与权重，循环自停
    for (let i = 0; i < weights.length; i += 1) {
      weights[i] = 0;
      letterEls[i]?.style.setProperty('--wm-w', '0');
    }
  }
}

function ensureLoop() {
  if (rafId === null) rafId = requestAnimationFrame(writeFrame);
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function canInteract(): boolean {
  return interactive
    && !lifecycle.reducedMotion.value
    && lifecycle.documentVisible.value;
}

function onPointerEnter(event: PointerEvent) {
  if (!canInteract()) return;
  if (event.pointerType && event.pointerType !== 'mouse') return;
  engaged.value = true;
  rootEl.value?.classList.add('is-engaged');
  pointerClientX = event.clientX;
  pointerClientY = event.clientY;
  pointerDirty = true;
  invalidateLayout();
  ensureLoop();
}

function onPointerMove(event: PointerEvent) {
  if (!canInteract()) return;
  if (event.pointerType && event.pointerType !== 'mouse') return;
  if (!engaged.value) {
    engaged.value = true;
    rootEl.value?.classList.add('is-engaged');
  }
  pointerClientX = event.clientX;
  pointerClientY = event.clientY;
  pointerDirty = true;
  ensureLoop();
}

function onPointerLeave() {
  engaged.value = false;
  rootEl.value?.classList.remove('is-engaged');
  pointerDirty = true;
  ensureLoop();
}

/** 动效 C：沿字面从落点向两侧扩波（WAAPI 脉冲，不改写 --wm-w）。 */
function onClick(event: MouseEvent) {
  if (!canInteract()) return;
  clearPulses();
  const root = rootEl.value;
  if (!root) return;
  ensureLayout();

  for (let i = 0; i < letterEls.length; i += 1) {
    const el = letterEls[i];
    const rect = letterRects[i];
    if (!el || !rect || rect.width <= 0) continue;
    const cx = rect.left + rect.width / 2;
    const delay = resolveWaveDelayMs(cx, event.clientX);
    const timer = window.setTimeout(() => {
      el.animate(
        [
          { transform: 'translate3d(0, 0, 0)', opacity: 1 },
          {
            transform: `translate3d(0, ${(-WM_MAX_LIFT_Y * 1.2).toFixed(2)}px, ${WM_MAX_LIFT_Z}px)`,
            opacity: 1,
            offset: 0.4,
          },
          { transform: 'translate3d(0, 0, 0)', opacity: 1 },
        ],
        {
          duration: WM_WAVE_PULSE_MS,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        },
      ).finished.catch(() => undefined);
    }, delay);
    pulseTimers.push(timer);
  }
}

function clearPulses() {
  for (const timer of pulseTimers) window.clearTimeout(timer);
  pulseTimers = [];
}

function bindInteractive() {
  interactive = true;
}

function unbindInteractive() {
  interactive = false;
  engaged.value = false;
  rootEl.value?.classList.remove('is-engaged');
  clearPulses();
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  for (let i = 0; i < letterEls.length; i += 1) {
    weights[i] = 0;
    letterEls[i]?.style.setProperty('--wm-w', '0');
  }
  const root = rootEl.value;
  if (root) {
    root.style.setProperty('--wm-rx', '0deg');
    root.style.setProperty('--wm-ry', '0deg');
  }
}

let hoverMq: MediaQueryList | undefined;

function handleHoverChange(event: MediaQueryListEvent | MediaQueryList) {
  if (event.matches) bindInteractive();
  else unbindInteractive();
}

watch(() => lifecycle.reducedMotion.value, (reduced) => {
  if (reduced) unbindInteractive();
  else if (hoverMq?.matches) bindInteractive();
});

watch(() => props.active, () => {
  invalidateLayout();
});

onMounted(() => {
  window.addEventListener('scroll', invalidateLayout, { passive: true, capture: true });
  window.addEventListener('resize', invalidateLayout);
  hoverMq = window.matchMedia('(hover: hover) and (pointer: fine)');
  handleHoverChange(hoverMq);
  hoverMq.addEventListener('change', handleHoverChange);
});

onUnmounted(() => {
  window.removeEventListener('scroll', invalidateLayout, true);
  window.removeEventListener('resize', invalidateLayout);
  hoverMq?.removeEventListener('change', handleHoverChange);
  unbindInteractive();
  lifecycle.stop();
});
</script>

<template>
  <div
    ref="rootEl"
    class="track-watermark"
    :class="[
      `track-watermark--${placement}`,
      {
        'is-landed': active,
        'is-engaged': engaged,
      },
    ]"
    :data-caption="caption"
    data-cursor-label="活字"
    aria-hidden="true"
    @pointerenter="onPointerEnter"
    @pointermove="onPointerMove"
    @pointerleave="onPointerLeave"
    @click="onClick"
  >
    <div class="track-watermark__gloss" aria-hidden="true"></div>
    <div class="track-watermark__body">
      <div class="track-watermark__type">
        <span
          v-for="(ch, index) in letters"
          :key="`${ch}-${index}`"
          :ref="(el) => setLetterEl(el, index)"
          class="track-watermark__letter"
        >
          <span class="track-watermark__pulse">
            <span class="track-watermark__depth" aria-hidden="true">{{ ch }}</span>
            <span class="track-watermark__face">{{ ch }}</span>
          </span>
        </span>
      </div>
      <div class="track-watermark__caption">{{ caption }}</div>
    </div>
  </div>
</template>

<style scoped>
/* 巨型轨道水印 · 活字：
   静止 = 描边字 + 可生长厚度；指针接近 = 局部抬升、高光跟手、整词微倾。
   动效 A 字重压痕 / B 落版厚度 / C 点击落波，见下。 */

.track-watermark {
  --wm-rx: 0deg;
  --wm-ry: 0deg;
  --wm-mx: 50%;
  --wm-my: 50%;
  position: absolute;
  top: 50%;
  left: 50%;
  transform:
    translate(-50%, -50%)
    perspective(1400px)
    rotateX(var(--wm-rx))
    rotateY(var(--wm-ry));
  transform-style: preserve-3d;
  font-size: 13vw;
  font-family: 'JetBrains Mono', monospace;
  font-weight: 900;
  letter-spacing: 0.08em;
  white-space: nowrap;
  user-select: none;
  pointer-events: none;
  z-index: 0;
  -webkit-tap-highlight-color: transparent;
}

/* 桌面精确指针才接管命中：触屏保持 none，避免误触与手势打架 */
@media (hover: hover) and (pointer: fine) {
  .track-watermark {
    pointer-events: auto;
    cursor: none;
  }
}

.track-watermark.is-engaged {
  will-change: transform;
}

.track-watermark--high { top: 40%; }
.track-watermark--low { top: 63%; }

/* 高光：只在 engaged 时显形，中心跟 --wm-mx/--wm-my */
.track-watermark__gloss {
  position: absolute;
  inset: -12% -8%;
  background: radial-gradient(
    ellipse 42% 55% at var(--wm-mx) var(--wm-my),
    color-mix(in srgb, var(--color-primary) 42%, transparent) 0%,
    color-mix(in srgb, var(--color-primary) 14%, transparent) 38%,
    transparent 72%
  );
  opacity: 0;
  transition: opacity 0.32s var(--ease-standard);
  pointer-events: none;
  z-index: 2;
  transform: translateZ(28px);
}

.track-watermark.is-engaged .track-watermark__gloss {
  opacity: 0.32;
}

.track-watermark__body {
  position: relative;
  /* 与旧版整词 opacity 0.12 对齐；engaged 只微提，避免整词发灰 */
  opacity: 0.12;
  transition: opacity 0.32s var(--ease-standard);
}

.track-watermark.is-engaged .track-watermark__body {
  opacity: 0.16;
}

.track-watermark__type {
  display: block;
  /* 抵消末字符字距造成的视觉偏移（与旧版一致） */
  margin-right: -0.08em;
}

.track-watermark__letter {
  display: inline-block;
  transform-style: preserve-3d;
  /* 逐字抬升由 --wm-w 驱动（rAF 写入）。
     10px / 3px 与 watermarkProximity 的 WM_MAX_LIFT_* 保持同值。 */
  transform: translate3d(
    0,
    calc(var(--wm-w, 0) * -3px),
    calc(var(--wm-w, 0) * 10px)
  );
}

.track-watermark__pulse {
  display: inline-block;
  transform-style: preserve-3d;
}

.track-watermark__depth,
.track-watermark__face {
  display: block;
}

/* 厚度层：细侧壁浮雕，不是整字实心块。
   此前用 0.02→0.14em 的 text-shadow——13vw 下 0.14em ≈ 35px，
   叠出一大团灰泥，把描边印刷感糊掉。改用固定 px 短阶，最多约 6px。 */
.track-watermark__depth {
  position: absolute;
  left: 0;
  top: 0;
  color: color-mix(in srgb, var(--text-main) 22%, transparent);
  -webkit-text-stroke: 0;
  text-shadow:
    1px 1px 0 color-mix(in srgb, var(--text-main) 16%, transparent),
    2px 2px 0 color-mix(in srgb, var(--text-main) 12%, transparent),
    3px 3px 0 color-mix(in srgb, var(--text-main) 9%, transparent),
    4px 4px 0 color-mix(in srgb, var(--text-main) 7%, transparent),
    5px 5px 0 color-mix(in srgb, var(--text-main) 5%, transparent),
    6px 6px 0 color-mix(in srgb, var(--text-main) 4%, transparent);
  opacity: 0;
  transform: translate3d(3px, 3px, -1px);
  transition:
    opacity 0.48s var(--ease-out-expo),
    transform 0.48s var(--ease-out-expo);
  pointer-events: none;
}

/* 落版后静止只留很淡的侧影；指针压近的字才把厚度提起来（动效 B 仍保留） */
.track-watermark.is-landed .track-watermark__depth {
  opacity: calc(0.35 + var(--wm-w, 0) * 0.55);
  transform: translate3d(1px, 1px, -1px) scale(calc(1 + var(--wm-w, 0) * 0.015));
}

/* 字面：描边仍是主角；动效 A = 近处略加粗 */
.track-watermark__face {
  position: relative;
  color: transparent;
  -webkit-text-stroke:
    calc(1.5px + var(--wm-w, 0) * 0.55px)
    color-mix(in srgb, var(--text-main) 38%, transparent);
}

/* 题注：视觉权重对齐旧版（父 0.12 × 自 0.32 ≈ 0.04） */
.track-watermark__caption {
  position: absolute;
  left: 50%;
  bottom: -0.06em;
  transform: translateX(-50%);
  font-size: clamp(0.58rem, 0.7vw, 0.78rem);
  font-weight: 600;
  letter-spacing: 0.42em;
  color: var(--text-main);
  -webkit-text-stroke: 0;
  opacity: 0.32;
  white-space: nowrap;
  pointer-events: none;
}

@media (max-width: 768px) {
  .track-watermark {
    font-size: 16vw;
  }

  .track-watermark__face {
    -webkit-text-stroke-width: calc(1px + var(--wm-w, 0) * 0.4px);
  }

  .track-watermark__caption {
    letter-spacing: 0.3em;
  }

  /* 触屏无指针：厚度仍可落版，但不挂 engaged 高光层的 will-change */
  .track-watermark.is-engaged {
    will-change: auto;
  }
}

@media (prefers-reduced-motion: reduce) {
  .track-watermark {
    transform: translate(-50%, -50%);
  }

  .track-watermark__letter {
    transform: none;
  }

  .track-watermark__depth,
  .track-watermark__body,
  .track-watermark__gloss {
    transition-duration: 0.01ms;
  }

  .track-watermark__gloss {
    display: none;
  }
}
</style>
