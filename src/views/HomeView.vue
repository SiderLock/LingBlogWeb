<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import Skeleton from 'primevue/skeleton';
import { gsap } from 'gsap';
import { useAppStore } from '../stores/app';
import AppIcon from '../components/common/AppIcon.vue';
import ModernButton from '../components/ui/ModernButton.vue';
import ModernCard from '../components/ui/ModernCard.vue';
import SplashScreen from '../components/home/SplashScreen.vue';
import SiteTopBar from '../components/layout/SiteTopBar.vue';
import HeroSection from '../components/home/HeroSection.vue';
import BlogPreviewPanel from '../components/home/BlogPreviewPanel.vue';
import ProfileBanner from '../components/home/ProfileBanner.vue';
import HomeHighlights from '../components/home/HomeHighlights.vue';
import PageDecorations from '../components/common/PageDecorations.vue';
import { setPageMeta } from '../services/seo';

const router = useRouter();
const store = useAppStore();

// SplashScreen 1小时记忆功能
const SPLASH_STORAGE_KEY = 'splash_last_seen';

function shouldShowSplash(): boolean {
  // 临时禁用 Splash Screen 以排查遮罩问题
  return false; 
  
  /*
  if (!store.config?.splashEnabled) {
    return false;
  }
  
  try {
    const lastSeenStr = localStorage.getItem(SPLASH_STORAGE_KEY);
    if (!lastSeenStr) {
      return true; // 首次访问
    }
    
    const lastSeen = parseInt(lastSeenStr, 10);
    const now = Date.now();
    const elapsed = now - lastSeen;
    
    console.log('[HomeView] Splash cooldown check:', {
      lastSeen: new Date(lastSeen).toLocaleString(),
      elapsed: Math.floor(elapsed / 1000 / 60) + ' minutes',
      shouldShow: elapsed >= SPLASH_COOLDOWN_MS
    });
    
    return elapsed >= SPLASH_COOLDOWN_MS;
  } catch (error) {
    console.error('[HomeView] Error checking splash cooldown:', error);
    return true; // 出错时显示
  }
  */
}

function markSplashSeen() {
  try {
    localStorage.setItem(SPLASH_STORAGE_KEY, Date.now().toString());
    console.log('[HomeView] Splash marked as seen');
  } catch (error) {
    console.error('[HomeView] Error marking splash as seen:', error);
  }
}

const showSplash = ref(shouldShowSplash());
const highlightsAnchor = ref<HTMLElement | null>(null);
const contentRef = ref<HTMLElement | null>(null);
const backgroundRef = ref<HTMLElement | null>(null);
const backgroundNextRef = ref<HTMLElement | null>(null);
const backgroundIndex = ref(0);
const isTransitioning = ref(false);

const fallbackBackground =
  'https://images.unsplash.com/photo-1527443154391-507e9dc6c5cc?auto=format&fit=crop&w=1600&q=80';
let backgroundTicker: number | undefined;

const heroTitle = computed(() => store.config?.heroTitle ?? '');
const heroSubtitle = computed(() => store.config?.heroSubtitle ?? '');
const heroButton = computed(() => store.config?.heroButtonLabel ?? '');
const heroSignature = computed(() => store.config?.homeSignature ?? '');
const heroSignatures = computed(() => store.config?.homeSignatures ?? []);
const recentPosts = computed(() => store.recentPosts);
const heroMetrics = computed(() => {
  const friendCount = store.profile?.friendLinks?.length ?? 0;
  return [
    { label: '已发布', value: `${store.publishedPosts.length} 篇` },
    { label: '友链阵列', value: `${friendCount} 位` },
    { label: '数据源', value: 'File · Markdown' },
  ];
});
const heroBackgrounds = computed(() => store.heroBackgrounds);
const splashEnabled = computed(() => store.config?.splashEnabled ?? false);

const activeBackground = computed(() => {
  const images = heroBackgrounds.value;
  if (!images.length) {
    return fallbackBackground;
  }
  return images[backgroundIndex.value % images.length];
});

const activeBackgroundStyle = computed(() => ({
  backgroundImage: `url(${activeBackground.value})`,
}));

