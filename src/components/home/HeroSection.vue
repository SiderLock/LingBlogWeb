<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { Feather, Sparkles } from '@lucide/vue';
import { useThemeStore } from '../../stores/theme';
import { useMotionLifecycle } from '../../composables/useMotionLifecycle';

const themeStore = useThemeStore();
const motionLifecycle = useMotionLifecycle();
motionLifecycle.start();

interface Props {
  title: string;
  subtitle: string;
  signature?: string;
  signatures?: string[];
  isTransitioning?: boolean;
  isOnFirstTrack?: boolean;
  introActive?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  introActive: false,
});

const heroRef = ref<HTMLElement | null>(null);
const currentSignatureIndex = ref(0);

const signatureList = computed(() => {
  if (props.signatures && props.signatures.length > 0) return props.signatures;
  return props.signature ? [props.signature] : [];
});

const currentSignature = computed(() => {
  return signatureList.value[currentSignatureIndex.value % signatureList.value.length];
});

// 跑马灯文本：用签名列表拼成一条磁带
const marqueeText = computed(() => {
  const list = signatureList.value.length > 0
    ? signatureList.value
    : ['保持热爱，奔赴山海'];
  return list.join('  •  ') + '  •  ';
});

// 时段动态问候文案（随机选择 + 颜文字）
const greetingPool: Record<string, Array<{ text: string; kaomoji: string }>> = {
  morning: [
    { text: '晨光熹微，今天也要写点好代码', kaomoji: '☕' },
    { text: '早安，新的一天从第一行代码开始', kaomoji: '(｡･ω･｡)' },
    { text: '阳光正好，适合 commit', kaomoji: '☀️' },
    { text: '早起的鸟儿有虫吃，早起的程序员有咖啡喝', kaomoji: '(￣▽￣)' },
    { text: '清晨的键盘声，是最好的闹钟', kaomoji: '⌨️' },
  ],
  day: [
    { text: '日光正好，灵感正在路上', kaomoji: '(´・ω・`)' },
    { text: '保持热爱，奔赴山海', kaomoji: '✨' },
    { text: '今天也要元气满满地写代码呀', kaomoji: '(＾▽＾)' },
    { text: '代码是最好的陪伴', kaomoji: '💻' },
    { text: '世界很大，代码很美', kaomoji: '(｡•̀ᴗ-)✧' },
  ],
  evening: [
    { text: '夕阳西下，代码仍在发光', kaomoji: '🌅' },
    { text: '黄昏时分，适合重构旧代码', kaomoji: '(￣～￣)' },
    { text: '傍晚的光，照亮未完成的 PR', kaomoji: '🌆' },
    { text: '落日余晖，代码还在编译', kaomoji: '(・_・;)' },
    { text: '华灯初上，Bug 还在躲藏', kaomoji: '🏮' },
  ],
  night: [
    { text: '夜深了，是灵感涌现，还是遇到 Bug 了？', kaomoji: '🌙' },
    { text: '深夜的代码，自带诗意', kaomoji: '(¦3[______]' },
    { text: '月光是最好的 Debug 灯', kaomoji: '(｡•́︿•̀｡)' },
    { text: '凌晨的 commit，往往最有灵魂', kaomoji: '🌃' },
    { text: '夜猫子模式已激活', kaomoji: '(=｀ω´=)' },
    { text: '星星出来了，代码还没写完', kaomoji: '⭐' },
    { text: '静夜思：这个 Bug 到底在哪？', kaomoji: '(；一_一)' },
  ],
};

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

const greeting = computed(() => {
  const period = themeStore.dayPeriod;
  const pool = greetingPool[period] || greetingPool.day;
  const picked = pickRandom(pool);
  return picked;
});

let signatureTicker: number | undefined;
let signatureStartTimer: number | undefined;
let signatureTypingTimer: number | undefined;
let signatureTypingGeneration = 0;
let signatureTypingResolve: (() => void) | undefined;
let signatureAnimationStarted = false;
let animatedTitle = '';
let signatureSourceText = '';
const cleanupListeners: Array<() => void> = [];

function clearInteractiveListeners() {
  cleanupListeners.splice(0).forEach((cleanup) => cleanup());
}

// 标题处理：去掉"的"，移动端加换行
const mobileTitleHtml = computed(() => {
  const text = props.title || '';
  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  const match = text.match(/^(翎巡)的?(.*)$/);
  if (match) {
    if (isMobile) return `${match[1]}<br>${match[2]}`;
    return `${match[1]}${match[2]}`;
  }
  return text;
});

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isMobileViewport() {
  return window.matchMedia('(max-width: 768px)').matches;
}

// 纯 JS 打字动画（替代 GSAP TextPlugin）
function typeText(element: HTMLElement, text: string, speed = 25): Promise<void> {
  if (motionLifecycle.reducedMotion.value || !motionLifecycle.documentVisible.value) {
    element.textContent = text;
    return Promise.resolve();
  }
  const generation = ++signatureTypingGeneration;
  return new Promise((resolve) => {
    signatureTypingResolve = resolve;
    const finish = () => {
      if (signatureTypingResolve === resolve) signatureTypingResolve = undefined;
      resolve();
    };
    if (prefersReducedMotion() || isMobileViewport()) {
      element.textContent = text;
      finish();
      return;
    }
    element.textContent = '';
    let i = 0;
    function typeNext() {
      if (generation !== signatureTypingGeneration) {
        finish();
        return;
      }
      if (i < text.length) {
        element.textContent += text[i];
        i++;
        signatureTypingTimer = window.setTimeout(typeNext, speed);
      } else {
        signatureTypingTimer = undefined;
        finish();
      }
    }
    typeNext();
  });
}

function setupTitleAnimation() {
  if (!heroRef.value) return;
  const welcomeText = heroRef.value.querySelector('.hero__welcome-text') as HTMLElement | null;
  if (!welcomeText) return;
  const text = props.title || welcomeText.textContent || '';
  if (!text.trim()) return;
  if (animatedTitle === text) return;
  animatedTitle = text;
  welcomeText.textContent = text;
}

