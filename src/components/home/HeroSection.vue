<script setup lang="ts">
import PoemLead from '../common/PoemLead.vue';
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { Feather, Sparkles } from '@lucide/vue';
import { useRouter } from 'vue-router';
import AppIcon from '../common/AppIcon.vue';
import { useThemeStore } from '../../stores/theme';
import { useMotionLifecycle } from '../../composables/useMotionLifecycle';
import { useViewTransition } from '../../composables/useViewTransition';
import { useMagnetic } from '../../composables/useMagnetic';
import { getExternalLinkAttrs } from '../../utils/contactLinks';
import type { ContactLink } from '../../types/models';

const themeStore = useThemeStore();
const motionLifecycle = useMotionLifecycle();
motionLifecycle.start();
const router = useRouter();
const { navigateWithTransition } = useViewTransition(router);
const magnetic = useMagnetic({ strength: 0.32, maxPull: 6 });

interface Props {
  title: string;
  subtitle: string;
  signatures?: string[];
  isTransitioning?: boolean;
  isOnFirstTrack?: boolean;
  introActive?: boolean;
  motionActive?: boolean;
  /** 社交链接（来自 profile.contacts），展示在右侧签名卡下方 */
  contacts?: ContactLink[];
}

const props = withDefaults(defineProps<Props>(), {
  introActive: false,
  contacts: () => [],
});


/** 站题诗行导语（自创句式，收束「翎巡」身份） */

function goTo(path: string) {
  void navigateWithTransition(path);
}

const heroRef = ref<HTMLElement | null>(null);
const currentSignatureIndex = ref(0);

/** 首次会话切轨引导：看过一次切轨后写入 localStorage，之后不再弹中文微文案。 */
const TRACK_HINT_KEY = 'track_switch_hint_seen';
const showFirstTrackHint = ref(false);

function markTrackHintSeen() {
  if (!showFirstTrackHint.value) return;
  showFirstTrackHint.value = false;
  try {
    localStorage.setItem(TRACK_HINT_KEY, '1');
  } catch { /* 无痕模式等：下次仍可提示 */ }
}

onMounted(() => {
  try {
    showFirstTrackHint.value = !localStorage.getItem(TRACK_HINT_KEY);
  } catch {
    showFirstTrackHint.value = true;
  }
  // 深链/hash 直达非首轨时不提示
  if (showFirstTrackHint.value && props.isOnFirstTrack === false) {
    markTrackHintSeen();
  }
});

watch(
  () => props.isOnFirstTrack,
  (onFirst) => {
    if (onFirst === false) markTrackHintSeen();
  },
);

const signatureList = computed(() => props.signatures ?? []);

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

// 签名自动轮换：每 6s 推进到下一条并重放打字动画。
// 历史 bug：轮换 interval 在重构中丢失，签名永远停在第一条。
function startSignatureRotation() {
  if (signatureList.value.length <= 1 || signatureTicker !== undefined) return;
  signatureTicker = window.setInterval(() => {
    if (document.hidden) return;
    currentSignatureIndex.value += 1;
    const el = heroRef.value?.querySelector('.hero__signature-text') as HTMLElement | null;
    if (!el) return;
    const text = currentSignature.value;
    if (motionLifecycle.reducedMotion.value) {
      // reduced-motion：无打字动画，直接换字
      el.textContent = text;
      el.classList.add('typing-complete');
      return;
    }
    el.classList.remove('typing-complete');
    void typeText(el, text, 25).then(() => {
      el.classList.add('typing-complete');
    });
  }, 6000);
}