const autoContrastDark = ref(false);
let autoContrastSeq = 0;

async function computeAverageLuma(url: string): Promise<number | null> {
  return await new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    const timer = window.setTimeout(() => resolve(null), 2500);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        const size = 32;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);
        let total = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3] ?? 0;
          if (a < 10) continue;
          const r = (data[i] ?? 0) / 255;
          const g = (data[i + 1] ?? 0) / 255;
          const b = (data[i + 2] ?? 0) / 255;
          const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          total += luma;
          count += 1;
        }
        resolve(count ? total / count : null);
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };

    img.src = url;
  });
}

async function updateAutoContrast(url: string) {
  const seq = (autoContrastSeq += 1);
  const luma = await computeAverageLuma(url);
  if (seq !== autoContrastSeq) return;
  if (luma === null) {
    autoContrastDark.value = false;
    return;
  }
  autoContrastDark.value = luma < 0.45;
}

let teardownPointerEffects: (() => void) | undefined;

function setupPointerEffects() {
  teardownPointerEffects?.();
  teardownPointerEffects = undefined;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  if (reducedMotion || !finePointer) return;

  const root = contentRef.value;
  if (!root) return;

  const elements = root.querySelectorAll<HTMLElement>('.card, .highlight-card, .secondary-card');

  const handleMove = (event: Event) => {
    const e = event as PointerEvent;
    const el = e.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const rx = (y / rect.height - 0.5) * -8;
    const ry = (x / rect.width - 0.5) * 10;
    el.style.setProperty('--glow-x', `${x}px`);
    el.style.setProperty('--glow-y', `${y}px`);
    el.style.setProperty('--tilt-x', `${rx}deg`);
    el.style.setProperty('--tilt-y', `${ry}deg`);
  };

  const handleLeave = (event: Event) => {
    const el = event.currentTarget as HTMLElement;
    el.style.setProperty('--tilt-x', '0deg');
    el.style.setProperty('--tilt-y', '0deg');
    el.style.setProperty('--glow-x', '50%');
    el.style.setProperty('--glow-y', '0%');
  };

  elements.forEach((el) => {
    el.style.setProperty('--glow-x', '50%');
    el.style.setProperty('--glow-y', '0%');
    el.style.setProperty('--tilt-x', '0deg');
    el.style.setProperty('--tilt-y', '0deg');
    el.addEventListener('pointermove', handleMove, { passive: true });
    el.addEventListener('pointerleave', handleLeave, { passive: true });
  });

  teardownPointerEffects = () => {
    elements.forEach((el) => {
      el.removeEventListener('pointermove', handleMove);
      el.removeEventListener('pointerleave', handleLeave);
    });
  };
}

function startBackgroundCycle() {
  stopBackgroundCycle();
  if (heroBackgrounds.value.length <= 1) {
    return;
  }
  backgroundTicker = window.setInterval(() => {
    backgroundIndex.value = (backgroundIndex.value + 1) % heroBackgrounds.value.length;
  }, 10000);
}

function stopBackgroundCycle() {
  if (backgroundTicker) {
    window.clearInterval(backgroundTicker);
    backgroundTicker = undefined;
  }
}

async function init() {
  await store.bootstrap();
  if (store.config?.splashEnabled === false) {
    showSplash.value = false;
  }
  // SplashScreen 组件会通过 @complete 事件自动控制关闭时机
  if (heroBackgrounds.value.length > 1) {
    startBackgroundCycle();
  }
}

