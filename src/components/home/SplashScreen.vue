<script setup lang="ts">
import { nextTick, onUnmounted, ref, watch } from 'vue';
import { ArrowRight } from '@lucide/vue';
import FeatherLogo from '../common/FeatherLogo.vue';

interface Props {
  visible: boolean;
  title: string;
}

const props = defineProps<Props>();
const emit = defineEmits<{ (event: 'reveal'): void; (event: 'complete'): void }>();

const AUTO_EXIT_DELAY_MS = 1900;
const NORMAL_EXIT_MS = 620;
const SKIP_EXIT_MS = 360;
const REDUCED_HOLD_MS = 220;
const REDUCED_EXIT_MS = 160;

const internalVisible = ref(props.visible);
const isLeaving = ref(false);
const exitDuration = ref(NORMAL_EXIT_MS);
let phaseTimer: number | undefined;
let exitTimer: number | undefined;
let hasRevealed = false;
let hasCompleted = false;

function clearTimers() {
  if (phaseTimer !== undefined) {
    window.clearTimeout(phaseTimer);
    phaseTimer = undefined;
  }
  if (exitTimer !== undefined) {
    window.clearTimeout(exitTimer);
    exitTimer = undefined;
  }
}

function finishExit() {
  if (hasCompleted) return;
  hasCompleted = true;
  if (exitTimer !== undefined) {
    window.clearTimeout(exitTimer);
    exitTimer = undefined;
  }
  internalVisible.value = false;
  isLeaving.value = false;
  emit('complete');
}

function beginExit(duration = NORMAL_EXIT_MS) {
  if (isLeaving.value || hasCompleted || !internalVisible.value) return;
  if (phaseTimer !== undefined) {
    window.clearTimeout(phaseTimer);
    phaseTimer = undefined;
  }

  exitDuration.value = duration;
  isLeaving.value = true;
  if (!hasRevealed) {
    hasRevealed = true;
    emit('reveal');
  }

  // animationend 是正常完成路径；定时器只在动画事件被系统打断时兜底。
  exitTimer = window.setTimeout(finishExit, duration + 60);
}

function handleOverlayAnimationEnd(event: AnimationEvent) {
  if (event.target !== event.currentTarget || !isLeaving.value) return;
  if (event.animationName.includes('splash-curtain-out')) finishExit();
}

function playIntroTimeline() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) {
    phaseTimer = window.setTimeout(() => beginExit(REDUCED_EXIT_MS), REDUCED_HOLD_MS);
    return;
  }

  // 最后一个元素约 1.2s 完成入场，再留近 1s 的稳定阅读时间。
  phaseTimer = window.setTimeout(() => beginExit(), AUTO_EXIT_DELAY_MS);
}

function handleSkip() {
  beginExit(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? REDUCED_EXIT_MS : SKIP_EXIT_MS);
}

watch(
  () => props.visible,
  async (value) => {
    clearTimers();
    internalVisible.value = value;
    isLeaving.value = false;
    hasRevealed = false;
    hasCompleted = false;
    exitDuration.value = NORMAL_EXIT_MS;
    if (value) {
      await nextTick();
      playIntroTimeline();
    }
  },
  { immediate: true },
);

onUnmounted(clearTimers);
</script>