function startSignatureAnimation() {
  if (signatureAnimationStarted || !heroRef.value) return;
  const signatureElement = heroRef.value.querySelector('.hero__signature') as HTMLElement | null;
  const signatureTextElement = heroRef.value.querySelector('.hero__signature-text') as HTMLElement | null;
  if (!signatureElement || !signatureTextElement) return;

  signatureAnimationStarted = true;
  const originalText = currentSignature.value;
  if (prefersReducedMotion() || isMobileViewport() || motionLifecycle.reducedMotion.value || !motionLifecycle.documentVisible.value) {
    signatureElement.style.opacity = '1';
    signatureElement.style.transform = '';
    signatureTextElement.textContent = originalText;
    signatureTextElement.classList.add('typing-complete');
    startSignatureRotation();
    return;
  }

  signatureTextElement.textContent = '';
  signatureStartTimer = window.setTimeout(async () => {
    signatureStartTimer = undefined;
    await typeText(signatureTextElement, originalText, 25);
    if (heroRef.value) signatureTextElement.classList.add('typing-complete');
    startSignatureRotation();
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
      <div class="hero__content">
        <div class="hero-main">
          <a href="/admin-guanli/login" class="hero__badge" data-stagger title="进入管理后台">
            <Sparkles :size="16" />
            <span>欢迎来到</span>
          </a>

          <p class="hero__greeting" data-stagger>
            <span class="hero__greeting-kaomoji">{{ greeting.kaomoji }}</span>
            <span class="hero__greeting-text">{{ greeting.text }}</span>
          </p>

          <div class="hero__welcome" data-flip-target aria-hidden="true">
            <span class="hero__welcome-text" v-html="mobileTitleHtml"></span>
            <span class="hero__welcome-cursor"></span>
          </div>

          <p class="hero__subtitle" data-stagger>{{ props.subtitle }}</p>
          <div class="hero__poem" data-stagger>
            <PoemLead text="巡尽沧海一轻翎" variant="hero" :active="props.motionActive !== false" />
          </div>

          <nav class="hero__quicknav" data-stagger aria-label="快捷入口">
            <a
              href="/blog"
              class="hero__quicknav-chip"
              @click.prevent="goTo('/blog')"
              @pointermove="(e) => magnetic.track(e, e.currentTarget as HTMLElement)"
              @pointerleave="(e) => magnetic.reset(e.currentTarget as HTMLElement)"
            >
              <span class="hero__quicknav-arrow" aria-hidden="true">→</span>
              <span>读博客</span>
            </a>
            <a
              href="/timeline"
              class="hero__quicknav-chip"
              @click.prevent="goTo('/timeline')"
              @pointermove="(e) => magnetic.track(e, e.currentTarget as HTMLElement)"
              @pointerleave="(e) => magnetic.reset(e.currentTarget as HTMLElement)"
            >
              <span class="hero__quicknav-arrow" aria-hidden="true">→</span>
              <span>逛编年史</span>
            </a>
          </nav>
        </div>

        <aside class="hero-side" aria-label="首页引导">
          <span class="hero-side__label">PERSONAL SPACE</span>
          <div v-if="signatureList.length > 0" class="hero__signature" data-stagger>
            <span class="hero__signature-eyebrow">
              <span class="hero__signature-mark" aria-hidden="true">
                <Feather :size="13" :stroke-width="1.8" />
              </span>
              <span class="hero__signature-index">MANIFESTO · {{ String(currentSignatureIndex % signatureList.length + 1).padStart(2, '0') }}/{{ String(signatureList.length).padStart(2, '0') }}</span>
            </span>
            <!-- 非受控元素：文本由 typeText 逐字写入，避免 Vue 重渲染打断打字动画 -->
            <span class="hero__signature-text"></span>
            <span class="hero__signature-dots" aria-hidden="true">
              <i v-for="(sig, sigIndex) in signatureList" :key="sig" :class="{ 'is-active': sigIndex === currentSignatureIndex % signatureList.length }"></i>
            </span>
          </div>
          <nav v-if="contacts.length > 0" class="hero__contacts" data-stagger aria-label="社交链接">
            <a
              v-for="contact in contacts"
              :key="`${contact.label}-${contact.url}`"
              class="hero__contact"
              :href="contact.url || undefined"
              :title="contact.label"
              v-bind="getExternalLinkAttrs(contact.url)"
            >
              <AppIcon :name="contact.icon" :size="15" aria-hidden="true" />
            </a>
          </nav>
          <span
            class="hero-side__hint"
            :class="{ 'hero-side__hint--first': showFirstTrackHint }"
            data-stagger
          >
            <i aria-hidden="true"></i>
            {{ showFirstTrackHint ? '滚动 / 滑动 · 切换轨道' : 'SCROLL TO PLUCK' }}
          </span>
        </aside>
      </div>
    </section>

    <!-- 底部贴边签名磁带：主题感知描边，跟随开屏常驻 -->
    <div class="hero-marquee" aria-hidden="true">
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
  /* 不写 height:100%——父容器高度来自 min-height，百分比无法解析，
     会把 align-self:stretch 打回 flex-start。靠 stretch 撑满后，
     内部 flex 再把 hero 内容垂直居中。 */
  align-self: stretch;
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
  border: 1px solid transparent;
  border-radius: clamp(20px, 3vw, 36px);
  background:
    linear-gradient(150deg, rgba(var(--color-mint-rgb), 0.09) 0%, transparent 54%) padding-box,
    var(--home-liquid-surface) padding-box,
    var(--home-liquid-rim) border-box;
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

/* 背景装饰与浮动形状已移除：它们长期 display:none 却仍驱动 4 个无限
   float-morph 动画（transform+blur），是空闲期样式/合成开销的死重。
   视觉氛围由滚动联动的 aurora 分区光场统一承担。 */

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
  /* 三级色（冷场景 #70787f）再叠加 0.8 透明度，压在 #d5dae0 主页底色上
     实测只有约 2.4:1。透明度去掉，三级色本身已足够低调。 */
  color: var(--color-text-tertiary);
  letter-spacing: var(--letter-spacing-wide);
  margin: 0;
}

.hero__greeting-kaomoji {
  font-size: var(--font-size-base);
  line-height: 1;
}

.hero__greeting-text {
  /* 不叠加不透明度：底色已是次级色，再乘 0.85 会掉到 4.5:1 之下 */
  opacity: 1;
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
  color: var(--color-primary); /* 回退颜色 */
  position: relative;
  display: inline-block;
  filter: drop-shadow(0 14px 28px rgba(24, 30, 38, 0.12));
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
    #16181d 0%,
    #39424e 18%,
    #47586b 34%,
    #66798c 48%,
    #55677a 62%,
    #2c333c 78%,
    #16181d 100%
  );
  background-size: 320% 100%;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  color: transparent;
  /* 该元素 aria-hidden 且 title 为空（0×0），实际标题由 HomeView 飞行标题承担。
     彻底关闭渐变流动动画——空元素上跑 background-position 动画只会逐帧
     触发样式重算，是空闲期主线程开销大头。 */
  animation: none;
}

/* 移除旧的扫描线效果 */
.hero__welcome::before,
.hero__welcome::after {
  display: none;
}

.hero__welcome:hover {
  filter: drop-shadow(0 16px 34px rgba(24, 30, 38, 0.16));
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
  background: var(--color-primary);
  margin-left: 0.1em;
  /* display:none 元素仍会在时间轴上推进无限动画，纯浪费——移除 */
  animation: none;
  vertical-align: middle;
}

@keyframes cursor-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

.hero__poem {
  margin: 10px 0 0;
  font-family: var(--font-family-display-serif);
  font-size: clamp(1.05rem, 1.6vw, 1.35rem);
  letter-spacing: 0.28em;
  color: var(--text-muted);
  line-height: 1.4;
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
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  margin: 0.45rem 0 0;
  padding: 0.9rem 0 0.25rem;
  max-width: 560px;
  font-size: 0.98rem;
  line-height: 1.55;
  letter-spacing: 0;
  color: var(--hero-foreground, var(--color-text-primary));
  font-weight: 500;
  text-align: left;
  position: relative;
  text-shadow: none;
  transition: transform 180ms ease;
}

.hero__signature:hover {
  transform: translateY(-1px);
}

/* 眉线：羽标 + MANIFESTO 轮换索引 */
.hero__signature-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.hero__signature-index {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.22em;
  color: var(--color-primary);
}

/* 轮换进度点 */
.hero__signature-dots {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 2px;
}

.hero__signature-dots i {
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: var(--border-glass);
  transition: width 0.32s var(--ease-standard), background-color 0.32s var(--ease-standard);
}

.hero__signature-dots i.is-active {
  width: 16px;
  background: var(--color-primary);
}

/* 快捷导航芯片：副标题下方的功能性出口 */
.hero__quicknav {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 0.4rem;
  flex-wrap: wrap;
}

.hero__quicknav-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 15px;
  border: 1px solid var(--home-liquid-border, var(--border-glass));
  border-radius: 999px;
  color: var(--text-main);
  font-size: 0.84rem;
  font-weight: 500;
  text-decoration: none;
  background: transparent;
  scale: 1;
  translate: var(--mag-x, 0) var(--mag-y, 0);
  transition:
    border-color 0.22s ease,
    background-color 0.22s ease,
    transform 0.18s var(--ease-spring),
    scale var(--press-out) var(--ease-spring),
    translate var(--magnetic-return, 0.32s) var(--ease-spring);
}