function stopSignatureRotation() {
  if (signatureTicker) { window.clearInterval(signatureTicker); signatureTicker = undefined; }
  if (signatureStartTimer) { window.clearTimeout(signatureStartTimer); signatureStartTimer = undefined; }
  if (signatureTypingTimer) { window.clearTimeout(signatureTypingTimer); signatureTypingTimer = undefined; }
  signatureTypingGeneration += 1;
  signatureTypingResolve?.();
  signatureTypingResolve = undefined;
}

function startSignatureAnimation() {
  if (signatureAnimationStarted || !heroRef.value) return;
  const signatureElement = heroRef.value.querySelector('.hero__signature') as HTMLElement | null;
  const signatureTextElement = heroRef.value.querySelector('.hero__signature-text') as HTMLElement | null;
  if (!signatureElement || !signatureTextElement) return;

  signatureAnimationStarted = true;
  const originalText = signatureSourceText || signatureTextElement.textContent || '';
  signatureSourceText = originalText;
  if (prefersReducedMotion() || isMobileViewport() || motionLifecycle.reducedMotion.value || !motionLifecycle.documentVisible.value) {
    signatureElement.style.opacity = '1';
    signatureElement.style.transform = '';
    signatureTextElement.textContent = originalText;
    signatureTextElement.classList.add('typing-complete');
    return;
  }

  signatureTextElement.textContent = '';
  signatureStartTimer = window.setTimeout(async () => {
    signatureStartTimer = undefined;
    await typeText(signatureTextElement, originalText, 25);
    if (heroRef.value) signatureTextElement.classList.add('typing-complete');
  }, 620);
}

function bindInteractiveListeners() {
  clearInteractiveListeners();
  if (!heroRef.value || isMobileViewport() || prefersReducedMotion() || motionLifecycle.reducedMotion.value || !motionLifecycle.documentVisible.value) return;

  const welcomeElement = heroRef.value.querySelector('.hero__welcome') as HTMLElement | null;
  if (welcomeElement) {
    const handleWelcomeMove = (e: Event) => {
      if (props.isTransitioning) return;
      const mouseEvent = e as MouseEvent;
      const rect = welcomeElement.getBoundingClientRect();
      const x = mouseEvent.clientX - rect.left - rect.width / 2;
      const y = mouseEvent.clientY - rect.top - rect.height / 2;
      welcomeElement.style.transform = `rotateY(${x / 160}deg) rotateX(${-y / 160}deg)`;
    };
    const handleWelcomeLeave = () => { welcomeElement.style.transform = 'rotateY(0) rotateX(0)'; };
    welcomeElement.addEventListener('mousemove', handleWelcomeMove, { passive: true });
    welcomeElement.addEventListener('mouseleave', handleWelcomeLeave);
    cleanupListeners.push(() => {
      welcomeElement.removeEventListener('mousemove', handleWelcomeMove);
      welcomeElement.removeEventListener('mouseleave', handleWelcomeLeave);
      welcomeElement.style.transform = 'rotateY(0) rotateX(0)';
    });
  }

  const signatureIcon = heroRef.value.querySelector('.hero__signature-mark') as HTMLElement | null;
  if (signatureIcon) {
    const handleSignatureMove = (e: Event) => {
      if (props.isTransitioning) return;
      const mouseEvent = e as MouseEvent;
      const rect = signatureIcon.getBoundingClientRect();
      const x = mouseEvent.clientX - rect.left - rect.width / 2;
      const y = mouseEvent.clientY - rect.top - rect.height / 2;
      signatureIcon.style.transform = `rotateY(${x / 22}deg) rotateX(${-y / 22}deg)`;
    };
    const handleSignatureLeave = () => { signatureIcon.style.transform = 'rotateY(0) rotateX(0)'; };
    signatureIcon.addEventListener('mousemove', handleSignatureMove, { passive: true });
    signatureIcon.addEventListener('mouseleave', handleSignatureLeave);
    cleanupListeners.push(() => {
      signatureIcon.removeEventListener('mousemove', handleSignatureMove);
      signatureIcon.removeEventListener('mouseleave', handleSignatureLeave);
      signatureIcon.style.transform = 'rotateY(0) rotateX(0)';
    });
  }
}

onMounted(() => {
  if (!heroRef.value) return;
  setupTitleAnimation();
  if (!props.introActive) startSignatureAnimation();
  bindInteractiveListeners();
});

motionLifecycle.registerCleanup(() => {
  stopSignatureRotation();
  clearInteractiveListeners();
});

watch([motionLifecycle.documentVisible, motionLifecycle.reducedMotion], ([visible, reduced]) => {
  if (!visible || reduced) {
    stopSignatureRotation();
    signatureAnimationStarted = false;
    clearInteractiveListeners();
    return;
  }
  if (!props.introActive) {
    void nextTick(() => {
      bindInteractiveListeners();
      startSignatureAnimation();
    });
  } else {
    void nextTick(() => bindInteractiveListeners());
  }
});

onUnmounted(() => {
  stopSignatureRotation();
  clearInteractiveListeners();
});

watch(() => props.title, async () => {
  await nextTick();
  setupTitleAnimation();
});

watch(() => props.introActive, async (active) => {
  if (active) return;
  await nextTick();
  startSignatureAnimation();
});
</script>