function handleExplore() {
  if (highlightsAnchor.value) {
    highlightsAnchor.value.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function handleOpenPost(slug: string) {
  router.push({ name: 'BlogDetail', params: { slug } });
}

function handleNavigate(payload: { slug?: string; route?: string }) {
  if (payload.slug) {
    handleOpenPost(payload.slug);
    return;
  }
  if (payload.route) {
    router.push(payload.route);
  }
}

function handleReveal() {
  console.log('[HomeView] handleReveal called');
  nextTick(() => {
    if (!contentRef.value) return;
    
    // 检测是否为移动端
    const isMobile = window.innerWidth <= 768;
    
    // 主容器淡入 - 移动端使用更快更简单的动画
    gsap.fromTo(
      contentRef.value,
      { opacity: 0, y: isMobile ? 30 : 60, filter: isMobile ? 'blur(10px)' : 'blur(20px)', scale: 0.95 },
      { opacity: 1, y: 0, filter: 'blur(0px)', scale: 1, duration: isMobile ? 0.8 : 1.5, ease: 'power4.out' },
    );
    
    // 渐进式展示各个部分
    const timeline = gsap.timeline({ delay: isMobile ? 0.1 : 0.2 });
    
    // SiteTopBar 动画
    timeline.fromTo(
      '.site-top-bar',
      { opacity: 0, y: -30 },
      { opacity: 1, y: 0, duration: 0.8, ease: 'back.out(1.2)' },
      0
    );
    
    // HeroSection 动画 - 更富有弹性的入场
    timeline.fromTo(
      '.hero__content',
      { opacity: 0, y: 50, scale: 0.9 },
      { opacity: 1, y: 0, scale: 1, duration: 1.2, ease: 'elastic.out(1, 0.75)' },
      0.2
    );
    
    // 卡片逐个出现 - 更加流畅的交错动画
    timeline.fromTo(
      '.home-view__profile > *, .home-view__dashboard-main > *, .home-view__dashboard-side > *',
      { opacity: 0, y: 50, rotationX: 10 },
      { 
        opacity: 1, 
        y: 0, 
        rotationX: 0,
        duration: 1, 
        stagger: 0.15,
        ease: 'power3.out',
        clearProps: 'all' // 动画结束后清除属性，避免影响交互
      },
      0.4
    );
  });
}

function handleComplete() {
  console.log('[HomeView] handleComplete called - hiding splash');
  showSplash.value = false;
  markSplashSeen(); // 记录本次显示时间
}

onMounted(() => {
  setPageMeta({
    title: store.config?.siteTitle || '翎巡の避风港',
    description: store.config?.heroSubtitle || '翎巡的个人主页、博客、项目记录与网站编年史。',
    type: 'website',
  });
  init();
  watch(
    () => store.loading,
    async () => {
      await nextTick();
      setupPointerEffects();
    },
    { immediate: true }
  );
});

onUnmounted(() => {
  stopBackgroundCycle();
  teardownPointerEffects?.();
});

watch(showSplash, async (value) => {
  if (!value) {
    await nextTick();
    if (contentRef.value) {
      // 优化的淡入动画
      const timeline = gsap.timeline();
      
      timeline.fromTo(
        contentRef.value,
        { opacity: 0.4, y: 40, filter: 'blur(18px)' },
        { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.3, ease: 'power3.out' },
      );
      
      // 内容分层动画
      timeline.fromTo(
        '.site-top-bar',
        { opacity: 0, y: -25 },
        { opacity: 1, y: 0, duration: 0.7, ease: 'power2.out' },
        0.3
      );
      
      timeline.fromTo(
        '.hero',
        { opacity: 0, y: 35 },
        { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' },
        0.4
      );
      
      timeline.fromTo(
        '.home-view__profile > *, .home-view__dashboard-main > *, .home-view__dashboard-side > *',
        { opacity: 0, y: 50, scale: 0.96 },
        { 
          opacity: 1, 
          y: 0, 
          scale: 1, 
          duration: 0.7, 
          stagger: 0.12,
          ease: 'power3.out' 
        },
        0.6
      );
    }
  }
});

watch(heroBackgrounds, (images) => {
  backgroundIndex.value = 0;
  if (images.length > 1) {
    startBackgroundCycle();
  } else {
    stopBackgroundCycle();
  }
}, { immediate: true });

watch(activeBackground, (newBg, oldBg) => {
  if (!newBg) return;
  void updateAutoContrast(newBg);
  if (!backgroundRef.value || !backgroundNextRef.value) return;
  if (!oldBg) {
    gsap.set(backgroundRef.value, { opacity: 1 });
    return;
  }
  
  // 防止重复触发
  if (isTransitioning.value) return;
  isTransitioning.value = true;

  // 交叉淡入淡出效果：当前背景淡出，下一个背景淡入
  const currentBg = backgroundRef.value;
  const nextBg = backgroundNextRef.value;

  // 设置下一个背景图片
  nextBg.style.backgroundImage = `url(${newBg})`;
  nextBg.style.zIndex = '-1';
  
  const tl = gsap.timeline({
    onComplete: () => {
      // 切换完成后交换引用
      currentBg.style.backgroundImage = nextBg.style.backgroundImage;
      currentBg.style.opacity = '1';
      nextBg.style.opacity = '0';
      nextBg.style.zIndex = '-2';
      isTransitioning.value = false;
    }
  });

  tl.to(nextBg, {
    opacity: 1,
    duration: 1.5,
    ease: 'power2.inOut',
  }, 0)
  .to(currentBg, {
    opacity: 0,
    duration: 1.5,
    ease: 'power2.inOut',
  }, 0);
});
</script>

<template>
  <div class="home-view" :class="autoContrastDark ? 'home-view--auto-dark' : undefined">
    <SplashScreen
      v-if="splashEnabled"
      :visible="showSplash"
      :title="store.config?.siteTitle ?? ''"
      @reveal="handleReveal"
      @complete="handleComplete"
    />
    <PageDecorations />
    <div ref="backgroundRef" class="home-view__background" :style="activeBackgroundStyle"></div>
    <div ref="backgroundNextRef" class="home-view__background home-view__background--next" :style="activeBackgroundStyle"></div>
    <div class="home-view__overlay"></div>
    <div
      ref="contentRef"
      class="home-view__content"
      :class="showSplash ? 'home-view__content--masked' : 'home-view__content--revealed'"
    >
      <SiteTopBar />
      <main class="home-view__main">
        <HeroSection
          :title="heroTitle"
          :subtitle="heroSubtitle"
          :button-label="heroButton"
          :signature="heroSignature"
          :signatures="heroSignatures"
          :metrics="heroMetrics"
          @explore="handleExplore"
        />

        <p v-if="store.error" class="home-view__error">{{ store.error }}</p>

        <section ref="highlightsAnchor" class="home-view__profile">
          <Skeleton v-if="store.loading" height="160px" border-radius="24px" class="profile-banner-skeleton" />
          <ProfileBanner v-else :profile="store.profile" />
        </section>

        <section class="home-view__dashboard">
          <div class="home-view__dashboard-main">
            <Skeleton v-if="store.loading" height="640px" border-radius="24px" />
            <BlogPreviewPanel
              v-else
              :posts="store.publishedPosts"
              @open="handleOpenPost"
              @view-all="router.push({ name: 'Blog' })"
            />

            <div class="home-view__timeline-entry">
              <ModernCard variant="gradient" hoverable class="timeline-entry-card">
                <div class="timeline-entry-card__wrapper">
                  <div class="timeline-entry-card__icon">
                    <AppIcon name="history" :size="32" />
                  </div>
                  <div class="timeline-entry-card__content">
                    <h3>网站编年史</h3>
                    <p>记录每一个重要时刻与成长轨迹</p>
                  </div>
                  <ModernButton
                    variant="primary"
                    icon-right="arrow-right"
                    @click="router.push({ name: 'Timeline' })"
                  >
                    查看时间线
                  </ModernButton>
                </div>
              </ModernCard>
            </div>
          </div>

          <aside class="home-view__dashboard-side">
            <Skeleton v-if="store.loading" height="680px" border-radius="24px" />
            <HomeHighlights
              v-else
              variant="sidebar"
              :posts="recentPosts"
              :profile="store.profile"
              :config="store.config"
              @navigate="handleNavigate"
            />
          </aside>
        </section>
      </main>
    </div>
  </div>
</template>

<style scoped>
.home-view {
  position: relative;
  min-height: 100vh;
  padding-bottom: var(--spacing-2xl);
  overflow-x: hidden;
}

.home-view__background {
  position: fixed;
  inset: 0;
  z-index: -999;
  /* 背景图片通过 inline style 设置 */
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  opacity: 1;
  animation: background-pulse 20s ease-in-out infinite;
  transition: none; /* 移除transition，使用GSAP控制 */
}

.home-view__background--next {
  z-index: -1000;
  opacity: 0;
}

.home-view__background::before {
  content: '';
  position: absolute;
  inset: 0;
  background: 
    linear-gradient(
      180deg, 
      rgba(61, 47, 40, 0.35) 0%, 
      rgba(107, 84, 71, 0.28) 30%, 
      rgba(153, 121, 100, 0.22) 70%, 
      rgba(61, 47, 40, 0.32) 100%
    );
  pointer-events: none;
  z-index: 1;
}

@keyframes background-pulse {
  0%, 100% {
    background-size: 100% 100%, 100% 100%, 100% 100%, 100% 100%;
  }
  50% {
    background-size: 120% 120%, 110% 110%, 110% 110%, 100% 100%;
  }
}

.home-view__overlay {
  position: fixed;
  inset: 0;
  z-index: -998;
  background: rgba(255, 255, 255, 0.06);
  backdrop-filter: blur(30px) saturate(170%) brightness(1.06);
  -webkit-backdrop-filter: blur(30px) saturate(170%) brightness(1.06);
  pointer-events: none;
}

.home-view__overlay::before {
  content: '';
  position: absolute;
  inset: -20%;
  background:
    radial-gradient(circle at 18% 22%, rgba(var(--color-primary-rgb), 0.20), transparent 55%),
    radial-gradient(circle at 82% 18%, rgba(var(--color-accent-rgb), 0.16), transparent 52%),
    radial-gradient(circle at 42% 88%, rgba(var(--color-secondary-rgb), 0.14), transparent 58%),
    radial-gradient(circle at 12% 78%, rgba(var(--color-mint-rgb), 0.10), transparent 52%);
  filter: blur(18px) saturate(120%);
  opacity: 0.85;
  transform-origin: 50% 50%;
  animation: liquid-drift 18s ease-in-out infinite alternate;
}

.home-view__overlay::after {
  content: '';
  position: absolute;
  inset: 0;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)' opacity='.35'/%3E%3C/svg%3E");
  background-size: 180px 180px;
  mix-blend-mode: overlay;
  opacity: 0.10;
  filter: contrast(120%);
  animation: grain-shift 8s steps(2) infinite;
}

@keyframes liquid-drift {
  0% {
    transform: translate3d(-2%, -1%, 0) scale(1.02) rotate(-1deg);
  }
  100% {
    transform: translate3d(2%, 1%, 0) scale(1.08) rotate(1.5deg);
  }
}

@keyframes grain-shift {
  0% {
    transform: translate3d(0, 0, 0);
  }
  25% {
    transform: translate3d(-2%, 1%, 0);
  }
  50% {
    transform: translate3d(1%, -2%, 0);
  }
  75% {
    transform: translate3d(2%, 2%, 0);
  }
  100% {
    transform: translate3d(-1%, -1%, 0);
  }
}

.home-view__content {
  position: relative;
  z-index: 10;
  max-width: var(--container-xl);
  margin: 0 auto;
  padding: 0 var(--spacing-2xl) var(--spacing-2xl);
  transition: transform 1s ease, filter 1s ease, opacity 1s ease;
  letter-spacing: var(--letter-spacing-normal);
}

.home-view__content::before {
  content: '';
  position: absolute;
  top: -100px;
  left: 50%;
  transform: translateX(-50%);
  width: 600px;
  height: 600px;
  background: radial-gradient(circle, rgba(245, 158, 66, 0.08), transparent 70%);
  border-radius: 50%;
  filter: blur(80px);
  opacity: 0;
  animation: content-glow 10s ease-in-out infinite;
  pointer-events: none;
  z-index: -1;
}

@keyframes content-glow {
  0%, 100% { 
    opacity: 0; 
    transform: translateX(-50%) scale(0.8);
  }
  50% { 
    opacity: 0.7; 
    transform: translateX(-50%) scale(1.1);
  }
}

.home-view__content::after {
  content: '';
  position: absolute;
  height: 1px;
  background: transparent;
  opacity: 0;
  pointer-events: none;
}

.home-view__content--masked {
  opacity: 0.45;
  transform: scale(0.985);
  filter: blur(10px);
  pointer-events: none;
}

.home-view__content--revealed {
  opacity: 1;
  transform: none;
  filter: none;
}

.home-view__main {
  display: grid;
  gap: var(--spacing-3xl);
}

.home-view :deep(.card) {
  --glow-x: 50%;
  --glow-y: 0%;
  --tilt-x: 0deg;
  --tilt-y: 0deg;
  --lift: 0px;
  --glow-opacity: 0.22;
  background: rgba(255, 255, 255, 0.52) !important;
  backdrop-filter: blur(22px) saturate(170%) brightness(1.05);
  -webkit-backdrop-filter: blur(22px) saturate(170%) brightness(1.05);
  border: 1px solid rgba(255, 255, 255, 0.38) !important;
  box-shadow:
    0 16px 42px rgba(0, 0, 0, 0.10),
    inset 0 1px 0 rgba(255, 255, 255, 0.55);
  transform: perspective(950px) rotateX(var(--tilt-x)) rotateY(var(--tilt-y)) translate3d(0, var(--lift), 0) !important;
  transform-style: preserve-3d;
  transition: transform 180ms ease, box-shadow 220ms ease, border-color 220ms ease, background-color 220ms ease;
  will-change: transform;
}

.home-view :deep(.card::after) {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background:
    radial-gradient(520px circle at var(--glow-x) var(--glow-y), rgba(255, 255, 255, 0.62), transparent 42%),
    radial-gradient(720px circle at var(--glow-x) var(--glow-y), rgba(var(--color-primary-rgb), 0.14), transparent 55%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.42), rgba(255, 255, 255, 0.05) 45%, rgba(255, 255, 255, 0.16));
  opacity: var(--glow-opacity);
  mix-blend-mode: overlay;
}

.home-view :deep(.card::before) {
  display: none !important;
}

.home-view :deep(.card:hover) {
  --lift: -2px;
  --glow-opacity: 0.34;
  box-shadow:
    0 18px 50px rgba(0, 0, 0, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.62);
}

[data-theme="light"] .home-view--auto-dark {
  --color-text-primary: rgba(255, 255, 255, 0.95);
  --color-text-secondary: rgba(255, 255, 255, 0.78);
  --color-text-tertiary: rgba(255, 255, 255, 0.62);
  --text-primary: var(--color-text-primary);
  --text-secondary: var(--color-text-secondary);
  --hero-foreground: rgba(255, 255, 255, 0.94);
  --hero-subtitle-shadow: 0 2px 12px rgba(0, 0, 0, 0.45);
  --hero-glass-bg: linear-gradient(135deg, rgba(18, 18, 18, 0.42), rgba(18, 18, 18, 0.26));
  --hero-glass-border: rgba(255, 255, 255, 0.14);
  --hero-glass-shadow: 0 12px 44px rgba(0, 0, 0, 0.28), 0 2px 10px rgba(0, 0, 0, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.10);
}

[data-theme="light"] .home-view--auto-dark .home-view__background::before {
  background:
    linear-gradient(
      180deg,
      rgba(10, 10, 10, 0.62) 0%,
      rgba(18, 18, 18, 0.56) 35%,
      rgba(18, 18, 18, 0.45) 70%,
      rgba(10, 10, 10, 0.58) 100%
    );
}

[data-theme="light"] .home-view--auto-dark .home-view__overlay {
  background: rgba(0, 0, 0, 0.10);
}

[data-theme="light"] .home-view--auto-dark :deep(.card) {
  background: rgba(10, 10, 10, 0.28) !important;
  border: 1px solid rgba(255, 255, 255, 0.18) !important;
  box-shadow:
    0 18px 56px rgba(0, 0, 0, 0.28),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

.home-view__error {
  text-align: center;
  color: rgba(248, 113, 113, 0.85);
  padding: var(--spacing-xl);
  letter-spacing: var(--letter-spacing-wide);
}


.home-view__profile {
  margin: var(--spacing-2xl) 0 0;
  scroll-margin-top: 120px;
}

.home-view__dashboard {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: var(--spacing-xl);
  align-items: start;
}

.home-view__dashboard-main {
  display: grid;
  gap: var(--spacing-xl);
  min-width: 0;
}

.home-view__dashboard-side {
  display: grid;
  gap: var(--spacing-xl);
  position: sticky;
  top: 104px;
}

/* 网站编年史入口卡片 */
.home-view__timeline-entry {
  margin-top: 0;
}

.timeline-entry-card {
  padding: 0 !important;
}

.timeline-entry-card__wrapper {
  display: flex;
  align-items: center;
  gap: var(--spacing-xl);
  padding: var(--spacing-3xl);
}

.timeline-entry-card__icon {
  width: 64px;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--primary-500), var(--primary-600));
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 0 4px 16px rgba(245, 158, 66, 0.3);
  transition: all var(--transition-normal);
  color: white;
}

