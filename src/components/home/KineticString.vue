<script setup lang="ts">
import { computed, onUnmounted, ref, watch, type Ref } from 'vue';
import { TRACKS } from '../../data/tracks';
import { useMotionLifecycle } from '../../composables/useMotionLifecycle';

interface Props {
  /** 滚动位置以 ref 直传（而非解包的 number）：避免 scrollTop 逐帧
   *  进入响应式渲染图，导致父组件与自身每帧 vdom diff。 */
  scrollTopRef: Ref<number>;
  scrollHeight: number;
  /** 判定轨：真正跨过分界的那一轨（中枢/hash 的兜底） */
  currentTrack: number;
  /** 意图轨：切轨起飞时的目标轨——字面/序号与巨字水印同拍启动 */
  targetTrack?: number;
  /** 切轨飞行中：点亮中枢，字号略弹，与内容转场同窗 */
  isTransitioning?: boolean;
  isBouncing?: boolean;
}
const props = withDefaults(defineProps<Props>(), {
  targetTrack: undefined,
  isTransitioning: false,
  isBouncing: false,
});
const motionLifecycle = useMotionLifecycle();
motionLifecycle.start();
const isMotionPaused = computed(() => !motionLifecycle.documentVisible.value || motionLifecycle.reducedMotion.value);

const rootEl = ref<HTMLElement | null>(null);

/** 展示轨：意图优先（与水印 FLIP 同拍），否则跟随判定轨 */
const displayTrack = computed(() => {
  const intent = props.targetTrack;
  if (typeof intent === 'number' && intent >= 0) return Math.min(Math.max(intent, 0), TRACKS.length - 1);
  return Math.min(Math.max(props.currentTrack, 0), TRACKS.length - 1);
});

const displayIndexLabel = computed(() => `${String(displayTrack.value + 1).padStart(2, '0')}/05`);
const displayKaomoji = computed(() => TRACKS[displayTrack.value]?.kaomoji ?? '');

// 滚动强度检测
const scrollIntensity = ref(0);
let lastScrollTop = 0;
let intensityTimer: number | undefined;

/**
 * 振动 + 中枢字面缩放：同一强度一次写完 CSS 变量，
 * 绕过 Vue 逐帧 vdom。静止时 --hub-scale 回到 1，不做常驻动画。
 */
function writeMotionVars(i: number) {
  const el = rootEl.value;
  if (!el) return;
  el.style.setProperty('--vibe-height', `${(60 + i * 35).toFixed(1)}%`);
  el.style.setProperty('--core-opacity', (0.6 + i * 0.4).toFixed(3));
  el.style.setProperty('--aura-opacity', (0.15 + i * 0.25).toFixed(3));
  el.style.setProperty('--aura-scale', (1 + i * 0.5).toFixed(3));
  el.style.setProperty('--vibe-amp', `${(0.5 + i * 3).toFixed(2)}px`);
  // 轨道文字：滚动越快字号越"顶"一点，字距略开——与琴弦振动同源
  el.style.setProperty('--hub-scale', (1 + i * 0.028).toFixed(4));
  el.style.setProperty('--hub-shift-y', `${(-i * 1.5).toFixed(2)}px`);
  el.style.setProperty('--hub-letter', `${(0.06 + i * 0.02).toFixed(4)}em`);
  el.style.setProperty('--hub-glow', (i * 0.55).toFixed(3));
}

function writeProgress(scrollY: number) {
  const el = rootEl.value;
  if (!el || props.scrollHeight <= 0) return;
  el.style.setProperty('--track-progress', String(Math.min(scrollY / props.scrollHeight, 1)));
}

function setIntensity(next: number, decayDelay?: number) {
  if (isMotionPaused.value) return;
  const clamped = Math.min(Math.max(next, 0), 1);
  if (clamped !== scrollIntensity.value) {
    scrollIntensity.value = clamped;
    writeMotionVars(clamped);
  }
  if (decayDelay !== undefined) decayIntensity(decayDelay);
}

function decayIntensity(delay: number) {
  if (intensityTimer !== undefined) clearTimeout(intensityTimer);
  intensityTimer = window.setTimeout(() => {
    if (scrollIntensity.value === 0) return;
    scrollIntensity.value = 0;
    writeMotionVars(0);
  }, delay);
}