<template>
  <div class="hero-wrapper">
    <section ref="heroRef" class="hero" :class="{ 'hero--revealed': !props.introActive }">
      <!-- 背景装饰元素 -->
      <div class="hero__background">
        <div class="hero__glow hero__glow--1"></div>
        <div class="hero__glow hero__glow--2"></div>
        <div class="hero__glow hero__glow--3"></div>
        <div class="hero__grid"></div>
      </div>

      <!-- 浮动装饰形状 -->
      <div class="floating-elements">
        <div class="floating-shape floating-shape--1"></div>
        <div class="floating-shape floating-shape--2"></div>
        <div class="floating-shape floating-shape--3"></div>
        <div class="floating-shape floating-shape--4"></div>
      </div>

      <div class="hero__content">
        <div class="hero-main">
          <a href="/admin-guanli/login" class="hero__badge" title="进入管理后台">
            <Sparkles :size="16" />
            <span>欢迎来到</span>
          </a>

          <p class="hero__greeting">
            <span class="hero__greeting-kaomoji">{{ greeting.kaomoji }}</span>
            <span class="hero__greeting-text">{{ greeting.text }}</span>
          </p>

          <div class="hero__welcome" data-flip-target aria-hidden="true">
            <span class="hero__welcome-text" v-html="mobileTitleHtml"></span>
            <span class="hero__welcome-cursor"></span>
          </div>

          <p class="hero__subtitle">{{ props.subtitle }}</p>
        </div>

        <aside class="hero-side" aria-label="首页引导">
          <span class="hero-side__label">PERSONAL SPACE / 01</span>
          <div v-if="signatureList.length > 0" class="hero__signature">
            <span class="hero__signature-mark" aria-hidden="true">
              <Feather :size="22" :stroke-width="1.5" />
            </span>
            <span class="hero__signature-text">{{ currentSignature }}</span>
          </div>
          <span class="hero-side__hint"><i aria-hidden="true"></i>SCROLL TO PLUCK</span>
        </aside>
      </div>
    </section>

    <!-- 底部无限滚动个性签名磁带 -->
    <div class="hero-marquee" :class="{ 'hero-marquee--active': !isOnFirstTrack }" aria-hidden="true">
      <div class="marquee-track" data-animate>
        <span>{{ marqueeText }}</span>
        <span>{{ marqueeText }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* === Hero Wrapper：撑满 snap-section，跑马灯挂底部 === */
.hero-wrapper {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.hero {
  position: relative;
  width: min(820px, calc(100% - 72px));
  margin: clamp(1rem, 3vh, 2rem) auto;
  max-width: min(1180px, calc(100vw - 48px));
  max-height: 85vh;
  padding: clamp(1.5rem, 4vw, 3rem) clamp(1rem, 4vw, 3rem);
  text-align: center;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(255, 255, 255, 0.32);
  border-radius: clamp(20px, 3vw, 36px);
  background:
    linear-gradient(150deg, rgba(var(--color-mint-rgb), 0.09) 0%, transparent 54%),
    var(--home-liquid-surface);
  -webkit-backdrop-filter: var(--home-liquid-filter, blur(22px) saturate(158%));
  backdrop-filter: var(--home-liquid-filter, blur(22px) saturate(158%));
  box-shadow: var(--home-liquid-shadow);
}

.hero::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: min(56%, 620px);
  height: 55%;
  border-bottom-right-radius: 100% 78%;
  background:
    linear-gradient(135deg, rgba(var(--color-mint-rgb), 0.28), rgba(255, 255, 255, 0.04) 72%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.26), transparent);
  opacity: 0.76;
  pointer-events: none;
  z-index: 0;
}

.hero::after {
  content: '';
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(61, 47, 40, 0.035) 1px, transparent 1px),
    linear-gradient(90deg, rgba(61, 47, 40, 0.026) 1px, transparent 1px);
  background-size: 42px 42px;
  mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.82), transparent 78%);
  -webkit-mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.82), transparent 78%);
  opacity: 0.42;
  pointer-events: none;
  z-index: 0;
}

/* 背景装饰 */
.hero__background {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  display: none;
}

.hero__glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(70px);
  opacity: 0.3;
  mix-blend-mode: normal;
}

.hero__glow--1 {
  top: -10%;
  left: 10%;
  width: 350px;
  height: 350px;
  background: radial-gradient(circle, rgba(245, 158, 66, 0.35), transparent);
}

.hero__glow--2 {
  top: 20%;
  right: 10%;
  width: 300px;
  height: 300px;
  background: radial-gradient(circle, rgba(255, 138, 128, 0.3), transparent);
}

.hero__glow--3 {
  bottom: -10%;
  left: 50%;
  transform: translateX(-50%);
  width: 350px;
  height: 350px;
  background: radial-gradient(circle, rgba(206, 147, 216, 0.25), transparent);
}

.hero__grid {
  position: absolute;
  inset: 0;
  background-image: 
    linear-gradient(rgba(245, 158, 66, 0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(245, 158, 66, 0.03) 1px, transparent 1px);
  background-size: 50px 50px;
  mask-image: radial-gradient(ellipse 80% 60% at 50% 50%, black, transparent);
  -webkit-mask-image: radial-gradient(ellipse 80% 60% at 50% 50%, black, transparent);
  opacity: 0.5;
}

/* 浮动元素 */
.floating-elements {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  display: none;
}

.floating-shape {
  position: absolute;
  filter: blur(40px);
  opacity: 0.4;
  mix-blend-mode: multiply;
  animation: float-morph 10s ease-in-out infinite;
  /* 强制硬件加速，减少 filter: blur 的重绘开销 */
  will-change: transform;
  transform: translateZ(0);
}

.floating-shape--1 {
  top: 10%;
  left: 5%;
  width: 150px;
  height: 150px;
  background: linear-gradient(135deg, rgba(245, 158, 66, 0.6), rgba(255, 138, 128, 0.6));
  border-radius: 60% 40% 30% 70% / 60% 30% 70% 40%;
  animation-delay: 0s;
}

.floating-shape--2 {
  top: 55%;
  right: 8%;
  width: 120px;
  height: 120px;
  background: linear-gradient(135deg, rgba(129, 212, 250, 0.6), rgba(206, 147, 216, 0.6));
  border-radius: 30% 70% 70% 30% / 30% 30% 70% 70%;
  animation-delay: -2s;
}

.floating-shape--3 {
  bottom: 15%;
  left: 10%;
  width: 100px;
  height: 100px;
  background: linear-gradient(135deg, rgba(255, 138, 128, 0.6), rgba(206, 147, 216, 0.6));
  border-radius: 50% 50% 20% 80% / 25% 80% 20% 75%;
  animation-delay: -4s;
}

.floating-shape--4 {
  top: 25%;
  right: 15%;
  width: 80px;
  height: 80px;
  background: linear-gradient(135deg, rgba(245, 158, 66, 0.6), rgba(129, 212, 250, 0.6));
  border-radius: 80% 20% 80% 20% / 80% 20% 80% 20%;
  animation-delay: -6s;
}

@keyframes float-morph {
  0% {
    transform: translate(0, 0) rotate(0deg);
    border-radius: 60% 40% 30% 70% / 60% 30% 70% 40%;
  }
  33% {
    transform: translate(20px, -30px) rotate(120deg);
    border-radius: 30% 70% 70% 30% / 30% 30% 70% 70%;
  }
  66% {
    transform: translate(-20px, 20px) rotate(240deg);
    border-radius: 50% 50% 20% 80% / 25% 80% 20% 75%;
  }
  100% {
    transform: translate(0, 0) rotate(360deg);
    border-radius: 60% 40% 30% 70% / 60% 30% 70% 40%;
  }
}

/* 内容区域 */
.hero__content {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.15rem;
  width: 100%;
  max-width: 860px;
  padding-top: 0.5rem;
}

.hero__badge {
  font-family: var(--font-family-subtitle);
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 36px;
  padding: 0.45rem 1rem;
  background: rgba(255, 255, 255, 0.42);
  border: 1px solid rgba(61, 47, 40, 0.10);
  border-radius: 50px;
  font-size: 0.86rem;
  font-weight: 600;
  color: rgba(61, 47, 40, 0.78);
  box-shadow: 0 8px 24px rgba(61, 47, 40, 0.06);
  text-decoration: none;
  cursor: pointer;
  transition: transform 180ms ease, border-color 180ms ease, background-color 180ms ease, color 180ms ease;
  position: relative;
  overflow: hidden;
  z-index: 3;
}

/* 时段问候文案 */
.hero__greeting {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  font-family: var(--font-family-subtitle);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-tertiary);
  letter-spacing: var(--letter-spacing-wide);
  margin: 0;
  opacity: 0.8;
}