.timeline-entry-card:hover .timeline-entry-card__icon {
  transform: rotate(360deg) scale(1.1);
  box-shadow: 0 8px 24px rgba(245, 158, 66, 0.5);
}

.timeline-entry-card__content {
  flex: 1;
}

.timeline-entry-card__content h3 {
  margin: 0 0 var(--spacing-xs);
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-bold);
  background: linear-gradient(135deg, var(--primary-500), var(--primary-600));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.timeline-entry-card__content p {
  margin: 0;
  color: var(--text-secondary);
  font-size: var(--font-size-base);
  line-height: 1.7;
  font-weight: 450;
  letter-spacing: 0.01em;
}

@media (max-width: 1024px) {
  .home-view__dashboard {
    grid-template-columns: 1fr;
  }

  .home-view__dashboard-side {
    position: static;
    top: auto;
  }
  
  /* 时间线入口卡片移动端适配 */
  .home-view__timeline-entry {
    padding: 0;
  }
  
  .timeline-entry-card__wrapper {
    flex-direction: column;
    text-align: center;
    padding: var(--spacing-xl);
    gap: var(--spacing-lg);
  }
  
  .timeline-entry-card__icon {
    width: 56px;
    height: 56px;
  }
  
  .timeline-entry-card__content {
    text-align: center;
  }
  
  .timeline-entry-card__content h3 {
    font-size: var(--font-size-lg);
  }
  
  /* 移动端优化：减少动画复杂度 */
  .home-view__background {
    animation: none;
    background-size: 100% 100%;
  }
  
  .home-view__overlay {
    backdrop-filter: blur(26px) saturate(165%) brightness(1.04);
    -webkit-backdrop-filter: blur(26px) saturate(165%) brightness(1.04);
  }
  
  .home-view__content::before {
    display: none;
  }
}

