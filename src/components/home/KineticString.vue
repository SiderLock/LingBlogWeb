<script setup lang="ts">
import { computed, onUnmounted, ref, watch, type Ref } from 'vue';
import { TRACKS } from '../../data/tracks';
import { useMotionLifecycle } from '../../composables/useMotionLifecycle';

interface Props {
  /** 滚动位置以 ref 直传（而非解包的 number）：避免 scrollTop 逐帧
   *  进入响应式渲染图，导致父组件与自身每帧 vdom diff。 */
  scrollTopRef: Ref<number>;
  scrollHeight: number;
  currentTrack: number;
  isBouncing?: boolean;
}
const props = defineProps<Props>();
const motionLifecycle = useMotionLifecycle();
motionLifecycle.start();
const isMotionPaused = computed(() => !motionLifecycle.documentVisible.value || motionLifecycle.reducedMotion.value);

const rootEl = ref<HTMLElement | null>(null);

// 滚动强度检测
const scrollIntensity = ref(0);
let lastScrollTop = 0;
let intensityTimer: number | undefined;

// 振动光效变量 + 移动端进度条：直写 DOM（CSS 变量），绕过 Vue 逐帧重渲染。
function writeVibrationVars(i: number) {
  const el = rootEl.value;
  if (!el) return;
  el.style.setProperty('--vibe-height', `${(60 + i * 35).toFixed(1)}%`);
  el.style.setProperty('--core-opacity', (0.6 + i * 0.4).toFixed(3));
  el.style.setProperty('--aura-opacity', (0.15 + i * 0.25).toFixed(3));
  el.style.setProperty('--aura-scale', (1 + i * 0.5).toFixed(3));
  el.style.setProperty('--vibe-amp', `${(0.5 + i * 3).toFixed(2)}px`);
}

function writeProgress(scrollY: number) {
  const el = rootEl.value;
  if (!el || props.scrollHeight <= 0) return;
  el.style.setProperty('--track-progress', String(Math.min(scrollY / props.scrollHeight, 1)));
}

function decayIntensity(delay: number) {
  if (intensityTimer) clearTimeout(intensityTimer);
  intensityTimer = window.setTimeout(() => {
    scrollIntensity.value = 0;
    writeVibrationVars(0);
  }, delay);
}

// 果冻回弹：触发琴弦最大振动
watch(() => props.isBouncing, (bouncing) => {
  if (isMotionPaused.value) return;
  if (bouncing) {
    scrollIntensity.value = 1;
    writeVibrationVars(1);
    decayIntensity(800);
  }
});

watch(() => props.scrollTopRef.value, (val) => {
  writeProgress(val);
  if (isMotionPaused.value) return;
  const velocity = Math.abs(val - lastScrollTop);
  lastScrollTop = val;

  // 滚动越快，强度越高（最大 1.0）；仅在数值变化时触发响应式
  const raw = Math.min(velocity / 100, 1);
  const next = Math.max(scrollIntensity.value, raw);
  if (next !== scrollIntensity.value) {
    scrollIntensity.value = next;
    writeVibrationVars(next);
  }

  // 渐弱回弹
  decayIntensity(150);
});

// 字符蜕变状态
const displayText = ref(TRACKS[0]?.title ?? 'Hero');
const isGlitching = ref(false);

// 字符蜕变动画
const glitchChars = '!@#$%^&*()_+-=[]{}|;:,.<>?/~`01';
let glitchTimer: number | null = null;
let pendingTitle = ''; // 快速跳转时缓存最终目标

function glitchMorph(targetText: string) {
  if (isMotionPaused.value) return;
  // 如果正在蜕变，缓存新的目标，等当前完成后执行
  if (isGlitching.value) {
    pendingTitle = targetText;
    return;
  }

  // 如果文本没变，直接返回
  if (targetText === displayText.value) return;

  isGlitching.value = true;
  pendingTitle = '';

  const duration = 350;
  const steps = 7;
  const stepDuration = duration / steps;
  let step = 0;

  function tick() {
    step++;
    if (step < steps) {
      let glitched = '';
      for (let i = 0; i < targetText.length; i++) {
        glitched += glitchChars[Math.floor(Math.random() * glitchChars.length)];
      }
      displayText.value = glitched;
      glitchTimer = window.setTimeout(tick, stepDuration);
    } else {
      displayText.value = targetText;
      isGlitching.value = false;

      // 如果有缓存的目标，继续执行
      if (pendingTitle && pendingTitle !== targetText) {
        const next = pendingTitle;
        pendingTitle = '';
        glitchMorph(next);
      }
    }
  }

  tick();
}