<template>
  <Teleport to="body">
    <div
      v-if="internalVisible"
      class="splash-overlay"
      :class="{ 'splash-overlay--leaving': isLeaving }"
      :style="{ '--splash-exit-duration': `${exitDuration}ms` }"
      role="dialog"
      aria-modal="true"
      aria-label="网站欢迎界面"
      @click="handleSkip"
      @animationend="handleOverlayAnimationEnd"
    >
      <div class="splash-background" aria-hidden="true">
        <div class="splash-grid"></div>
        <div class="splash-glow splash-glow--1"></div>
        <div class="splash-glow splash-glow--2"></div>
        <div class="splash-glow splash-glow--3"></div>
      </div>

      <div class="splash-content">
        <p class="splash-eyebrow"><span></span> FLYWILL / WELCOME</p>

        <div class="splash-logo-stage" aria-hidden="true">
          <div class="splash-orbit splash-orbit--outer"></div>
          <div class="splash-orbit splash-orbit--inner"></div>
          <div class="splash-logo">
            <FeatherLogo :size="92" :animated="false" />
          </div>
        </div>

        <h1 class="splash-title">{{ props.title }}</h1>
        <p class="splash-subtitle">在光与代码之间，留下自己的轨迹</p>

        <div class="splash-signal" aria-hidden="true">
          <span></span><span></span><span></span><span></span><span></span>
        </div>

        <button type="button" class="splash-skip-btn" data-cursor-label="进入" aria-label="立即进入主页" @click.stop="handleSkip">
          <span>进入主页</span>
          <ArrowRight :size="19" />
        </button>
        <p class="splash-footnote">CLICK ANYWHERE TO SKIP</p>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.splash-overlay {
  /* 浅色：冷瓷钢青（Teleport 到 body，吃不到 .home-layout 的令牌覆盖，
     故在此独立声明冷调默认值；暗色由下方 [data-theme="dark"] 块整体覆写） */
  --splash-bg-start: #f7f9fb;
  --splash-bg-end: #e9edf2;
  --splash-text: #22262c;
  --splash-muted: rgba(52, 60, 70, 0.6);
  --splash-line: rgba(70, 88, 107, 0.14);
  --splash-surface: rgba(250, 251, 253, 0.72);
  --splash-accent: #47586b;
  --splash-glow-1: #5e738c;
  --splash-glow-2: #8496a6;
  --splash-glow-3: #a4b4c3;
  --splash-exit-duration: 620ms;

  position: fixed;
  inset: 0;
  /* 首屏先于移动端兼容性提示完成，避免欢迎动画在提示层后方悄悄结束。 */
  z-index: 10020;
  display: grid;
  place-items: center;
  overflow: hidden;
  isolation: isolate;
  color: var(--splash-text);
  background:
    radial-gradient(circle at 18% 15%, rgba(94, 115, 140, 0.12), transparent 34%),
    radial-gradient(circle at 84% 72%, rgba(148, 163, 180, 0.09), transparent 38%),
    linear-gradient(145deg, var(--splash-bg-start), var(--splash-bg-end));
  animation: splash-surface-in 0.48s var(--ease-out-expo) both;
}

:global([data-theme="dark"] .splash-overlay) {
  --splash-bg-start: #120e0c;
  --splash-bg-end: #251c16;
  --splash-text: #fff4e8;
  --splash-muted: rgba(255, 232, 211, 0.62);
  --splash-line: rgba(255, 201, 145, 0.13);
  --splash-surface: rgba(38, 29, 23, 0.7);
  --splash-accent: #ffb369;
  --splash-glow-1: #f59e42;
  --splash-glow-2: #ce93d8;
  --splash-glow-3: #81d4fa;
}

.splash-background,
.splash-grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.splash-background {
  animation: splash-backdrop-in 0.76s var(--ease-out-expo) both;
}

.splash-grid {
  opacity: 0.32;
  background-image:
    linear-gradient(var(--splash-line) 1px, transparent 1px),
    linear-gradient(90deg, var(--splash-line) 1px, transparent 1px);
  background-size: 76px 76px;
  mask-image: radial-gradient(circle at center, black, transparent 72%);
}

.splash-glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(72px);
  opacity: 0.24;
  animation: splash-drift 9s ease-in-out infinite alternate;
}

.splash-glow--1 {
  top: 4%;
  left: 13%;
  width: min(38vw, 520px);
  aspect-ratio: 1;
  background: var(--splash-glow-1);
}

.splash-glow--2 {
  right: 9%;
  bottom: 5%;
  width: min(34vw, 460px);
  aspect-ratio: 1;
  background: var(--splash-glow-2);
  animation-delay: -3s;
}

.splash-glow--3 {
  left: 38%;
  bottom: -20%;
  width: min(42vw, 580px);
  aspect-ratio: 1;
  background: var(--splash-glow-3);
  opacity: 0.14;
  animation-delay: -6s;
}

