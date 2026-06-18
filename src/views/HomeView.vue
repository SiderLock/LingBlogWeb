<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onUnmounted, ref, watch } from 'vue';
import { onBeforeRouteLeave, useRouter } from 'vue-router';
import Skeleton from 'primevue/skeleton';
import { gsap } from 'gsap';
import { useAppStore } from '../stores/app';
import { EASE } from '../styles/easing';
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
import { useScrollReveal } from '../composables/useScrollReveal';

const router = useRouter();
const store = useAppStore();

// SplashScreen 1小时记忆功能
const SPLASH_STORAGE_KEY = 'splash_last_seen';
const SPLASH_COOLDOWN_MS = 60 * 60 * 1000;

function shouldShowSplash(): boolean {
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

    return elapsed >= SPLASH_COOLDOWN_MS;
  } catch {
    return true; // 出错时显示
  }
}

function markSplashSeen() {
  try {
    localStorage.setItem(SPLASH_STORAGE_KEY, Date.now().toString());
  } catch {
    // ignore
  }
}

const showSplash = ref(shouldShowSplash());
const leaving = ref(false);
const homeRef = ref<HTMLElement | null>(null);
const highlightsAnchor = ref<HTMLElement | null>(null);
const contentRef = ref<HTMLElement | null>(null);
const backgroundRef = ref<HTMLElement | null>(null);
const backgroundNextRef = ref<HTMLElement | null>(null);
const backgroundIndex = ref(0);
const isTransitioning = ref(false);
const displayedBackground = ref('');
const incomingBackground = ref('');

// 滚动触发入场
const profileRevealRef = ref<HTMLElement | null>(null);
const dashboardMainRevealRef = ref<HTMLElement | null>(null);
const dashboardSideRevealRef = ref<HTMLElement | null>(null);
useScrollReveal(profileRevealRef);
useScrollReveal(dashboardMainRevealRef);
useScrollReveal(dashboardSideRevealRef);

const fallbackBackground =
  'https://images.unsplash.com/photo-1527443154391-507e9dc6c5cc?auto=format&fit=crop&w=1600&q=80';
let backgroundTicker: number | undefined;

const BACKGROUND_BLUR_REST = 20;
const BACKGROUND_GLASS_REST = 20;
const BACKGROUND_BLUR_MIN = 2;
const BACKGROUND_GLASS_MIN = 2;
const BACKGROUND_SCALE = 1.045;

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
const isReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMobileViewport = () => window.matchMedia('(max-width: 768px)').matches;

const activeBackground = computed(() => {
  const images = heroBackgrounds.value;
  if (!images.length) {
    return fallbackBackground;
  }
  return images[backgroundIndex.value % images.length];
});

const currentBackgroundStyle = computed(() => ({
  backgroundImage: `url(${displayedBackground.value || activeBackground.value})`,
}));