@media (max-width: 768px) {
  .home-view__content {
    padding: 0 var(--spacing-md) var(--spacing-2xl);
  }
  
  .home-view__main {
    gap: var(--spacing-2xl);
  }
  
  .home-view__profile {
    margin: var(--spacing-lg) 0 0;
  }

  .home-view__dashboard {
    gap: var(--spacing-lg);
  }
  
  /* 移动端背景优化 - 避免拉伸，使用contain模式 */
  .home-view__background {
    background-attachment: scroll !important;
    background-size: cover !important;
    background-position: center center !important;
    /* 添加缩放动画减少拉伸感 */
    animation: mobile-background-zoom 20s ease-in-out infinite !important;
  }
  
  @keyframes mobile-background-zoom {
    0%, 100% {
      transform: scale(1);
    }
    50% {
      transform: scale(1.05);
    }
  }
  
  /* 移动端添加毛玻璃遮罩效果 */
  .home-view__background::before {
    background: 
      linear-gradient(
        180deg, 
        rgba(61, 47, 40, 0.38) 0%, 
        rgba(107, 84, 71, 0.30) 30%, 
        rgba(153, 121, 100, 0.24) 70%, 
        rgba(61, 47, 40, 0.32) 100%
      ) !important;
  }
  
  .home-view__overlay {
    background: rgba(255, 255, 255, 0.08) !important;
    backdrop-filter: blur(24px) saturate(160%) brightness(1.05) !important;
    -webkit-backdrop-filter: blur(24px) saturate(160%) brightness(1.05) !important;
  }

  .home-view__overlay::after {
    opacity: 0.08;
    animation: none;
  }
  
  /* 移动端编年史卡片优化 - 增强毛玻璃 */
  .timeline-entry-card__wrapper {
    flex-direction: column;
    padding: var(--spacing-2xl);
    gap: var(--spacing-lg);
  }
  
  .timeline-entry-card__icon {
    width: 56px;
    height: 56px;
  }
  
  .timeline-entry-card__content {
    text-align: center;
  }
}