// 果冻回弹：触发琴弦最大振动
watch(() => props.isBouncing, (bouncing) => {
  if (isMotionPaused.value) return;
  if (bouncing) setIntensity(1, 800);
});

watch(() => props.scrollTopRef.value, (val) => {
  writeProgress(val);
  if (isMotionPaused.value) return;
  const velocity = Math.abs(val - lastScrollTop);
  lastScrollTop = val;

  // 滚动越快，强度越高（最大 1.0）；仅在数值变化时触发响应式
  const raw = Math.min(velocity / 100, 1);
  setIntensity(Math.max(scrollIntensity.value, raw), 150);
});

// 字符蜕变状态
const displayText = ref(TRACKS[displayTrack.value]?.title ?? 'Hero');
const isGlitching = ref(false);
const isLit = ref(false);
const switchDirection = ref(1);

// 字符蜕变动画：左→右逐步定字（比整段乱码更像"落版"）
const glitchChars = '!@#$%^&*()_+-=[]{}|;:,.<>?/~`01';
let glitchTimer: number | null = null;
let pendingTitle = '';
let litTimer: number | undefined;
let switchAnimKey = 0;

function clearGlitchTimer() {
  if (glitchTimer !== null) {
    clearTimeout(glitchTimer);
    glitchTimer = null;
  }
}

function clearLitTimer() {
  if (litTimer !== undefined) {
    clearTimeout(litTimer);
    litTimer = undefined;
  }
}

/** 点亮中枢：与水印 FLIP 同窗（~720ms），到点自动熄灭 */
function pulseHubLit(durationMs = 720) {
  clearLitTimer();
  isLit.value = true;
  switchAnimKey += 1;
  litTimer = window.setTimeout(() => {
    isLit.value = false;
    litTimer = undefined;
  }, durationMs);
}

function scrambleTarget(targetText: string, settled: number): string {
  let out = '';
  for (let i = 0; i < targetText.length; i += 1) {
    out += i < settled
      ? targetText[i]!
      : glitchChars[Math.floor(Math.random() * glitchChars.length)]!;
  }
  return out;
}

function glitchMorph(targetText: string) {
  if (isMotionPaused.value) {
    displayText.value = targetText;
    isGlitching.value = false;
    return;
  }
  if (isGlitching.value) {
    pendingTitle = targetText;
    return;
  }
  if (targetText === displayText.value) return;

  isGlitching.value = true;
  pendingTitle = '';

  const duration = 380;
  const steps = 8;
  const stepDuration = duration / steps;
  let step = 0;

  function tick() {
    step += 1;
    if (step < steps) {
      const settled = Math.floor((step / steps) * targetText.length);
      displayText.value = scrambleTarget(targetText, settled);
      glitchTimer = window.setTimeout(tick, stepDuration);
    } else {
      displayText.value = targetText;
      isGlitching.value = false;
      glitchTimer = null;

      if (pendingTitle && pendingTitle !== targetText) {
        const next = pendingTitle;
        pendingTitle = '';
        glitchMorph(next);
      }
    }
  }

  tick();
}

// 意图轨变化：与巨字水印同拍点亮 + 蜕变；中强度拨一下琴弦
watch(displayTrack, (next, prev) => {
  const from = typeof prev === 'number' ? prev : next;
  switchDirection.value = next === from ? 1 : Math.sign(next - from) || 1;

  pulseHubLit();
  // 切轨拨弦：给一点可见振动，但不顶满滚轮强度
  if (!isMotionPaused.value) {
    setIntensity(Math.max(scrollIntensity.value, 0.45), 420);
  }

  const newTitle = TRACKS[next]?.title ?? '欢迎';
  glitchMorph(newTitle);
});