.hero__quicknav-arrow {
  color: var(--color-primary);
  font-family: 'JetBrains Mono', monospace;
  transition: transform 0.22s var(--ease-spring);
}

.hero__quicknav-chip:hover {
  border-color: color-mix(in srgb, var(--color-primary) 55%, var(--home-liquid-border, var(--border-glass)));
  background: color-mix(in srgb, var(--color-primary) 8%, transparent);
  transform: translateY(-1px);
}

.hero__quicknav-chip:hover .hero__quicknav-arrow {
  transform: translateX(3px);
}

.hero__quicknav-chip:active {
  scale: var(--press-sink);
  transition-duration: var(--press-in);
  transition-timing-function: var(--ease-standard);
}

/* 社交链接圆钮：签名卡下方一排 */
.hero__contacts {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-top: 2px;
}

.hero__contact {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1px solid var(--home-liquid-border, var(--border-glass));
  color: var(--text-muted);
  scale: 1;
  transition:
    color 0.2s ease,
    border-color 0.2s ease,
    transform 0.18s var(--ease-spring),
    scale var(--press-out) var(--ease-spring),
    background-color 0.2s ease;
}

.hero__contact:hover {
  color: var(--color-primary);
  border-color: color-mix(in srgb, var(--color-primary) 55%, var(--home-liquid-border, var(--border-glass)));
  background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  transform: translateY(-2px);
}

