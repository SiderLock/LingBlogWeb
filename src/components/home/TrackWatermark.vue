<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { resolveTrackConfig, type WatermarkPlacement } from '@/data/tracks';
import { useMotionLifecycle } from '@/composables/useMotionLifecycle';
import {
  resolveLetterExitY,
  resolveLetterMorphStagger,
  resolvePlacementShiftY,
  WM_LETTER_EXIT_Y,
  WM_MAX_LIFT_Z,
  WM_MORPH_ENTER_MS,
  WM_MORPH_EXIT_MS,
} from '@/utils/watermarkProximity';

const props = withDefaults(defineProps<{
  /** 目标轨道序号；变化时触发 FLIP 位移 + 字面重排 */
  trackIndex: number;
  /** 落版厚度（目标轨到位） */
  active?: boolean;
  /** 切轨飞行中 */
  transitioning?: boolean;
}>(), {
  active: false,
  transitioning: false,
});

const rootEl = ref<HTMLElement | null>(null);
const flipEl = ref<HTMLElement | null>(null);
const letterEls: (HTMLElement | null)[] = [];
const isMorphing = ref(false);

const displayTrack = ref(resolveTrackConfig(0));
const trackConfig = computed(() => resolveTrackConfig(props.trackIndex));
const letters = computed(() => [...displayTrack.value.watermark]);
const caption = computed(() => trackConfig.value.caption);
const placement = computed(() => trackConfig.value.placement);

function setLetterEl(el: unknown, index: number) {
  letterEls[index] = el instanceof HTMLElement ? el : null;
}

function resetLetterEls() {
  letterEls.length = 0;
}

const lifecycle = useMotionLifecycle();
lifecycle.start();

let morphTimers: number[] = [];
let morphAnimations: Animation[] = [];
let flipAnimation: Animation | null = null;
let morphGeneration = 0;
let lastPlacement: WatermarkPlacement = placement.value;

function clearMorphRuntime() {
  for (const timer of morphTimers) window.clearTimeout(timer);
  morphTimers = [];
  for (const anim of morphAnimations) {
    try { anim.cancel(); } catch { /* already finished */ }
  }
  morphAnimations = [];
  if (flipAnimation) {
    try { flipAnimation.cancel(); } catch { /* noop */ }
    flipAnimation = null;
  }
}

function writePlacementShift(target: WatermarkPlacement) {
  const flip = flipEl.value;
  if (!flip) return;
  const y = resolvePlacementShiftY(target, window.innerHeight);
  flip.style.setProperty('--wm-shift-y', `${y.toFixed(1)}px`);
}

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
      writePlacementShift(to);
      try { flipAnimation?.cancel(); } catch { /* noop */ }
      flipAnimation = null;
    })
    .catch(() => undefined);
}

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
      const anim = el.animate(
        [
          { transform: `translate3d(0, ${(-exitY * 0.85).toFixed(1)}px, 8px)`, opacity: 0 },
          { transform: 'translate3d(0, 0, 0)', opacity: 1 },
        ],
        {
          duration: WM_MORPH_ENTER_MS,
          delay: resolveLetterMorphStagger(i),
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
    morphTimers.push(window.setTimeout(() => {
      if (generation !== morphGeneration) return;
      isMorphing.value = false;
    }, total + 20));
  };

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
    morphAnimations.push(el.animate(
      [
        { transform: 'translate3d(0, 0, 0)', opacity: 1 },
        { transform: `translate3d(0, ${exitY.toFixed(1)}px, ${WM_MAX_LIFT_Z}px)`, opacity: 0 },
      ],
      {
        duration: WM_MORPH_EXIT_MS,
        delay: resolveLetterMorphStagger(i),
        easing: 'cubic-bezier(0.4, 0, 1, 1)',
        fill: 'both',
      },
    ));
  });

  const exitTotal = WM_MORPH_EXIT_MS + resolveLetterMorphStagger(Math.max(0, current.length - 1));
  morphTimers.push(window.setTimeout(() => {
    if (generation !== morphGeneration) return;
    swapDisplay();
    void nextTick().then(runEnter);
  }, exitTotal));
}

