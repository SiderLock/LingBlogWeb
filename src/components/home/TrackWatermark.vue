<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { resolveTrackConfig, type WatermarkPlacement } from '@/data/tracks';
import { useMotionLifecycle } from '@/composables/useMotionLifecycle';
import {
  resolveLetterExitY,
  resolveLetterMorphStagger,
  resolveLetterRadius,
  resolveLetterTargets,
  resolvePlacementShiftY,
  resolveWaveDelayMs,
  resolveWatermarkTilt,
  WM_LETTER_EXIT_Y,
  WM_MAX_LIFT_Y,
  WM_MAX_LIFT_Z,
  WM_MORPH_ENTER_MS,
  WM_MORPH_EXIT_MS,
  WM_WAVE_PULSE_MS,
} from '@/utils/watermarkProximity';

const props = withDefaults(defineProps<{
  /** 目标轨道序号；变化时触发 FLIP 位移 + 字面重排 */
  trackIndex: number;
  /** 落版厚度（目标轨到位） */
  active?: boolean;
  /** 切轨飞行中：暂时压低指针交互 */
  transitioning?: boolean;
}>(), {
  active: false,
  transitioning: false,
});

const rootEl = ref<HTMLElement | null>(null);
const flipEl = ref<HTMLElement | null>(null);
const letterEls: (HTMLElement | null)[] = [];
const engaged = ref(false);
const isMorphing = ref(false);

/** 当前展示的轨（字面/题注滞后到蜕变完成才切换，placement 立即跟 FLIP） */
const displayTrack = ref(resolveTrackConfig(0));
const trackConfig = computed(() => resolveTrackConfig(props.trackIndex));
const letters = computed(() => [...displayTrack.value.watermark]);
const caption = computed(() => displayTrack.value.caption);
const placement = computed(() => trackConfig.value.placement);

function setLetterEl(el: unknown, index: number) {
  letterEls[index] = el instanceof HTMLElement ? el : null;
}