.hero__greeting-kaomoji {
  font-size: var(--font-size-base);
  line-height: 1;
  opacity: 0.9;
}

.hero__greeting-text {
  opacity: 0.85;
}

.hero__badge::before {
  display: none;
}

.hero__badge:hover {
  background: rgba(255, 255, 255, 0.58);
  border-color: rgba(var(--color-primary-rgb), 0.28);
  transform: translateY(-1px);
  color: var(--color-text-primary);
  animation: none;
}

.hero__badge:hover::before {
  left: 100%;
}

.hero__badge:active {
  transform: translateY(-1px) scale(1.02);
}

@keyframes badge-float {
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-4px); }
}

.hero__badge i {
  font-size: 1.1rem;
}

@keyframes sparkle {
  0%, 100% { opacity: 1; transform: rotate(0deg) scale(1); }
  50% { opacity: 0.7; transform: rotate(180deg) scale(1.08); }
}

.hero__welcome {
  font-family: var(--font-family-title);
  margin: 0.2rem 0 0;
  font-size: 7rem;
  font-weight: 720;
  letter-spacing: 0;
  line-height: 0.98;
  color: #f59e42; /* 回退颜色 */
  position: relative;
  display: inline-block;
  filter: drop-shadow(0 14px 28px rgba(61, 47, 40, 0.12));
  perspective: 1000px;
  transform-style: preserve-3d;
  transition: transform 0.15s var(--ease-spring);
  max-width: 960px;
  min-height: 1em;
  word-break: keep-all;
  overflow-wrap: normal;
}

/* 标题文字裁剪动画 - 配合扫描线 */
.hero__welcome-text {
  position: relative;
  display: inline-block;
  z-index: 501;
  background: linear-gradient(
    95deg,
    #2c241f 0%,
    #72513f 18%,
    #c96442 34%,
    #f59e42 48%,
    #d67f62 62%,
    #8d6fbd 78%,
    #2c241f 100%
  );
  background-size: 320% 100%;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  color: transparent;
  animation: hero-title-flow 12s linear infinite;
}

@keyframes hero-title-flow {
  0% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
}

/* 移除旧的扫描线效果 */
.hero__welcome::before,
.hero__welcome::after {
  display: none;
}

.hero__welcome:hover {
  filter: drop-shadow(0 16px 34px rgba(61, 47, 40, 0.16));
}

/* 标题文字单个字符样式 */
@keyframes gradient-shift {
  0%, 100% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
}

.hero__welcome-cursor {
  display: none;
  width: 4px;
  height: 0.8em;
  background: #f59e42;
  margin-left: 0.1em;
  animation: cursor-blink 1s step-end infinite;
  vertical-align: middle;
}

@keyframes cursor-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

.hero__subtitle {
  font-family: var(--font-family-subtitle);
  margin: 0.35rem 0 0;
  font-size: 1.38rem;
  line-height: 1.55;
  letter-spacing: 0;
  color: var(--hero-foreground, var(--color-text-primary));
  max-width: 720px;
  font-weight: 520;
  position: relative;
  z-index: 3;
  text-shadow: var(--hero-subtitle-shadow, 0 2px 12px rgba(0, 0, 0, 0.22), 0 1px 0 rgba(255, 255, 255, 0.22));
}

.hero__subtitle::before,
.hero__subtitle::after {
  display: none;
}

.hero__subtitle::before {
  left: -60px;
}

.hero__subtitle::after {
  right: -60px;
}

@keyframes line-expand {
  from {
    width: 0;
    opacity: 0;
  }
  to {
    width: 40px;
    opacity: 1;
  }
}

.hero__signature {
  font-family: var(--font-family-body);
  display: flex;
  align-items: center;
  gap: 0.9rem;
  margin: 0.45rem 0 0;
  padding: 0.95rem 1.15rem;
  max-width: 560px;
  min-height: 56px;
  font-size: 0.98rem;
  line-height: 1.55;
  letter-spacing: 0;
  color: var(--hero-foreground, var(--color-text-primary));
  font-weight: 500;
  background: var(--hero-glass-bg, linear-gradient(135deg, rgba(255, 255, 255, 0.54), rgba(255, 255, 255, 0.34)));
  -webkit-backdrop-filter: blur(var(--home-bg-glass-blur, 18px)) saturate(154%);
  backdrop-filter: blur(var(--home-bg-glass-blur, 18px)) saturate(154%);
  border: 1px solid var(--hero-glass-border, rgba(255, 255, 255, 0.18));
  border-radius: clamp(18px, 5vw, 28px);
  text-align: left;
  box-shadow: var(--hero-glass-shadow, 0 12px 28px rgba(61, 47, 40, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.55));
  position: relative;
  overflow: hidden;
  text-shadow: none;
  transform-style: preserve-3d;
  transition: transform 180ms ease, box-shadow 220ms ease, border-color 220ms ease, background-color 220ms ease;
}