const nextBackgroundStyle = computed(() => ({
  backgroundImage: incomingBackground.value ? `url(${incomingBackground.value})` : 'none',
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
    const rx = (y / rect.height - 0.5) * -4;
    const ry = (x / rect.width - 0.5) * 5;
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

function setBackgroundBlurState(imageBlur = BACKGROUND_BLUR_REST, glassBlur = BACKGROUND_GLASS_REST) {
  if (!homeRef.value) return;
  homeRef.value.style.setProperty('--home-bg-blur', `${imageBlur}px`);
  homeRef.value.style.setProperty('--home-bg-glass-blur', `${glassBlur}px`);
}

function disableHomeFixedLayer(el: HTMLElement | null | undefined) {
  if (!el) return;
  el.style.setProperty('opacity', '0', 'important');
  el.style.setProperty('filter', 'none', 'important');
  el.style.setProperty('backdrop-filter', 'none', 'important');
  el.style.setProperty('-webkit-backdrop-filter', 'none', 'important');
  el.style.setProperty('pointer-events', 'none', 'important');
}

function teardownHomeBackdrop() {
  leaving.value = true;
  stopBackgroundCycle();
  isTransitioning.value = false;

  const layers = [
    homeRef.value,
    backgroundRef.value,
    backgroundNextRef.value,
    contentRef.value,
    homeRef.value?.querySelector<HTMLElement>('.home-view__overlay'),
  ].filter(Boolean);

  gsap.killTweensOf(layers);
  disableHomeFixedLayer(backgroundRef.value);
  disableHomeFixedLayer(backgroundNextRef.value);
  disableHomeFixedLayer(homeRef.value?.querySelector<HTMLElement>('.home-view__overlay'));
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
  nextTick(() => {
    if (!contentRef.value) return;

    const isMobile = isMobileViewport();
    if (isReducedMotion()) {
      gsap.set(contentRef.value, { opacity: 1, clearProps: 'transform,filter' });
      // reduced-motion 下直接显示 Hero
      const heroEl = contentRef.value.querySelector('.hero');
      if (heroEl) heroEl.classList.add('hero--revealed');
      return;
    }
    
    gsap.fromTo(
      contentRef.value,
      { opacity: 0, y: isMobile ? 16 : 32, filter: isMobile ? 'blur(6px)' : 'blur(10px)', scale: 0.98 },
      {
        opacity: 1,
        y: 0,
        filter: 'blur(0px)',
        scale: 1,
        duration: isMobile ? 0.42 : 0.72,
        ease: EASE.outExpo,
        clearProps: 'transform,filter,opacity',
      },
    );
    
    const timeline = gsap.timeline({ delay: isMobile ? 0.04 : 0.08 });
    
    timeline.fromTo(
      '.site-top-bar',
      { opacity: 0, y: -14 },
      { opacity: 1, y: 0, duration: 0.36, ease: EASE.outExpo, clearProps: 'transform,opacity' },
      0
    );
    
    // Hero 入场由 CSS keyframes 接管（.hero--revealed class 触发）
    const heroEl = contentRef.value.querySelector('.hero');
    if (heroEl) {
      heroEl.classList.add('hero--revealed');
    }
    
    timeline.fromTo(
      '.home-view__profile > *, .home-view__dashboard-main > *, .home-view__dashboard-side > *',
      { opacity: 0, y: 18 },
      {
        opacity: 1,
        y: 0,
        duration: 0.38,
        stagger: isMobile ? 0.04 : 0.08,
        ease: EASE.outExpo,
        clearProps: 'all'
      },
      0.18
    );
  });
}

function preloadBackground(url: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => resolve(), 2500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve();
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve();
    };
    img.src = url;
  });
}

function handleComplete() {
  showSplash.value = false;
  markSplashSeen();
}

onMounted(() => {
  setBackgroundBlurState();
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

// 离开首页时同步熄掉 fixed 背景与毛玻璃层，避免暗色模式下旧页面透过路由过渡残留。
onBeforeRouteLeave(() => {
  teardownHomeBackdrop();
});

onBeforeUnmount(() => {
  teardownHomeBackdrop();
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
        { opacity: 0.6, y: 16, filter: 'blur(6px)' },
        { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.5, ease: EASE.outExpo, clearProps: 'transform,filter,opacity' },
      );
      
      timeline.fromTo(
        '.site-top-bar',
        { opacity: 0, y: -12 },
        { opacity: 1, y: 0, duration: 0.32, ease: EASE.outExpo, clearProps: 'transform,opacity' },
        0.08
      );
      
      // Hero 入场由 CSS keyframes 接管（.hero--revealed class 触发）
      const heroEl = contentRef.value.querySelector('.hero');
      if (heroEl) {
        heroEl.classList.add('hero--revealed');
      }
      
      timeline.fromTo(
        '.home-view__profile > *, .home-view__dashboard-main > *, .home-view__dashboard-side > *',
        { opacity: 0, y: 18 },
        {
          opacity: 1,
          y: 0,
          duration: 0.34,
          stagger: isMobileViewport() ? 0.04 : 0.07,
          ease: EASE.outExpo,
          clearProps: 'all',
        },
        0.18
      );
    }
  }
});

watch(heroBackgrounds, (images) => {
  backgroundIndex.value = 0;
  displayedBackground.value = images[0] ?? fallbackBackground;
  incomingBackground.value = '';
  if (images.length > 1) {
    startBackgroundCycle();
  } else {
    stopBackgroundCycle();
  }
}, { immediate: true });