watch([motionLifecycle.documentVisible, motionLifecycle.reducedMotion], ([visible, reduced]) => {
  if (!visible || reduced) {
    clearGlitchTimer();
    clearLitTimer();
    if (intensityTimer !== undefined) {
      clearTimeout(intensityTimer);
      intensityTimer = undefined;
    }
    isGlitching.value = false;
    isLit.value = false;
    pendingTitle = '';
    scrollIntensity.value = 0;
    writeMotionVars(0);
    lastScrollTop = props.scrollTopRef.value;
    displayText.value = TRACKS[displayTrack.value]?.title ?? '欢迎';
    return;
  }
  glitchMorph(TRACKS[displayTrack.value]?.title ?? '欢迎');
});

// 初始化
displayText.value = TRACKS[displayTrack.value]?.title ?? '欢迎';

motionLifecycle.registerCleanup(() => {
  clearGlitchTimer();
  clearLitTimer();
  if (intensityTimer !== undefined) {
    clearTimeout(intensityTimer);
    intensityTimer = undefined;
  }
});

onUnmounted(() => {
  clearGlitchTimer();
  clearLitTimer();
  if (intensityTimer !== undefined) clearTimeout(intensityTimer);
});
</script>

<template>
  <div
    ref="rootEl"
    class="kinetic-string"
    :class="{ 'kinetic-string--shift-up': switchDirection < 0 }"
  >
    <!-- 基准线 -->
    <div class="kinetic-string__baseline"></div>

    <!-- 琴弦振动光效（滚动时增强并向两端扩散） -->
    <div
      class="kinetic-string__vibration"
      :class="{
        'kinetic-string__vibration--active': scrollIntensity > 0 && !isMotionPaused,
        'kinetic-string__vibration--paused': isMotionPaused,
      }"
    >
      <div class="kinetic-string__vibration-core"></div>
      <div class="kinetic-string__vibration-aura"></div>
    </div>

    <!-- 中枢磁吸锚点（固定在屏幕正中央） -->
    <div
      class="kinetic-string__hub"
      :class="{
        'kinetic-string__hub--lit': (isLit || isTransitioning) && !isMotionPaused,
        'kinetic-string__hub--glitch': isGlitching && !isMotionPaused,
      }"
    >
      <!-- 指示点 -->
      <div class="hub__dot"></div>

      <!-- 竖排字面：序号叠在轨名下，收窄横向占用，避免压进 14% 起的内容列 -->
      <div class="hub__copy">
        <!-- 蜕变文字：key 绑意图轨+换轨代次，蜕变中只改文本内容、不重建节点 -->
        <span
          class="hub__text"
          :key="`text-${displayTrack}-${switchAnimKey}`"
          :class="{ 'hub__text--glitch': isGlitching }"
        >
          {{ displayText }}
        </span>

        <!-- 轨道序号：换轨时自上/下滑入，与字面蜕变同窗 -->
        <span
          class="hub__index"
          :key="`idx-${displayIndexLabel}-${switchAnimKey}`"
          :data-dir="switchDirection > 0 ? 'down' : 'up'"
        >
          {{ displayIndexLabel }}
        </span>

        <!-- 本轨颜文字：与快捷舱同源，落定后短闪，不另造语气 -->
        <span
          v-if="isLit && !isMotionPaused"
          class="hub__kaomoji"
          aria-hidden="true"
        >
          {{ displayKaomoji }}
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.kinetic-string {
  position: fixed;
  top: 0;
  left: 8%;
  width: 1px;
  height: 100vh;
  z-index: 50;
  pointer-events: none;
  /* 中枢字面由滚动强度驱动缩放（写 motion vars） */
  --hub-scale: 1;
  --hub-shift-y: 0px;
  --hub-letter: 0.06em;
  --hub-glow: 0;
}

/* 基准线 */
.kinetic-string__baseline {
  position: absolute;
  inset: 0;
  width: 1px;
  background: var(--border-glass);
}

/* 琴弦振动光效（固定在中心，向两端递减） */
.kinetic-string__vibration {
  position: absolute;
  left: -24px;
  top: 0;
  width: 48px;
  height: 100%;
  pointer-events: none;
  overflow: hidden;
  contain: layout style paint;
}