/* ============ 深色模式优化 ============ */
/* 统一使用 warm tone (日照金山/夜空) 配色 */

[data-theme="dark"] .home-view__background::before,
.dark-theme .home-view__background::before {
  background: 
    linear-gradient(
      180deg, 
      rgba(26, 22, 18, 0.65) 0%, 
      rgba(36, 31, 26, 0.55) 30%, 
      rgba(46, 40, 34, 0.45) 70%, 
      rgba(36, 31, 26, 0.6) 100%
    );
}

[data-theme="dark"] .home-view__overlay,
.dark-theme .home-view__overlay {
  background: rgba(0, 0, 0, 0.12);
  backdrop-filter: blur(30px) saturate(150%) brightness(0.95);
  -webkit-backdrop-filter: blur(30px) saturate(150%) brightness(0.95);
}

[data-theme="dark"] .home-view :deep(.card),
.dark-theme .home-view :deep(.card) {
  background: rgba(36, 31, 26, 0.56) !important;
  border: 1px solid rgba(var(--color-primary-rgb), 0.18) !important;
  box-shadow:
    0 18px 52px rgba(0, 0, 0, 0.38),
    inset 0 1px 0 rgba(255, 255, 255, 0.06);
}

[data-theme="dark"] .home-view :deep(.card::after),
.dark-theme .home-view :deep(.card::after) {
  opacity: 0.14;
  mix-blend-mode: soft-light;
}