.hero__signature:hover {
  transform: translateY(-1px);
  box-shadow: 
    0 16px 36px rgba(61, 47, 40, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.64);
  border-color: rgba(var(--color-primary-rgb), 0.24);
}

.hero__signature::before {
  display: none;
}

.hero__signature:hover::before {
  left: 100%;
}

.hero__signature::after {
  display: none;
}

.hero__signature:hover::after {
  opacity: 1;
}

.hero__signature-mark {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  background:
    linear-gradient(135deg, rgba(245, 158, 66, 0.96) 0%, rgba(255, 138, 128, 0.88) 100%);
  color: white;
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 
    0 8px 20px rgba(245, 158, 66, 0.24),
    inset 0 1px 0 rgba(255, 255, 255, 0.38);
  position: relative;
  cursor: pointer;
  transition: transform 0.15s var(--ease-spring), box-shadow 220ms ease;
  transform-style: preserve-3d;
}

.hero__signature-mark :deep(svg) {
  width: 22px;
  height: 22px;
  stroke-width: 1.6;
}

/* 图标脉冲动画 */
@keyframes icon-pulse {
  0%, 100% {
    box-shadow: 
      0 4px 20px rgba(245, 158, 66, 0.5),
      0 2px 8px rgba(255, 138, 128, 0.3),
      inset 0 2px 4px rgba(255, 255, 255, 0.4),
      inset 0 -2px 4px rgba(0, 0, 0, 0.1);
  }
  50% {
    box-shadow: 
      0 6px 28px rgba(245, 158, 66, 0.7),
      0 3px 12px rgba(255, 138, 128, 0.5),
      inset 0 2px 4px rgba(255, 255, 255, 0.5),
      inset 0 -2px 4px rgba(0, 0, 0, 0.15);
  }
}

/* 图标外圈光晕（悬停时旋转） */
.hero__signature-mark::before {
  content: '';
  position: absolute;
  inset: -5px;
  border-radius: 50%;
  background: rgba(var(--color-primary-rgb), 0.16);
  opacity: 0;
  filter: blur(8px);
  transition: opacity 220ms ease;
  z-index: -1;
}

/* 图标呼吸光环动画 */
@keyframes icon-glow-breath {
  0%, 100% {
    inset: -8px;
    opacity: 0.3;
  }
  50% {
    inset: -12px;
    opacity: 0.6;
  }
}

/* 图标内圈高光 */
.hero__signature-mark::after {
  content: '';
  position: absolute;
  top: 7px;
  left: 9px;
  width: 14px;
  height: 8px;
  background: rgba(255, 255, 255, 0.48);
  border-radius: 50%;
  filter: blur(5px);
  transform: rotate(-45deg);
}

.hero__signature:hover .hero__signature-mark {
  transform: scale(1.03);
  box-shadow: 
    0 10px 24px rgba(245, 158, 66, 0.30),
    inset 0 1px 0 rgba(255, 255, 255, 0.42);
  animation: none;
}

.hero__signature:hover .hero__signature-mark::before {
  opacity: 1 !important;
  animation: none;
}

/* 光晕旋转动画 */
@keyframes glow-rotate {
  0% {
    transform: rotate(0deg);
    filter: blur(10px) hue-rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
    filter: blur(10px) hue-rotate(360deg);
  }
}

/* 图标点击涟漪效果 */
.icon-ripple {
  position: absolute;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.6);
  width: 10px;
  height: 10px;
  transform: translate(-50%, -50%) scale(0);
  animation: ripple-expand 0.6s ease-out forwards;
  pointer-events: none;
  z-index: 10;
}

@keyframes ripple-expand {
  0% {
    transform: translate(-50%, -50%) scale(0);
    opacity: 1;
  }
  100% {
    transform: translate(-50%, -50%) scale(8);
    opacity: 0;
  }
}

.hero__signature-text {
  position: relative;
  display: inline-block;
  flex: 1;
  color: rgba(44, 62, 80, 0.95);
  font-weight: 500;
}

.hero__signature-text::after {
  content: '|';
  position: absolute;
  right: -8px;
  color: #f59e42;
  animation: typing-cursor 1s step-end infinite;
  font-weight: 300;
  opacity: 1;
  transition: opacity 0.3s ease;
}

/* 添加类来隐藏光标 */
.hero__signature-text.typing-complete::after {
  opacity: 0;
  animation: none;
}