function resetLetterEls() {
  letterEls.length = 0;
  letterRects = [];
  rootRect = null;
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
let morphTimers: number[] = [];
let morphAnimations: Animation[] = [];
let flipAnimation: Animation | null = null;
let morphGeneration = 0;
let lastPlacement: WatermarkPlacement = placement.value;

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
    && !isMorphing.value
    && !props.transitioning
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

function clearMorphRuntime() {
  for (const timer of morphTimers) window.clearTimeout(timer);
  morphTimers = [];
  for (const anim of morphAnimations) {
    try { anim.cancel(); } catch { /* already finished */ }
  }
  morphAnimations = [];
  if (flipAnimation) {
    try { flipAnimation.cancel(); } catch { /* already finished */ }
    flipAnimation = null;
  }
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

/** placement 落点：写 --wm-shift-y（px，相对视口中心）。 */
function writePlacementShift(target: WatermarkPlacement) {
  const flip = flipEl.value;
  if (!flip) return;
  const y = resolvePlacementShiftY(target, window.innerHeight);
  flip.style.setProperty('--wm-shift-y', `${y.toFixed(1)}px`);
}

/** FLIP：从上一 placement 飞到新 placement（WAAPI，transform 合成器）。 */
function flipPlacement(from: WatermarkPlacement, to: WatermarkPlacement, generation: number) {
  const flip = flipEl.value;
  if (!flip) return;
  const vh = window.innerHeight;
  const fromY = resolvePlacementShiftY(from, vh);
  const toY = resolvePlacementShiftY(to, vh);
  writePlacementShift(to);

  if (lifecycle.reducedMotion.value || from === to) return;

  flipAnimation?.cancel();
  flipAnimation = flip.animate(
    [
      { transform: `translate(-50%, -50%) translateY(${fromY.toFixed(1)}px)` },
      { transform: `translate(-50%, -50%) translateY(${toY.toFixed(1)}px)` },
    ],
    {
      duration: 720,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    },
  );
  morphAnimations.push(flipAnimation);
  void flipAnimation.finished
    .then(() => {
      if (generation !== morphGeneration) return;
      // 取消 fill，交回 CSS 的 --wm-shift-y 定位
      writePlacementShift(to);
      try { flipAnimation?.cancel(); } catch { /* noop */ }
      flipAnimation = null;
    })
    .catch(() => undefined);
}

/**
 * 字面重排：旧字按方向抛离 → 换字面 → 新字自对侧落回。
 * 与 FLIP 位移同拍启动，形成「标签接力」。
 */
function morphLetters(nextConfig: ReturnType<typeof resolveTrackConfig>, direction: number, generation: number) {
  const root = rootEl.value;
  if (!root) return;

  const swapDisplay = () => {
    if (generation !== morphGeneration) return;
    resetLetterEls();
    displayTrack.value = nextConfig;
  };

  const runEnter = () => {
    if (generation !== morphGeneration) return;
    isMorphing.value = true;
    const exitY = resolveLetterExitY(direction, WM_LETTER_EXIT_Y);
    for (let i = 0; i < letterEls.length; i += 1) {
      const el = letterEls[i];
      if (!el) continue;
      const delay = resolveLetterMorphStagger(i);
      const anim = el.animate(
        [
          { transform: `translate3d(0, ${(-exitY * 0.85).toFixed(1)}px, 8px)`, opacity: 0 },
          { transform: 'translate3d(0, 0, 0)', opacity: 1 },
        ],
        {
          duration: WM_MORPH_ENTER_MS,
          delay,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'both',
        },
      );
      morphAnimations.push(anim);
      void anim.finished
        .then(() => {
          if (generation === morphGeneration) {
            try { anim.cancel(); } catch { /* noop */ }
          }
        })
        .catch(() => undefined);
    }
    const total = WM_MORPH_ENTER_MS + resolveLetterMorphStagger(Math.max(0, letterEls.length - 1));
    const timer = window.setTimeout(() => {
      if (generation !== morphGeneration) return;
      isMorphing.value = false;
      invalidateLayout();
    }, total + 20);
    morphTimers.push(timer);
  };

  // reduced-motion / 首帧：直接换字面
  if (lifecycle.reducedMotion.value) {
    swapDisplay();
    isMorphing.value = false;
    return;
  }

  isMorphing.value = true;
  const exitY = resolveLetterExitY(direction, WM_LETTER_EXIT_Y);
  const current = letterEls.filter((el): el is HTMLElement => el !== null);
  if (!current.length) {
    swapDisplay();
    void nextTick().then(runEnter);
    return;
  }

  current.forEach((el, i) => {
    const delay = resolveLetterMorphStagger(i);
    const anim = el.animate(
      [
        { transform: 'translate3d(0, 0, 0)', opacity: 1 },
        {
          transform: `translate3d(0, ${exitY.toFixed(1)}px, ${WM_MAX_LIFT_Z}px)`,
          opacity: 0,
        },
      ],
      {
        duration: WM_MORPH_EXIT_MS,
        delay,
        easing: 'cubic-bezier(0.4, 0, 1, 1)',
        fill: 'both',
      },
    );
    morphAnimations.push(anim);
  });

  const exitTotal = WM_MORPH_EXIT_MS + resolveLetterMorphStagger(Math.max(0, current.length - 1));
  const timer = window.setTimeout(() => {
    if (generation !== morphGeneration) return;
    swapDisplay();
    void nextTick().then(runEnter);
  }, exitTotal);
  morphTimers.push(timer);
}

watch(() => props.trackIndex, (next) => {
  const generation = ++morphGeneration;
  clearMorphRuntime();
  clearPulses();
  engaged.value = false;
  rootEl.value?.classList.remove('is-engaged');

  const nextConfig = resolveTrackConfig(next);
  // 跨多轨跳转按「新 − 旧展示轨」定抛离方向
  const fromIndex = displayTrack.value.id;
  const dir = next === fromIndex ? 1 : Math.sign(next - fromIndex) || 1;

  flipPlacement(lastPlacement, nextConfig.placement, generation);
  lastPlacement = nextConfig.placement;

  if (displayTrack.value.watermark === nextConfig.watermark
    && displayTrack.value.caption === nextConfig.caption) {
    resetLetterEls();
    displayTrack.value = nextConfig;
    isMorphing.value = false;
    return;
  }
  morphLetters(nextConfig, dir, generation);
});

// 切后台 / 减动效：立刻收束到目标轨静止态，不留下半截蜕变
watch([lifecycle.documentVisible, lifecycle.reducedMotion], ([visible, reduced]) => {
  if (!visible || reduced) {
    morphGeneration += 1;
    clearMorphRuntime();
    clearPulses();
    isMorphing.value = false;
    resetLetterEls();
    displayTrack.value = trackConfig.value;
    writePlacementShift(placement.value);
    lastPlacement = placement.value;
  }
});

let hoverMq: MediaQueryList | undefined;

function handleHoverChange(event: MediaQueryListEvent | MediaQueryList) {
  if (event.matches) bindInteractive();
  else unbindInteractive();
}

watch(() => lifecycle.reducedMotion.value, (reduced) => {
  if (reduced) unbindInteractive();
  else if (hoverMq?.matches) bindInteractive();
});

watch([() => props.active, () => props.transitioning], () => {
  invalidateLayout();
});

onMounted(() => {
  displayTrack.value = trackConfig.value;
  writePlacementShift(placement.value);
  lastPlacement = placement.value;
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
  morphGeneration += 1;
  clearMorphRuntime();
  unbindInteractive();
  lifecycle.stop();
});
</script>

<template>
  <div class="track-watermark-layer" aria-hidden="true">
    <div ref="flipEl" class="track-watermark-flip" :data-placement="placement">
      <div
        ref="rootEl"
        class="track-watermark"
        :class="[
          `track-watermark--${placement}`,
          {
            'is-landed': active,
            'is-engaged': engaged,
            'is-morphing': isMorphing,
            'is-transitioning': transitioning,
          },
        ]"
        :data-caption="caption"
        data-cursor-label="活字"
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
              :key="`${displayTrack.id}-${ch}-${index}`"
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
    </div>
  </div>
</template>

<style scoped>
/* 巨型轨道水印 · 活字（单实例固定层）
   切轨：FLIP 在 high/low/center 落点之间位移 + 字面重排。
   静止 = 描边字 + 可生长厚度；指针接近 = 局部抬升、高光跟手、整词微倾。 */

.track-watermark-layer {
  position: fixed;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  overflow: hidden;
  /* 内容列 z=10 压在活字上：卡片覆盖水印是刻意构图 */
  contain: layout style paint;
}

.track-watermark-flip {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%) translateY(var(--wm-shift-y, 0px));
  transform-style: preserve-3d;
  will-change: transform;
}