.hero__contact:active {
  scale: var(--press-sink);
  transition-duration: var(--press-in);
  transition-timing-function: var(--ease-standard);
}

.hero__signature-mark {
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  background:
    linear-gradient(135deg, var(--color-primary) 0%, var(--color-secondary) 100%);
  color: white;
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow:
    0 4px 12px color-mix(in srgb, var(--color-primary) 26%, transparent),
    inset 0 1px 0 rgba(255, 255, 255, 0.4);
  transition: transform 0.18s var(--ease-spring);
}

.hero__signature:hover .hero__signature-mark {
  transform: scale(1.12) rotate(-8deg);
}

.hero__signature-text {
  position: relative;
  display: inline-block;
  font-family: var(--font-family-display-serif);
  font-size: clamp(1.02rem, 1.5vw, 1.16rem);
  font-weight: 600;
  letter-spacing: 0.01em;
  line-height: 1.5;
  color: var(--text-main);
}

.hero__signature-text::after {
  content: '|';
  position: absolute;
  right: -8px;
  color: var(--accent);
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

/* === 底部贴边签名磁带 ===
   描边颜色跟随主题 token（旧实现用白色描边，在浅色主题下完全不可见）；
   贴住视口底边作为欢迎页的"地基"装饰带。 */
.hero-marquee {
  position: absolute;
  /* 旋转补偿：容器带 rotate(-1.6deg)，包围盒左下角会比未旋转时下沉
     (宽/2)·sin(1.6°) ≈ 0.014·宽。旧的 bottom:1.2vh 只按未旋转的盒子留白，
     旋转后左半段字形会越过视口底边被切掉（900/768/1080 三档实测溢出 10–14px）。
     补偿量随宽度同比给，故用 vw 而非固定 px。 */
  bottom: calc(1.2vh + 1.3vw);
  left: -4%;
  width: 108%;
  overflow: hidden;
  transform: rotate(-1.6deg);
  pointer-events: none;
  z-index: 0;
  opacity: 0.62;
}

.marquee-track {
  display: flex;
  width: max-content;
  animation: scroll-left 30s linear infinite;
}

.marquee-track span {
  font-size: 1.9rem;
  font-family: 'JetBrains Mono', monospace;
  font-weight: 800;
  color: transparent;
  -webkit-text-stroke: 1px color-mix(in srgb, var(--text-main) 26%, transparent);
  white-space: nowrap;
  padding-right: 2rem;
  line-height: 1.3;
}

@keyframes scroll-left {
  0% { transform: translateX(0); }
  100% { transform: translateX(-50%); }
}

@media (max-width: 768px) {
  .hero-marquee {
    /* 同上：移动端旋转 -1.2deg，底边同样需要按宽度补偿 */
    bottom: calc(0.5vh + 1.1vw);
    left: -6%;
    width: 112%;
    transform: rotate(-1.2deg);
    opacity: 0.5;
  }

  .marquee-track {
    animation-duration: 40s;
  }

  .marquee-track span {
    font-size: 1.15rem;
    -webkit-text-stroke: 0.7px color-mix(in srgb, var(--text-main) 22%, transparent);
  }
}

/* 响应式 */
@media (max-width: 768px) {
  /* 移动端 Hero Wrapper：垂直排列 hero + steam */
  .hero-wrapper {
    flex-direction: column;
    justify-content: center;
    gap: 0;
    padding: 0;
  }


  /* 开放式首屏由轨道统一留边，避免旧卡片内边距再缩窄一层。 */
  .hero {
    width: 100%;
    min-height: 0;
    max-height: none;
    margin: 0;
    padding: 0;
    overflow: visible;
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
    color: var(--color-primary) !important;
    line-height: 1.3 !important;
    word-break: keep-all !important;
    overflow-wrap: normal !important;
    perspective: none !important;
    transform: none !important;
    filter: drop-shadow(0 10px 22px rgba(24, 30, 38, 0.12));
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
    background: linear-gradient(100deg, #2c333c 0%, #47586b 48%, #66798c 100%) !important;
    background-size: 280% 100% !important;
    animation: none !important;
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
    padding-top: 0.6rem;
    font-size: 0.9rem;
    margin-top: 0;
    width: min(100%, 320px);
    max-width: 320px;
    gap: 0.4rem;
  }

  .hero__signature-text {
    display: block !important;
    opacity: 1 !important;
    font-size: 1rem;
  }
}

@media (max-width: 480px) {
  .hero__welcome {
    font-size: 1.7rem !important;
    white-space: nowrap;
  }

  .hero__signature {
    padding-top: 0.5rem !important;
    font-size: 0.85rem !important;
    gap: 0.4rem;
  }

  .hero__signature-text {
    font-size: 0.95rem;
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
  /* 空元素（aria-hidden + title=''）：关闭动画，见基础规则注释 */
  animation: none;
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
.hero-marquee { opacity: .55; }
@media (max-width: 768px) { .hero { width: calc(100% - 36px); padding: 0; }.hero__content { padding-left: 0; }.hero__welcome { font-size: clamp(3.6rem, 17vw, 6rem); }.hero__subtitle { font-size: .9rem; } }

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
  /* 空元素（aria-hidden + title=''）：关闭动画，见基础规则注释 */
  animation: none !important;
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

/* Keep open hero treatment authoritative in both themes. */
.hero { border: 0 !important; background: transparent !important; box-shadow: none !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }
.hero::before, .hero::after { display: none !important; }
.hero__badge { background: transparent !important; border: 0 !important; border-bottom: 1px solid var(--home-liquid-border, var(--border-glass)) !important; color: var(--text-muted) !important; box-shadow: none !important; }
.hero__signature { background: transparent !important; box-shadow: none !important; border-radius: 0 !important; }

/* 首页首轨：标题与签名形成左右两段叙事，内容直接落在环境光里。 */
.hero__content {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(220px, 0.36fr);
  align-items: end;
  width: 100%;
  max-width: none;
  gap: clamp(32px, 5vw, 64px);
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
  width: 100%;
  max-width: none;
  margin-block: var(--spacing-lg);
  font-size: clamp(3.25rem, 4.55vw, 4.5rem);
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 1.02;
}

.hero__subtitle {
  max-width: 42ch;
  margin-top: 0;
  font-size: clamp(1.05rem, 1.4vw, 1.3rem);
  font-weight: 400;
  line-height: 1.7;
}

.hero-side {
  align-self: end;
  min-height: 176px;
  padding: 0 0 0 var(--spacing-lg);
  border-left: 1px solid var(--home-liquid-border, var(--border-glass));
}

.hero-side__label,
.hero-side__hint {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-muted);
  font: 600 0.84rem/1.2 var(--font-family-mono);
  letter-spacing: 0.12em;
}

.hero-side__label {
  color: var(--color-primary);
}

.hero-side__hint {
  margin-top: 26px;
  color: var(--text-dim);
}

/* 首次会话：更明确的中文切轨引导（切过一次轨后自动收敛回英文细提示） */
.hero-side__hint--first {
  color: var(--color-primary);
  font-family: var(--font-family-ui);
  letter-spacing: 0.06em;
}

.hero-side__hint i {
  display: block;
  width: 38px;
  height: 1px;
  background: linear-gradient(90deg, var(--color-primary), transparent);
}

.hero-side__hint--first i {
  animation: track-hint-pulse 1.8s var(--ease-standard) infinite;
}

@keyframes track-hint-pulse {
  0%, 100% { opacity: 0.45; transform: scaleX(0.72); transform-origin: left center; }
  50% { opacity: 1; transform: scaleX(1); transform-origin: left center; }
}

@media (prefers-reduced-motion: reduce) {
  .hero-side__hint--first i {
    animation: none;
  }
}

@media (max-width: 768px) {
  .hero__content {
    grid-template-columns: 1fr;
    gap: var(--spacing-2xl);
  }

  .hero-main { align-items: flex-start; width: 100%; }
  .hero__badge { align-self: flex-start; }
  .hero__welcome { margin-block: var(--spacing-md); font-weight: 500; letter-spacing: 0; line-height: 1.3; }
  .hero__subtitle { margin-top: 0; font-size: 1rem; font-weight: 400; line-height: 1.5; text-align: left; }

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

.hero {
  width: var(--home-content-width);
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  overflow: visible;
}
.hero-main { gap: 0; }
.hero__poem { margin-block: var(--spacing-sm) var(--spacing-lg); }
.hero__quicknav { margin-top: 0; gap: var(--spacing-sm); }
.hero__quicknav-chip { min-height: 44px; padding: 10px 18px; }
.hero__signature { margin-top: var(--spacing-md); }
.hero__signature-text { min-height: 2.8em; text-wrap: balance; }
.hero__contacts { display: grid; grid-template-columns: repeat(3, 40px); gap: var(--spacing-sm); margin-top: var(--spacing-md); }
.hero__contact { width: 40px; height: 40px; }
/* 空标题槽只参与测量，位移动画由真正的飞行标题承担。 */
.hero--revealed .hero__welcome { animation: none; transform: none; opacity: 1; }
@media (max-width: 768px) {
  .hero { width: 100%; }
  .hero__greeting { margin-top: 0; font-size: 0.8rem; line-height: 1.6; flex-wrap: wrap; gap: var(--spacing-xs); }
  .hero__poem { margin-block: var(--spacing-sm) var(--spacing-md); }
  .hero-side { padding-top: var(--spacing-lg); }
  .hero__contact { width: 44px; height: 44px; }
  .hero__contacts { grid-template-columns: repeat(6, 44px); }
}
@media (max-width: 350px) {
  .hero__contacts { grid-template-columns: repeat(3, 44px); }
}
</style>