// 监听轨道变化触发蜕变
watch(() => props.currentTrack, (newTrack) => {
  if (isMotionPaused.value) return;
  const newTitle = TRACKS[newTrack]?.title ?? '欢迎';
  glitchMorph(newTitle);
});

watch([motionLifecycle.documentVisible, motionLifecycle.reducedMotion], ([visible, reduced]) => {
  if (!visible || reduced) {
    if (glitchTimer !== null) { clearTimeout(glitchTimer); glitchTimer = null; }
    if (intensityTimer !== undefined) { clearTimeout(intensityTimer); intensityTimer = undefined; }
    isGlitching.value = false;
    pendingTitle = '';
    scrollIntensity.value = 0;
    lastScrollTop = props.scrollTopRef.value;
    return;
  }
  glitchMorph(TRACKS[props.currentTrack]?.title ?? '欢迎');
});

// 初始化
displayText.value = TRACKS[0]?.title ?? '欢迎';

motionLifecycle.registerCleanup(() => {
  if (glitchTimer !== null) { clearTimeout(glitchTimer); glitchTimer = null; }
  if (intensityTimer !== undefined) { clearTimeout(intensityTimer); intensityTimer = undefined; }
});

onUnmounted(() => {
  if (glitchTimer) { clearTimeout(glitchTimer); glitchTimer = null; }
  if (intensityTimer) { clearTimeout(intensityTimer); intensityTimer = undefined; }
});
</script>

<template>
  <div ref="rootEl" class="kinetic-string">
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
    <div class="kinetic-string__hub">
      <!-- 指示点 -->
      <div class="hub__dot"></div>

      <!-- 蜕变文字 -->
      <span
        class="hub__text"
        :class="{ 'hub__text--glitch': isGlitching }"
      >
        {{ displayText }}
      </span>

      <!-- 轨道序号 -->
      <span class="hub__index">{{ String(currentTrack + 1).padStart(2, '0') }}/05</span>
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

/* ===== 中枢磁吸锚点 ===== */
.kinetic-string__hub {
  position: absolute;
  top: 50%;
  left: 12px;
  transform: translateY(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  transition: all 0.4s var(--ease-jelly);
  opacity: 1;
}

.hub__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--text-muted);
  transition: all 0.3s var(--ease-jelly);
  flex-shrink: 0;
}

.kinetic-string__hub--lit .hub__dot {
  background: rgba(255, 180, 50, 0.9);
  box-shadow: 0 0 12px rgba(255, 180, 50, 0.6);
  transform: scale(1.3);
}

/* 蜕变文字 */
.hub__text {
  font-family: 'SF Mono', 'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace;
  font-size: 19px;
  font-weight: 600;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.12em;
  white-space: nowrap;
  transition: color 0.3s ease, transform 0.3s var(--ease-jelly), text-shadow 0.3s ease;
}

.hub__text--glitch {
  color: rgba(255, 180, 50, 0.8);
  letter-spacing: 0.08em;
}

/* 轨道序号 */
.hub__index {
  font-family: 'SF Mono', 'JetBrains Mono', monospace;
  font-size: 14px;
  font-weight: 500;
  /* 原为 --text-dim：浅色主页底色 #d5dae0 上只有 2.0:1，且中枢会压到内容面板左缘，
     数字基本看不清。提到次级色，与标签同色、靠字号维持层级。 */
  color: var(--text-muted);
  white-space: nowrap;
  letter-spacing: 0.05em;
}

.kinetic-string__hub--lit .hub__index {
  color: rgba(255, 180, 50, 0.6);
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
</style>