.track-watermark {
  --wm-rx: 0deg;
  --wm-ry: 0deg;
  --wm-mx: 50%;
  --wm-my: 50%;
  position: relative;
  transform:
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

.track-watermark.is-morphing,
.track-watermark.is-transitioning {
  pointer-events: none;
}

.track-watermark.is-transitioning .track-watermark__body {
  opacity: 0.1;
}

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
  opacity: 0.12;
  transition: opacity 0.32s var(--ease-standard);
}

.track-watermark.is-engaged .track-watermark__body {
  opacity: 0.16;
}

.track-watermark__type {
  display: block;
  margin-right: -0.08em;
}

.track-watermark__letter {
  display: inline-block;
  transform-style: preserve-3d;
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

/* 厚度层：细侧壁浮雕，固定 px 短阶 */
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

.track-watermark.is-landed .track-watermark__depth {
  opacity: calc(0.35 + var(--wm-w, 0) * 0.55);
  transform: translate3d(1px, 1px, -1px) scale(calc(1 + var(--wm-w, 0) * 0.015));
}

.track-watermark__face {
  position: relative;
  color: transparent;
  -webkit-text-stroke:
    calc(1.5px + var(--wm-w, 0) * 0.55px)
    color-mix(in srgb, var(--text-main) 38%, transparent);
}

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

  .track-watermark.is-engaged {
    will-change: auto;
  }

  /* 移动端 GPU 预算：侧壁压到 3 阶 */
  .track-watermark__depth {
    text-shadow:
      1px 1px 0 color-mix(in srgb, var(--text-main) 14%, transparent),
      2px 2px 0 color-mix(in srgb, var(--text-main) 10%, transparent),
      3px 3px 0 color-mix(in srgb, var(--text-main) 7%, transparent);
  }
}

@media (prefers-reduced-motion: reduce) {
  .track-watermark {
    transform: none;
  }

  .track-watermark-flip {
    transition: none;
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