.kinetic-string__vibration-core {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 2px;
  height: var(--vibe-height, 55%);
  background: linear-gradient(
    180deg,
    transparent 0%,
    rgba(255, 200, 80, 0.06) 20%,
    rgba(255, 255, 255, var(--core-opacity, 0.5)) 45%,
    rgba(255, 255, 255, calc(var(--core-opacity, 0.5) + 0.35)) 50%,
    rgba(255, 255, 255, var(--core-opacity, 0.5)) 55%,
    rgba(255, 200, 80, 0.06) 80%,
    transparent 100%
  );
  border-radius: 2px;
  animation: none;
}

.kinetic-string__vibration--active .kinetic-string__vibration-core {
  animation: string-vibrate 0.12s ease-in-out infinite alternate;
}

.kinetic-string__vibration--active .kinetic-string__vibration-aura {
  animation: string-vibrate-aura 0.18s ease-in-out infinite alternate;
}

/* animation-play-state 不会从父节点继承，必须命中实际动画节点；
   页面静止或离开时不保留常驻 CSS 动画线程。 */
.kinetic-string__vibration--paused .kinetic-string__vibration-core,
.kinetic-string__vibration--paused .kinetic-string__vibration-aura {
  animation-play-state: paused;
}

.kinetic-string__vibration-aura {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%) scale(var(--aura-scale, 1));
  width: 48px;
  height: var(--vibe-height, 60%);
  background: radial-gradient(
    ellipse 24px 50% at center,
    rgba(255, 180, 50, var(--aura-opacity, 0.12)) 0%,
    rgba(255, 180, 50, calc(var(--aura-opacity, 0.12) * 0.3)) 45%,
    transparent 70%
  );
  /* 去掉 filter: blur(10px)：径向渐变自带 70% 羽化，实时模糊是不必要的 GPU 开销 */
  transition: height 0.12s ease-out, opacity 0.12s ease-out;
  /* 空载时完全不跑动画，仅在滚动激活（--active）时振动 */
  animation: none;
}

@keyframes string-vibrate {
  0% { transform: translate(-50%, -50%) translateX(-0.3px); }
  100% { transform: translate(-50%, -50%) translateX(0.3px); }
}

@keyframes string-vibrate-aura {
  0% { transform: translate(-50%, -50%) translateX(-0.8px) scaleY(0.99); }
  100% { transform: translate(-50%, -50%) translateX(0.8px) scaleY(1.01); }
}

/* ===== 中枢磁吸锚点 =====
   内容列从 ~14% 起（scroll-container 86% + right:0），弦在 8%。
   可用横向余量约 6% 视口——字面必须收窄，否则必然压卡片。 */
.kinetic-string__hub {
  position: absolute;
  top: 50%;
  left: 8px;
  transform: translateY(-50%) translateY(var(--hub-shift-y)) scale(var(--hub-scale));
  transform-origin: left center;
  display: flex;
  align-items: center;
  gap: 7px;
  max-width: calc(14vw - 16px);
  /* 缩放由强度变量驱动，点亮/熄灭走状态过渡——拆开属性避免 transition all 吃掉 scale */
  transition:
    filter 0.35s var(--ease-jelly),
    color 0.3s ease;
  opacity: 1;
}

/* 竖排：轨名上、序号下，横向只取最长一行 */
.hub__copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0;
  min-width: 0;
  line-height: 1.15;
}

/* 切轨飞行/蜕变中：中枢点亮（金点 + 暖字 + 轻微光晕） */
.kinetic-string__hub--lit .hub__dot {
  background: color-mix(in srgb, var(--color-primary) 92%, white);
  box-shadow:
    0 0 12px color-mix(in srgb, var(--color-primary) 55%, transparent),
    0 0 28px color-mix(in srgb, var(--color-primary) 28%, transparent);
  transform: scale(1.35);
}

.kinetic-string__hub--lit .hub__text {
  color: color-mix(in srgb, var(--color-primary) 78%, var(--text-muted));
  text-shadow: 0 0 calc(12px * var(--hub-glow, 0.4)) color-mix(in srgb, var(--color-primary) 35%, transparent);
}

.kinetic-string__hub--lit .hub__index {
  color: color-mix(in srgb, var(--color-primary) 70%, var(--text-muted));
}

.hub__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--text-muted);
  transition: background 0.3s var(--ease-jelly), box-shadow 0.3s ease, transform 0.3s var(--ease-jelly);
  flex-shrink: 0;
}