[data-theme="dark"] .timeline-entry-card__content h3,
.dark-theme .timeline-entry-card__content h3 {
  background: linear-gradient(135deg, var(--color-primary), var(--color-primary-light));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

[data-theme="dark"] .timeline-entry-card__content p,
.dark-theme .timeline-entry-card__content p {
  color: var(--color-text-secondary);
}

/* 深色主题移动端优化 */
@media (max-width: 768px) {
  [data-theme="dark"] .home-view__background::before,
  .dark-theme .home-view__background::before {
    background: 
      linear-gradient(
        180deg, 
        rgba(26, 22, 18, 0.75) 0%, 
        rgba(36, 31, 26, 0.68) 30%, 
        rgba(46, 40, 34, 0.58) 70%, 
        rgba(26, 22, 18, 0.70) 100%
      ) !important;
  }
  
  [data-theme="dark"] .home-view__overlay,
  .dark-theme .home-view__overlay {
    background: rgba(0, 0, 0, 0.18) !important;
    backdrop-filter: blur(26px) saturate(150%) brightness(0.92) !important;
    -webkit-backdrop-filter: blur(26px) saturate(150%) brightness(0.92) !important;
  }

  [data-theme="dark"] .home-view__overlay::after,
  .dark-theme .home-view__overlay::after {
    opacity: 0.07;
    animation: none;
  }
  
  /* 深色主题编年史卡片 */
  [data-theme="dark"] .timeline-entry-card__wrapper,
  .dark-theme .timeline-entry-card__wrapper {
    background: rgba(36, 31, 26, 0.75) !important;
    backdrop-filter: blur(24px) saturate(150%) brightness(0.92) !important;
    -webkit-backdrop-filter: blur(24px) saturate(150%) brightness(0.92) !important;
    border: 1px solid rgba(255, 179, 105, 0.15) !important;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4), 
                inset 0 1px 0 rgba(255, 255, 255, 0.05) !important;
  }
}

</style>