watch(activeBackground, async (newBg, oldBg) => {
  if (!newBg) return;
  void updateAutoContrast(newBg);
  if (leaving.value) return;
  if (!backgroundRef.value || !backgroundNextRef.value) return;
  if (!oldBg || !displayedBackground.value) {
    displayedBackground.value = newBg;
    setBackgroundBlurState();
    gsap.set(backgroundRef.value, { opacity: 1, scale: BACKGROUND_SCALE, clearProps: 'filter' });
    return;
  }

  if (newBg === displayedBackground.value) return;

  if (isTransitioning.value) return;
  isTransitioning.value = true;

  const currentBg = backgroundRef.value;
  const nextBg = backgroundNextRef.value;
  const root = homeRef.value;

  await preloadBackground(newBg);
  if (leaving.value || activeBackground.value !== newBg) {
    isTransitioning.value = false;
    return;
  }

  incomingBackground.value = newBg;
  await nextTick();

  gsap.killTweensOf([root, currentBg, nextBg].filter(Boolean));
  gsap.set(nextBg, { opacity: 0, scale: BACKGROUND_SCALE, clearProps: 'filter' });
  gsap.set(currentBg, { opacity: 1, scale: BACKGROUND_SCALE, clearProps: 'filter' });

  const completeSwap = () => {
    currentBg.style.backgroundImage = `url("${newBg}")`;
    displayedBackground.value = newBg;
    incomingBackground.value = '';
    gsap.set(currentBg, { opacity: 1, scale: BACKGROUND_SCALE, clearProps: 'filter' });
    gsap.set(nextBg, { opacity: 0, scale: BACKGROUND_SCALE, clearProps: 'filter' });
  };

  if (isReducedMotion()) {
    completeSwap();
    setBackgroundBlurState();
    isTransitioning.value = false;
    return;
  }

  const tl = gsap.timeline({
    onComplete: () => {
      setBackgroundBlurState();
      isTransitioning.value = false;
    }
  });

  if (root) {
    tl.to(root, {
      '--home-bg-blur': `${BACKGROUND_BLUR_MIN}px`,
      '--home-bg-glass-blur': `${BACKGROUND_GLASS_MIN}px`,
      duration: 0.72,
      ease: 'sine.inOut',
    }, 0);
  }

  tl.to(nextBg, {
    opacity: 1,
    duration: 1.08,
    ease: 'sine.inOut',
  }, '>')
  .to(currentBg, {
    opacity: 0,
    duration: 1.08,
    ease: 'sine.inOut',
  }, '<')
  .add(completeSwap)
  .to(root ?? currentBg, {
    '--home-bg-blur': `${BACKGROUND_BLUR_REST}px`,
    '--home-bg-glass-blur': `${BACKGROUND_GLASS_REST}px`,
    duration: 2.55,
    ease: 'sine.inOut',
  }, '+=0.02');
});
</script>

<template>
  <div ref="homeRef" class="home-view" :class="autoContrastDark ? 'home-view--auto-dark' : undefined">
    <SplashScreen
      v-if="splashEnabled"
      :visible="showSplash"
      :title="store.config?.siteTitle ?? ''"
      @reveal="handleReveal"
      @complete="handleComplete"
    />
    <PageDecorations v-if="!leaving" />
    <div v-if="!leaving" ref="backgroundRef" class="home-view__background" :style="currentBackgroundStyle"></div>
    <div v-if="!leaving" ref="backgroundNextRef" class="home-view__background home-view__background--next" :style="nextBackgroundStyle"></div>
    <div v-if="!leaving" class="home-view__overlay"></div>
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

        <section ref="profileRevealRef" class="home-view__profile" data-reveal>
          <div ref="highlightsAnchor" style="position: relative; top: -120px;"></div>
          <Skeleton v-if="store.loading" height="160px" border-radius="24px" class="profile-banner-skeleton" />
          <ProfileBanner v-else :profile="store.profile" />
        </section>

        <section class="home-view__dashboard">
          <div ref="dashboardMainRevealRef" data-reveal-stagger class="home-view__dashboard-main">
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

          <aside ref="dashboardSideRevealRef" data-reveal class="home-view__dashboard-side">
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
  padding-bottom: calc(var(--spacing-2xl) + 80px);
  overflow-x: hidden;
  --home-bg-blur: 20px;
  --home-bg-glass-blur: 20px;
  --home-bg-scale: 1.045;
}

.home-view__background {
  position: fixed;
  inset: 0;
  z-index: -1000;
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  opacity: 1;
  transform: scale(var(--home-bg-scale));
  transform-origin: center;
  filter: blur(var(--home-bg-blur)) saturate(1.07);
  will-change: opacity, filter, transform;
}