/* 蜕变文字：与 Hero 主标题同用展示衬线。
   上限压在原 19px 以下——8% 弦与 14% 内容列之间只剩约 6% 余量。 */
.hub__text {
  font-family: var(--font-family-display-serif);
  font-size: clamp(13px, 0.32vw + 0.65rem, 17px);
  font-weight: 600;
  color: var(--text-muted);
  text-transform: none;
  letter-spacing: var(--hub-letter, 0.06em);
  white-space: nowrap;
  transition: color 0.3s ease, text-shadow 0.3s ease, letter-spacing 0.2s ease;
}

.hub__text--glitch {
  color: color-mix(in srgb, var(--color-primary) 82%, var(--text-muted));
  animation: hub-text-pulse 0.38s var(--ease-out-expo);
}

@keyframes hub-text-pulse {
  0% { opacity: 0.55; transform: translateX(calc(var(--hub-shift-y) * 0.3)) scale(0.97); }
  55% { opacity: 1; transform: translateX(0) scale(1.03); }
  100% { opacity: 1; transform: translateX(0) scale(1); }
}

/* 轨道序号：随视口缩放；换轨按方向滑入 */
.hub__index {
  font-family: 'SF Mono', 'JetBrains Mono', monospace;
  font-size: clamp(9px, 0.22vw + 0.4rem, 12px);
  font-weight: 500;
  /* 原为 --text-dim：浅色主页底色 #d5dae0 上只有 2.0:1，且中枢会压到内容面板左缘，
     数字基本看不清。提到次级色，与标签同色、靠字号维持层级。 */
  color: var(--text-muted);
  white-space: nowrap;
  letter-spacing: 0.04em;
  font-variant-numeric: tabular-nums;
  opacity: 0.78;
}

.hub__kaomoji {
  display: block;
  margin-top: 2px;
  font: 500 0.62rem/1.2 var(--font-family-mono);
  letter-spacing: 0.04em;
  color: var(--color-primary);
  opacity: 0.85;
  animation: hub-kaomoji-in 0.32s var(--ease-out-expo) both;
  white-space: nowrap;
}

@keyframes hub-kaomoji-in {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 0.85; transform: none; }
}

@media (prefers-reduced-motion: reduce) {
  .hub__kaomoji { animation: none; }
}

.hub__index[data-dir='down'] {
  animation: hub-index-in-down 0.42s var(--ease-out-expo);
}

.hub__index[data-dir='up'] {
  animation: hub-index-in-up 0.42s var(--ease-out-expo);
}

@keyframes hub-index-in-down {
  0% { opacity: 0; transform: translateY(-0.65em); }
  60% { opacity: 1; transform: translateY(0.08em); }
  100% { opacity: 1; transform: translateY(0); }
}

@keyframes hub-index-in-up {
  0% { opacity: 0; transform: translateY(0.65em); }
  60% { opacity: 1; transform: translateY(-0.08em); }
  100% { opacity: 1; transform: translateY(0); }
}

/* 宽屏只略松间距，不再抬大字号（避免再压卡片） */
@media (min-width: 1440px) {
  .kinetic-string__hub {
    left: 10px;
    gap: 8px;
  }

  .hub__text {
    font-size: clamp(14px, 0.35vw + 0.7rem, 18px);
  }
}

/* 移动端：转为顶部水平进度条 */
@media (max-width: 768px) {
  .kinetic-string {
    top: 0;
    left: 0;
    width: 100%;
    height: 2px;
    z-index: 100;
  }

  .kinetic-string__baseline,
  .kinetic-string__vibration,
  .kinetic-string__hub {
    display: none;
  }

  /* 显示水平进度条 */
  .kinetic-string::after {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    height: 100%;
    background: linear-gradient(90deg, color-mix(in srgb, var(--color-primary) 80%, transparent), color-mix(in srgb, var(--color-secondary) 60%, transparent));
    transition: width 0.3s ease;
    width: calc(var(--track-progress, 0) * 100%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .kinetic-string__hub {
    transform: translateY(-50%);
  }

  .hub__text--glitch,
  .hub__index[data-dir='down'],
  .hub__index[data-dir='up'] {
    animation: none;
  }
}
</style>