@keyframes typing-cursor {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

/* === 底部无限滚动技术栈磁带 === */
.hero-marquee {
  position: absolute;
  bottom: 4vh;
  left: 0;
  width: 100vw;
  overflow: hidden;
  transform: rotate(-2deg);
  pointer-events: none;
  z-index: 0;
  opacity: 0.5;
  transition: opacity 0.6s ease;
}

/* 离开第一轨道后渐变浮现至全透明度 */
.hero-marquee--active {
  opacity: 1;
}

.marquee-track {
  display: flex;
  width: max-content;
  animation: scroll-left 30s linear infinite;
}

.marquee-track span {
  font-size: 3rem;
  font-family: 'JetBrains Mono', monospace;
  font-weight: 900;
  color: transparent;
  -webkit-text-stroke: 1px rgba(255, 255, 255, 0.12);
  white-space: nowrap;
  padding-right: 2rem;
  line-height: 1.2;
}

@keyframes scroll-left {
  0% { transform: translateX(0); }
  100% { transform: translateX(-50%); }
}

/* 移动端跑马灯缩小 */
@media (max-width: 768px) {
  .hero-marquee {
    bottom: 2vh;
    transform: rotate(-2deg) scale(0.6);
    transform-origin: left center;
  }

  .marquee-track span {
    font-size: 2.5rem;
  }
}

/* 深色模式描边增亮 */
:global([data-theme="dark"] .marquee-track span) {
  -webkit-text-stroke: 1px rgba(255, 255, 255, 0.18);
}

/* 响应式 */
@media (max-width: 768px) {
  /* 移动端跑马灯：改为极细纹理条 */
  .hero-marquee {
    bottom: 0;
    transform: rotate(-2deg) scale(0.35);
    transform-origin: left bottom;
    opacity: 0.08;
    pointer-events: none;
    z-index: 0;
  }

  .marquee-track {
    animation-duration: 45s;
  }

  .marquee-track span {
    font-size: 2rem;
    -webkit-text-stroke: 0.5px rgba(255, 255, 255, 0.06);
  }

  /* 移动端 Hero Wrapper：垂直排列 hero + steam */
  .hero-wrapper {
    flex-direction: column;
    justify-content: center;
    gap: 0;
    padding: 0;
  }


  /* 移动端 Hero：用一块轻量玻璃面承载信息，和标题形成稳定的视觉分组。 */
  .hero {
    width: min(100%, 390px) !important;
    min-height: clamp(400px, 50dvh, 460px) !important;
    max-height: calc(100dvh - 128px) !important;
    margin: 0 auto !important;
    padding: 1.75rem 1.25rem !important;
    border-radius: 28px !important;
    border: 1px solid rgba(255, 255, 255, 0.44) !important;
    background:
      linear-gradient(150deg, rgba(255, 255, 255, 0.34), transparent 46%),
      var(--home-liquid-surface) !important;
    backdrop-filter: blur(16px) saturate(145%) !important;
    -webkit-backdrop-filter: blur(16px) saturate(145%) !important;
    box-shadow:
      0 18px 46px rgba(78, 51, 31, 0.11),
      inset 0 1px 0 rgba(255, 255, 255, 0.68) !important;
    display: flex !important;
    flex-direction: column !important;
    align-items: center !important;
    justify-content: center !important;
    overflow: hidden !important;
    gap: 0 !important;
    flex-shrink: 0 !important;
  }

  .hero::before,
  .hero::after {
    opacity: 0.32;
  }

  /* 移动端强制签名可见（覆盖入场动画的 opacity: 0） */
  .hero__signature {
    display: flex !important;
    visibility: visible !important;
    opacity: 1 !important;
    animation: none !important;
  }

  /* hero--revealed 动画也不需要 */
  .hero--revealed .hero__signature {
    animation: none !important;
  }

  .hero__content {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.9rem;
    padding-top: 0;
    width: 100%;
  }

  /* 隐藏 badge（节省空间） */
  .hero__badge {
    display: none;
  }

  /* 标题：单行显示，适当大小 */
  .hero__welcome {
    font-size: 2rem !important;
    animation: none !important;
    background: none !important;
    -webkit-text-fill-color: initial !important;
    color: #f59e42 !important;
    line-height: 1.3 !important;
    word-break: keep-all !important;
    overflow-wrap: normal !important;
    perspective: none !important;
    transform: none !important;
    filter: drop-shadow(0 10px 22px rgba(61, 47, 40, 0.12));
    margin: 0;
    max-width: 100%;
    min-height: 2.5rem;
    white-space: normal;
    text-align: center;
  }

  .hero__subtitle {
    font-size: 1rem !important;
    line-height: 1.5 !important;
    margin: 0;
    color: var(--color-text-secondary);
    text-align: center;
    max-width: 290px;
  }

  .hero__welcome-text {
    background: linear-gradient(100deg, #f59e42 0%, #ffb3a7 48%, #ce93d8 100%) !important;
    background-size: 280% 100% !important;
    animation: hero-title-flow 13s linear infinite !important;
    -webkit-background-clip: text !important;
    -webkit-text-fill-color: transparent !important;
    background-clip: text !important;
  }
  
  /* 移动端禁用字符悬浮动画 */
  .hero__welcome-text .char {
    animation: none !important;
  }
  
  /* 移动端简化签名文字光标 */
  .hero__signature-text::after {
    display: none;
  }
  
  .hero__subtitle::before,
  .hero__subtitle::after {
    display: none;
  }

  .hero__signature {
    display: flex !important;
    visibility: visible !important;
    opacity: 1 !important;
    padding: 0.8rem 1rem;
    font-size: 0.9rem;
    margin-top: 0;
    width: min(100%, 310px);
    max-width: 310px;
    gap: 0.7rem;
    border-radius: 22px;
    -webkit-backdrop-filter: blur(var(--home-bg-glass-blur, 18px)) saturate(150%);
    backdrop-filter: blur(var(--home-bg-glass-blur, 18px)) saturate(150%);
    box-shadow: 
      0 10px 24px rgba(61, 47, 40, 0.10),
      inset 0 1px 0 rgba(255, 255, 255, 0.52);
  }

  .hero__signature-mark {
    width: 36px;
    height: 36px;
    animation: none;
  }

  .hero__signature-text {
    display: block !important;
    opacity: 1 !important;
  }

  .floating-shape {
    opacity: 0.08;
  }

  .hero__glow {
    opacity: 0.25;
  }
}

@media (max-width: 480px) {
  .hero__welcome {
    font-size: 1.7rem !important;
    white-space: nowrap;
  }

  .hero__signature {
    padding: 0.7rem 0.85rem !important;
    font-size: 0.85rem !important;
    gap: 0.6rem;
  }

  .hero__signature-mark {
    width: 32px;
    height: 32px;
  }

  .hero__subtitle {
    font-size: 0.9rem !important;
  }
}

@media (max-width: 380px) {
  .hero {
    min-height: clamp(388px, 50dvh, 430px) !important;
    padding-inline: 1rem !important;
  }

  .hero__content {
    gap: 0.75rem;
  }

  .hero__greeting-text {
    max-width: 230px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

/* ============ 深色模式优化 ============ */
:global([data-theme="dark"] .hero){
  background:
    linear-gradient(135deg, rgba(36, 31, 26, 0.70), rgba(22, 19, 16, 0.52) 58%, rgba(46, 35, 28, 0.42)),
    linear-gradient(150deg, rgba(255, 179, 105, 0.13) 0%, rgba(225, 190, 231, 0.10) 34%, transparent 58%);
  border-color: rgba(255, 244, 230, 0.13);
  box-shadow:
    0 30px 80px rgba(0, 0, 0, 0.36),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

:global([data-theme="dark"] .hero::before){
  background:
    linear-gradient(135deg, rgba(255, 179, 105, 0.16), rgba(255, 255, 255, 0.02) 72%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.06), transparent);
  opacity: 0.62;
}

:global([data-theme="dark"] .hero::after){
  opacity: 0.18;
}

:global([data-theme="dark"] .hero__welcome){
  /* 移除父级渐变，避免冲突 */
  background: none;
  -webkit-text-fill-color: initial;
  color: #ffb369;
}

:global([data-theme="dark"] .hero__welcome-text){
  background: linear-gradient(100deg, #fff3df 0%, #ffcf9c 24%, #ff9f7e 48%, #e1bee7 68%, #fff3df 100%);
  background-size: 260% 100%;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  animation: hero-title-flow 13s linear infinite;
}

:global([data-theme="dark"] .hero__subtitle){
  color: #ffffff;
  text-shadow: 0 2px 4px rgba(0,0,0,0.6);
  font-weight: 500;
}

:global([data-theme="dark"] .hero__signature){
  background: linear-gradient(135deg, 
    rgba(36, 31, 26, 0.85), 
    rgba(46, 40, 34, 0.82));
  border-color: rgba(255, 179, 105, 0.3);
  box-shadow: 
    0 8px 32px rgba(0, 0, 0, 0.4),
    0 2px 8px rgba(0, 0, 0, 0.2),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

:global([data-theme="dark"] .hero__signature:hover){
  border-color: rgba(255, 179, 105, 0.5);
  box-shadow: 
    0 12px 48px rgba(255, 179, 105, 0.25),
    0 4px 12px rgba(0, 0, 0, 0.3),
    0 0 0 1px rgba(255, 179, 105, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

:global([data-theme="dark"] .hero__signature-mark){
  background: linear-gradient(135deg, #ffb369 0%, #ffb3a7 50%, #e1bee7 100%);
}

:global([data-theme="dark"] .hero__signature-text){
  color: #ffffff;
  text-shadow: 0 1px 2px rgba(0,0,0,0.5);
}

:global([data-theme="dark"] .hero__badge){
  background: linear-gradient(135deg, 
    rgba(255, 179, 105, 0.18), 
    rgba(255, 179, 167, 0.15));
  border-color: rgba(255, 179, 105, 0.3);
  color: #ffffff;
  text-shadow: 0 1px 2px rgba(0,0,0,0.5);
}

:global([data-theme="dark"] .hero__badge:hover){
  background: linear-gradient(135deg, 
    rgba(255, 179, 105, 0.25), 
    rgba(255, 179, 167, 0.22));
  border-color: rgba(255, 179, 105, 0.45);
  box-shadow: 0 4px 16px rgba(255, 179, 105, 0.2);
  color: #ffffff;
}

/* ===== Hero 阶梯入场动画 ===== */
.hero__badge,
.hero__welcome,
.hero__subtitle,
.hero__signature {
  opacity: 0;
  will-change: opacity, transform;
}

.hero--revealed .hero__badge {
  --stagger-distance: 12px;
  animation: hero-in 0.45s var(--ease-out-expo) 0.00s both;
}
.hero--revealed .hero__welcome {
  --stagger-distance: 20px;
  animation: hero-in 0.60s var(--ease-out-expo) 0.08s both;
}
.hero--revealed .hero__subtitle {
  --stagger-distance: 16px;
  animation: hero-in 0.55s var(--ease-out-expo) 0.18s both;
}
.hero--revealed .hero__signature {
  --stagger-distance: 14px;
  animation: hero-in 0.50s var(--ease-out-expo) 0.30s both;
}
@keyframes hero-in {
  from {
    opacity: 0;
    transform: translateY(var(--stagger-distance, 16px));
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .hero--revealed .hero__badge,
  .hero--revealed .hero__welcome,
  .hero--revealed .hero__subtitle,
  .hero--revealed .hero__signature {
    animation-duration: 0.01ms !important;
  }
}

/* V2: open editorial hero; the ambient scene provides the surface. */
.hero { width: min(980px, calc(100% - 64px)); max-width: none; max-height: none; padding: clamp(1rem, 4vw, 3rem) 0; overflow: visible; border: 0; border-radius: 0; background: transparent; box-shadow: none; -webkit-backdrop-filter: none; backdrop-filter: none; }
.hero::before, .hero::after { display: none; }
.hero__content { align-items: flex-start; max-width: 820px; gap: clamp(.85rem, 2vh, 1.4rem); padding-left: clamp(0rem, 4vw, 3rem); text-align: left; }
.hero__badge { background: transparent; border: 0; border-bottom: 1px solid var(--home-liquid-border, var(--border-glass)); border-radius: 0; padding: 0 0 9px; box-shadow: none; color: var(--text-muted); }
.hero__greeting { margin-top: 1.4rem; }
.hero__welcome { font-family: var(--font-family-display-serif); font-size: clamp(4rem, 10vw, 8.5rem); font-weight: 500; letter-spacing: -.045em; line-height: .92; color: var(--text-main); filter: none; }
.hero__welcome-text { color: var(--text-main); }
.hero__subtitle { max-width: 42ch; margin: 0; color: var(--text-muted); font-size: clamp(.95rem, 1.4vw, 1.15rem); line-height: 1.75; }
.hero__signature { align-self: flex-start; margin-top: .8rem; padding-top: 12px; border-top: 1px solid var(--home-liquid-border, var(--border-glass)); color: var(--color-primary); }
.hero-marquee { opacity: .36; }
@media (max-width: 768px) { .hero { width: calc(100% - 36px); padding: 0; }.hero__content { padding-left: 0; }.hero__welcome { font-size: clamp(3.6rem, 17vw, 6rem); }.hero__subtitle { font-size: .9rem; }.hero-marquee { display: none; } }

:global([data-theme="dark"] .hero__glow){
  background: radial-gradient(circle, rgba(255, 179, 105, 0.12), transparent 70%);
}

:global([data-theme="dark"] .floating-shape){
  background: linear-gradient(135deg, 
    rgba(255, 179, 105, 0.05), 
    rgba(225, 190, 231, 0.05));
  border-color: rgba(255, 179, 105, 0.1);
}

:global([data-theme="dark"] .hero__badge) {
  background: linear-gradient(135deg, rgba(255, 179, 105, 0.18), rgba(255, 179, 167, 0.14)) !important;
  border-color: rgba(255, 179, 105, 0.34) !important;
  color: #fff4e6 !important;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.55) !important;
}

:global([data-theme="dark"] .hero__subtitle) {
  color: #fff8f0 !important;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.55) !important;
}

:global([data-theme="dark"] .hero__signature) {
  background: linear-gradient(135deg, rgba(36, 31, 26, 0.88), rgba(46, 40, 34, 0.8)) !important;
  border-color: rgba(255, 179, 105, 0.32) !important;
  box-shadow:
    0 12px 36px rgba(0, 0, 0, 0.42),
    inset 0 1px 0 rgba(255, 255, 255, 0.08) !important;
}

:global([data-theme="dark"] .hero__signature-text) {
  color: #fff8f0 !important;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.55) !important;
}

:global([data-theme="dark"] .hero),
:global(.dark-theme .hero) {
  background:
    linear-gradient(135deg, rgba(78, 68, 58, 0.58), rgba(43, 36, 30, 0.48) 58%, rgba(82, 58, 48, 0.42)),
    linear-gradient(150deg, rgba(255, 179, 105, 0.24) 0%, rgba(225, 190, 231, 0.16) 34%, transparent 58%) !important;
  border-color: rgba(255, 244, 230, 0.24) !important;
}

@media (max-width: 768px) {
  :global([data-theme="dark"] .hero),
  :global(.dark-theme .hero) {
    background:
      linear-gradient(150deg, rgba(255, 255, 255, 0.08), transparent 46%),
      var(--home-liquid-surface) !important;
    border-color: rgba(255, 231, 207, 0.16) !important;
    box-shadow:
      0 20px 48px rgba(0, 0, 0, 0.3),
      inset 0 1px 0 rgba(255, 255, 255, 0.09) !important;
  }
}

:global([data-theme="dark"] .hero__welcome-text),
:global(.dark-theme .hero__welcome-text) {
  background: none !important;
  -webkit-background-clip: initial !important;
  -webkit-text-fill-color: #fff8ee !important;
  background-clip: initial !important;
  color: #fff8ee !important;
  animation: hero-title-color-flow 11s linear infinite !important;
  filter: drop-shadow(0 12px 26px rgba(0, 0, 0, 0.36));
  text-shadow:
    0 0 1px rgba(255, 248, 238, 0.92),
    0 12px 32px rgba(255, 179, 105, 0.34) !important;
}

:global([data-theme="dark"] .hero__subtitle),
:global(.dark-theme .hero__subtitle),
:global([data-theme="dark"] .hero__signature-text),
:global(.dark-theme .hero__signature-text) {
  color: #fff8f0 !important;
  -webkit-text-fill-color: #fff8f0 !important;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.58) !important;
}

:global([data-theme="dark"] .hero__signature),
:global(.dark-theme .hero__signature) {
  background: linear-gradient(135deg, rgba(34, 29, 25, 0.70), rgba(54, 43, 35, 0.50)) !important;
  border-color: rgba(255, 208, 163, 0.24) !important;
  box-shadow:
    0 16px 42px rgba(0, 0, 0, 0.34),
    inset 0 1px 0 rgba(255, 255, 255, 0.10) !important;
}

:global([data-theme="dark"] .hero__badge),
:global(.dark-theme .hero__badge) {
  background: rgba(255, 244, 230, 0.12) !important;
  border-color: rgba(255, 208, 163, 0.22) !important;
  color: #fff8f0 !important;
  -webkit-text-fill-color: #fff8f0 !important;
}

@keyframes hero-title-color-flow {
  0%, 100% {
    color: #fff8ee;
    -webkit-text-fill-color: #fff8ee;
  }
  34% {
    color: #ffd0a3;
    -webkit-text-fill-color: #ffd0a3;
  }
  68% {
    color: #e9c2ff;
    -webkit-text-fill-color: #e9c2ff;
  }
}

/* Keep open hero treatment authoritative in both themes. */
.hero { border: 0 !important; background: transparent !important; box-shadow: none !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }
.hero::before, .hero::after { display: none !important; }
.hero__badge { background: transparent !important; border: 0 !important; border-bottom: 1px solid var(--home-liquid-border, var(--border-glass)) !important; color: var(--text-muted) !important; box-shadow: none !important; }
.hero__signature { background: transparent !important; box-shadow: none !important; border-radius: 0 !important; }

/* 首页首轨：标题与签名形成左右两段叙事，内容直接落在环境光里。 */
.hero__content {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(220px, 0.42fr);
  align-items: end;
  width: 100%;
  max-width: 980px;
  gap: clamp(28px, 7vw, 84px);
  padding: 0;
  text-align: left;
}

.hero-main {
  display: flex;
  flex-direction: column;
  align-self: center;
  min-width: 0;
}

.hero__badge {
  align-self: flex-start;
}

.hero__greeting {
  margin-top: 1.4rem;
}

.hero__welcome {
  max-width: 680px;
  margin-top: clamp(1.25rem, 3vw, 2rem);
  font-size: clamp(3.25rem, 4.55vw, 4.5rem);
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 1.02;
}

.hero__subtitle {
  max-width: 42ch;
  margin-top: clamp(3.4rem, 6.5vh, 4.75rem);
  font-size: clamp(1rem, 1.3vw, 1.2rem);
  font-weight: 400;
  line-height: 1.7;
}

.hero-side {
  align-self: end;
  min-height: 176px;
  padding: 18px 0 10px 24px;
  border-left: 1px solid var(--home-liquid-border, var(--border-glass));
}

.hero-side__label,
.hero-side__hint {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-muted);
  font: 600 0.76rem/1.2 var(--font-family-mono);
  letter-spacing: 0.12em;
}

.hero-side__label {
  color: var(--color-primary);
}

.hero-side__hint {
  margin-top: 30px;
  color: var(--text-dim);
}

.hero-side__hint i {
  display: block;
  width: 38px;
  height: 1px;
  background: linear-gradient(90deg, var(--color-primary), transparent);
}

@media (max-width: 768px) {
  .hero__content {
    grid-template-columns: 1fr;
    gap: 26px;
  }

  .hero-main { align-items: center; width: 100%; }
  .hero__badge { align-self: center; }
  .hero__welcome { margin-top: 0; font-size: 2rem; font-weight: 500; letter-spacing: 0; line-height: 1.3; }
  .hero__subtitle { margin-top: 0; font-size: .9rem; font-weight: 400; line-height: 1.5; }

  .hero-side {
    min-height: 0;
    padding: 18px 0 0;
    border-top: 1px solid var(--home-liquid-border, var(--border-glass));
    border-left: 0;
  }

  .hero-side__hint {
    margin-top: 18px;
  }
}

</style>