.splash-content {
  position: relative;
  z-index: 1;
  display: flex;
  width: min(620px, calc(100vw - 40px));
  flex-direction: column;
  align-items: center;
  padding: clamp(28px, 5vw, 54px);
  text-align: center;
}

.splash-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 28px;
  color: var(--splash-muted);
  font: 600 0.7rem/1 var(--font-family-mono);
  letter-spacing: 0.18em;
}

.splash-eyebrow span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--splash-accent);
  box-shadow: 0 0 0 5px color-mix(in srgb, var(--splash-accent) 11%, transparent);
}

.splash-logo-stage {
  position: relative;
  display: grid;
  width: 152px;
  height: 152px;
  place-items: center;
}

.splash-logo {
  position: relative;
  z-index: 2;
  display: grid;
  width: 112px;
  height: 112px;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--splash-accent) 24%, transparent);
  border-radius: 32px;
  background: var(--splash-surface);
  box-shadow:
    0 22px 60px rgba(23, 31, 41, 0.14),
    inset 0 1px 0 rgba(255, 255, 255, 0.3);
  transform: rotate(-4deg);
  backdrop-filter: blur(18px) saturate(135%);
  -webkit-backdrop-filter: blur(18px) saturate(135%);
}

.splash-orbit {
  position: absolute;
  border: 1px solid color-mix(in srgb, var(--splash-accent) 32%, transparent);
  border-radius: 50%;
}

.splash-orbit--outer {
  inset: 0;
  border-style: dashed;
  animation: splash-orbit-spin 16s linear infinite;
}

.splash-orbit--inner {
  inset: 12px;
  border-color: color-mix(in srgb, var(--splash-accent) 24%, transparent);
  animation: splash-orbit-spin 11s linear infinite reverse;
}

.splash-title {
  margin: 28px 0 12px;
  color: var(--splash-text);
  font-family: var(--font-family-title);
  font-size: clamp(2rem, 5vw, 3.35rem);
  font-weight: 800;
  line-height: 1.08;
  letter-spacing: -0.045em;
}

.splash-subtitle {
  max-width: 32rem;
  color: var(--splash-muted);
  font-size: clamp(0.9rem, 1.8vw, 1.02rem);
  line-height: 1.7;
  letter-spacing: 0.04em;
}

.splash-signal {
  display: flex;
  align-items: end;
  gap: 4px;
  height: 18px;
  margin: 20px 0 22px;
}

.splash-signal span {
  width: 3px;
  height: 7px;
  border-radius: 3px;
  background: var(--splash-accent);
  animation: splash-signal 0.9s ease-in-out infinite alternate;
}

.splash-signal span:nth-child(2) { height: 13px; animation-delay: -0.2s; }
.splash-signal span:nth-child(3) { height: 18px; animation-delay: -0.4s; }
.splash-signal span:nth-child(4) { height: 11px; animation-delay: -0.6s; }
.splash-signal span:nth-child(5) { height: 6px; animation-delay: -0.8s; }

.splash-skip-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 11px;
  min-height: 46px;
  padding: 0 20px 0 23px;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--splash-accent) 40%, transparent);
  border-radius: var(--radius-full);
  background: color-mix(in srgb, var(--splash-surface) 88%, var(--splash-accent) 12%);
  color: var(--splash-text);
  box-shadow: 0 12px 36px rgba(23, 31, 41, 0.12);
  font-size: 0.92rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  transition:
    transform 0.3s var(--ease-spring),
    border-color 0.25s ease,
    box-shadow 0.3s ease;
}

.splash-skip-btn::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(110deg, transparent 28%, rgba(255, 255, 255, 0.3), transparent 72%);
  transform: translateX(-120%);
  transition: transform 0.6s var(--ease-out-expo);
}

.splash-skip-btn:hover,
.splash-skip-btn:focus-visible {
  border-color: color-mix(in srgb, var(--splash-accent) 72%, transparent);
  box-shadow: 0 16px 42px rgba(23, 31, 41, 0.16), 0 0 0 4px color-mix(in srgb, var(--splash-accent) 9%, transparent);
  transform: translateY(-2px);
}