watch(() => props.trackIndex, (next) => {
  const generation = ++morphGeneration;
  clearMorphRuntime();
  const nextConfig = resolveTrackConfig(next);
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

watch([lifecycle.documentVisible, lifecycle.reducedMotion], ([visible, reduced]) => {
  if (!visible || reduced) {
    morphGeneration += 1;
    clearMorphRuntime();
    isMorphing.value = false;
    resetLetterEls();
    displayTrack.value = trackConfig.value;
    writePlacementShift(placement.value);
    lastPlacement = placement.value;
  }
});

onMounted(() => {
  displayTrack.value = trackConfig.value;
  writePlacementShift(placement.value);
  lastPlacement = placement.value;
});

onUnmounted(() => {
  morphGeneration += 1;
  clearMorphRuntime();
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
            'is-morphing': isMorphing,
            'is-transitioning': transitioning,
          },
        ]"
        :data-caption="caption"
      >
        <!-- 环境光泽：与 surface-sheen 同族的斜向光带，不依赖指针 -->
        <div class="track-watermark__sheen" aria-hidden="true"></div>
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
/* 巨型轨道水印（单实例固定层）
   切轨：FLIP 落点位移 + 字面重排。
   光泽：surface-sheen 同族环境光带（无活字指针交互）。
   覆盖衰减：不靠 SVG mask（会画出黑块），由卡片半透底 + 外圈晕影完成。 */

.track-watermark-layer {
  position: fixed;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  overflow: hidden;
  contain: layout style paint;
}

.track-watermark-flip {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%) translateY(var(--wm-shift-y, 0px));
  will-change: transform;
}

.track-watermark {
  position: relative;
  font-size: 13vw;
  font-family: 'JetBrains Mono', monospace;
  font-weight: 900;
  letter-spacing: 0.08em;
  white-space: nowrap;
  user-select: none;
  pointer-events: none;
}

.track-watermark.is-transitioning .track-watermark__body {
  opacity: 0.1;
}

/* 环境光泽带（对齐 blog surface-sheen 语言） */
.track-watermark__sheen {
  position: absolute;
  inset: -20% -30%;
  pointer-events: none;
  z-index: 0;
  background: linear-gradient(
    102deg,
    transparent 8%,
    color-mix(in srgb, var(--surface-sheen-warm, rgba(245, 158, 66, 0.09)) 100%, transparent) 36%,
    color-mix(in srgb, var(--surface-sheen-color, rgba(255, 255, 255, 0.24)) 100%, transparent) 51%,
    transparent 78%
  );
  mix-blend-mode: soft-light;
  opacity: 0;
  animation: wm-sheen-drift 18s var(--ease-standard) infinite;
}

.track-watermark.is-landed .track-watermark__sheen {
  opacity: var(--surface-sheen-opacity, 0.42);
}

@keyframes wm-sheen-drift {
  0% { transform: translate3d(-28%, 0, 0) rotate(7deg); opacity: 0; }
  12% { opacity: var(--surface-sheen-opacity, 0.42); }
  55% { opacity: var(--surface-sheen-opacity, 0.42); }
  100% { transform: translate3d(48%, 0, 0) rotate(7deg); opacity: 0; }
}

.track-watermark__body {
  position: relative;
  z-index: 1;
  opacity: 0.14;
  transition: opacity 0.32s var(--ease-standard);
}

.track-watermark__type {
  display: block;
  margin-right: -0.08em;
}

.track-watermark__letter {
  display: inline-block;
}

.track-watermark__pulse {
  display: inline-block;
}

.track-watermark__depth,
.track-watermark__face {
  display: block;
}

.track-watermark__depth {
  position: absolute;
  left: 0;
  top: 0;
  color: color-mix(in srgb, var(--text-main) 22%, transparent);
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
  opacity: 0.38;
  transform: translate3d(1px, 1px, -1px);
}

.track-watermark__face {
  position: relative;
  color: transparent;
  -webkit-text-stroke:
    1.5px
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
    -webkit-text-stroke-width: 1px;
  }

  .track-watermark__caption {
    letter-spacing: 0.3em;
  }

  .track-watermark__depth {
    text-shadow:
      1px 1px 0 color-mix(in srgb, var(--text-main) 14%, transparent),
      2px 2px 0 color-mix(in srgb, var(--text-main) 10%, transparent),
      3px 3px 0 color-mix(in srgb, var(--text-main) 7%, transparent);
  }

  .track-watermark__sheen {
    animation: none;
    opacity: 0.2;
  }
}

@media (prefers-reduced-motion: reduce) {
  .track-watermark-flip {
    transition: none;
  }

  .track-watermark__letter {
    transform: none;
  }

  .track-watermark__depth,
  .track-watermark__body {
    transition-duration: 0.01ms;
  }

  .track-watermark__sheen {
    display: none;
  }
}
</style>