.home-view__background--next {
  z-index: -999;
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

.home-view__overlay {
  position: fixed;
  inset: 0;
  z-index: -998;
  background: rgba(255, 255, 255, 0.055);
  backdrop-filter: blur(var(--home-bg-glass-blur)) saturate(154%) brightness(1.035);
  -webkit-backdrop-filter: blur(var(--home-bg-glass-blur)) saturate(154%) brightness(1.035);
  pointer-events: none;
  transition: background-color 900ms ease;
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
  opacity: 0.58;
  transform-origin: 50% 50%;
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
}

.home-view__content {
  position: relative;
  z-index: 10;
  max-width: var(--container-xl);
  margin: 0 auto;
  padding: 0 var(--spacing-2xl) var(--spacing-2xl);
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
  pointer-events: none;
  z-index: -1;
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
  --glow-opacity: 0.16;
  background: linear-gradient(135deg, var(--glass-bg-strong), var(--glass-bg)) !important;
  backdrop-filter: blur(calc(var(--glass-blur) + 4px)) saturate(var(--glass-saturation)) brightness(var(--glass-brightness));
  -webkit-backdrop-filter: blur(calc(var(--glass-blur) + 4px)) saturate(var(--glass-saturation)) brightness(var(--glass-brightness));
  border: 1px solid var(--glass-border) !important;
  box-shadow: var(--glass-shadow);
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

/* ===== 卡片光泽扫过（与 ::after radial glow 叠加）===== */
.home-view :deep(.card.card-shine::before) {
  display: block !important;
  content: '';
  position: absolute;
  top: 0;
  left: -100%;
  width: 100%;
  height: 100%;
  background: linear-gradient(
    105deg,
    transparent 40%,
    rgba(255, 255, 255, 0.06) 50%,
    transparent 60%
  );
  transition: left 0.6s var(--ease-standard);
  pointer-events: none;
  border-radius: inherit;
  z-index: 0;
}

.home-view :deep(.card.card-shine:hover::before) {
  left: 100%;
}

/* 深色模式：光泽更明显 */
[data-theme='dark'] .home-view :deep(.card.card-shine::before),
.dark-theme .home-view :deep(.card.card-shine::before) {
  background: linear-gradient(
    105deg,
    transparent 40%,
    rgba(255, 255, 255, 0.04) 50%,
    transparent 60%
  );
}

.home-view :deep(.card:hover) {
  --lift: -1px;
  --glow-opacity: 0.24;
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
  --glass-bg: rgba(15, 14, 13, 0.38);
  --glass-bg-strong: rgba(24, 22, 20, 0.52);
  --glass-border: rgba(255, 255, 255, 0.18);
  --glass-shadow: 0 18px 56px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.09);
  --glass-brightness: 0.98;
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

[data-theme="dark"] .home-view__content,
.dark-theme .home-view__content {
  text-shadow: none;
  -webkit-text-fill-color: currentColor;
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
  transform: scale(1.06);
  box-shadow: 0 8px 22px rgba(245, 158, 66, 0.38);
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
  .home-view {
    --home-bg-blur: 22px;
    --home-bg-glass-blur: 24px;
  }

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
    background-size: cover;
  }
  
  .home-view__overlay {
    backdrop-filter: blur(var(--home-bg-glass-blur)) saturate(165%) brightness(1.04);
    -webkit-backdrop-filter: blur(var(--home-bg-glass-blur)) saturate(165%) brightness(1.04);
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
    animation: none !important;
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
    backdrop-filter: blur(var(--home-bg-glass-blur)) saturate(160%) brightness(1.05) !important;
    -webkit-backdrop-filter: blur(var(--home-bg-glass-blur)) saturate(160%) brightness(1.05) !important;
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
      rgba(20, 17, 14, 0.42) 0%,
      rgba(30, 25, 21, 0.34) 30%,
      rgba(46, 40, 34, 0.24) 70%,
      rgba(24, 20, 17, 0.38) 100%
    );
}

[data-theme="dark"] .home-view__overlay,
.dark-theme .home-view__overlay {
  background: rgba(0, 0, 0, 0.04);
  backdrop-filter: blur(var(--home-bg-glass-blur)) saturate(148%) brightness(1.02);
  -webkit-backdrop-filter: blur(var(--home-bg-glass-blur)) saturate(148%) brightness(1.02);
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
        rgba(20, 17, 14, 0.48) 0%,
        rgba(36, 31, 26, 0.40) 30%,
        rgba(46, 40, 34, 0.30) 70%,
        rgba(20, 17, 14, 0.44) 100%
      ) !important;
  }
  
  [data-theme="dark"] .home-view__overlay,
  .dark-theme .home-view__overlay {
    background: rgba(0, 0, 0, 0.08) !important;
    backdrop-filter: blur(var(--home-bg-glass-blur)) saturate(148%) brightness(0.98) !important;
    -webkit-backdrop-filter: blur(var(--home-bg-glass-blur)) saturate(148%) brightness(0.98) !important;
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

:global(html[data-theme="dark"]),
:global(html.dark-theme) {
  opacity: 1 !important;
  background: transparent !important;
}

</style>