.splash-skip-btn:hover::before,
.splash-skip-btn:focus-visible::before {
  transform: translateX(120%);
}

.splash-skip-btn svg {
  transition: transform 0.3s var(--ease-spring);
}

.splash-skip-btn:hover svg,
.splash-skip-btn:focus-visible svg {
  transform: translateX(3px);
}

.splash-footnote {
  margin-top: 14px;
  color: color-mix(in srgb, var(--splash-muted) 62%, transparent);
  font: 500 0.6rem/1 var(--font-family-mono);
  letter-spacing: 0.16em;
}

.splash-eyebrow,
.splash-logo-stage,
.splash-title,
.splash-subtitle,
.splash-signal,
.splash-skip-btn,
.splash-footnote {
  animation: splash-content-in 0.72s var(--ease-out-expo) both;
}

.splash-eyebrow { animation-delay: 0.08s; }
.splash-logo-stage { animation-delay: 0.14s; }
.splash-title { animation-delay: 0.24s; }
.splash-subtitle { animation-delay: 0.32s; }
.splash-signal { animation-delay: 0.4s; }
.splash-skip-btn { animation-delay: 0.46s; }
.splash-footnote { animation-delay: 0.52s; }

.splash-overlay--leaving {
  pointer-events: none;
  will-change: clip-path, opacity, transform;
  animation: splash-curtain-out var(--splash-exit-duration) var(--ease-out-expo) both;
}

.splash-overlay--leaving .splash-content {
  animation: splash-content-out 0.38s var(--ease-standard) both;
}

.splash-overlay--leaving .splash-glow {
  animation: splash-glow-out 0.52s ease both;
}

.splash-overlay--leaving .splash-orbit,
.splash-overlay--leaving .splash-signal span {
  animation-play-state: paused;
}

@keyframes splash-surface-in {
  /* 幕布首帧必须保持不透明，避免移动端首次合成时闪出底层弹窗。 */
  from { opacity: 1; transform: scale(1.012); }
  to { opacity: 1; transform: scale(1); }
}

@keyframes splash-backdrop-in {
  from { opacity: 0; transform: scale(1.06); }
  to { opacity: 1; transform: scale(1); }
}

@keyframes splash-content-in {
  from { opacity: 0; transform: translateY(18px) scale(0.97); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

@keyframes splash-content-out {
  to { opacity: 0; transform: translateY(-14px) scale(0.985); }
}

@keyframes splash-curtain-out {
  0% { clip-path: inset(0 0 0 0); opacity: 1; }
  72% { opacity: 1; }
  100% { clip-path: inset(0 0 100% 0); opacity: 0.96; transform: translate3d(0, -1.5%, 0); }
}

@keyframes splash-glow-out {
  to { opacity: 0; transform: scale(1.18); }
}

@keyframes splash-drift {
  from { transform: translate3d(-2%, -1%, 0) scale(0.96); }
  to { transform: translate3d(3%, 2%, 0) scale(1.06); }
}

@keyframes splash-orbit-spin {
  to { transform: rotate(360deg); }
}

@keyframes splash-signal {
  to { transform: scaleY(0.45); opacity: 0.48; }
}

@media (max-width: 768px) {
  .splash-content { padding: 24px; }
  .splash-eyebrow { margin-bottom: 20px; font-size: 0.62rem; }
  .splash-logo-stage { width: 124px; height: 124px; }
  .splash-logo { width: 92px; height: 92px; border-radius: 26px; }
  .splash-title { margin-top: 22px; font-size: clamp(1.7rem, 9vw, 2.25rem); }
  .splash-subtitle { max-width: 18rem; font-size: 0.86rem; }
  .splash-glow { filter: blur(44px); }
  .splash-glow--3 { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  .splash-overlay,
  .splash-content,
  .splash-eyebrow,
  .splash-logo-stage,
  .splash-title,
  .splash-subtitle,
  .splash-signal,
  .splash-skip-btn,
  .splash-footnote,
  .splash-glow,
  .splash-orbit,
  .splash-signal span {
    animation: none !important;
  }
}
</style>
