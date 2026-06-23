<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, onUnmounted, ref, watch } from 'vue';
import { onBeforeRouteLeave, useRouter } from 'vue-router';
import Skeleton from 'primevue/skeleton';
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
import VinylDisc from '../components/home/VinylDisc.vue';
import TrackIndicator from '../components/home/TrackIndicator.vue';
import KaomojiPop from '../components/home/KaomojiPop.vue';
import { setPageMeta } from '../services/seo';
import { useVinylScroll } from '../composables/useVinylScroll';
import { TRACKS } from '../data/tracks';

const router = useRouter();
const store = useAppStore();

// SplashScreen
const SPLASH_STORAGE_KEY = 'splash_last_seen';
const SPLASH_COOLDOWN_MS = 60 * 60 * 1000;
function shouldShowSplash(): boolean {
  if (!store.config?.splashEnabled) return false;
  try {
    const lastSeenStr = localStorage.getItem(SPLASH_STORAGE_KEY);
    if (!lastSeenStr) return true;
    return Date.now() - parseInt(lastSeenStr, 10) >= SPLASH_COOLDOWN_MS;
  } catch { return true; }
}
function markSplashSeen() {
  try { localStorage.setItem(SPLASH_STORAGE_KEY, Date.now().toString()); } catch { /* ignore */ }
}
const showSplash = ref(shouldShowSplash());
const leaving = ref(false);

// 背景图
const backgroundIndex = ref(0);
const displayedBackground = ref('');
const incomingBackground = ref('');
const isTransitioning = ref(false);
const fallbackBackground = 'https://images.unsplash.com/photo-1527443154391-507e9dc6c5cc?auto=format&fit=crop&w=1600&q=80';
let backgroundTicker: number | undefined;

// 数据
const heroTitle = computed(() => store.config?.heroTitle ?? '');
const heroSubtitle = computed(() => store.config?.heroSubtitle ?? '');
const heroButton = computed(() => store.config?.heroButtonLabel ?? '');
const heroSignature = computed(() => store.config?.homeSignature ?? '');
const heroSignatures = computed(() => store.config?.homeSignatures ?? []);
const recentPosts = computed(() => store.recentPosts);
const heroBackgrounds = computed(() => store.heroBackgrounds);
const splashEnabled = computed(() => store.config?.splashEnabled ?? false);

// 滚动驱动的唱片交互
const { scrollContainer, currentTrackIndex, scrollTop, windowHeight, vinylRotation } = useVinylScroll();

// 顶栏显示状态（滚过 Hero 一半时显示）
const showTopBar = computed(() => scrollTop.value > windowHeight.value * 0.5);

// 背景图逻辑
const activeBackground = computed(() => {
  const images = heroBackgrounds.value;
  if (!images.length) return fallbackBackground;
  return images[backgroundIndex.value % images.length];
});
const currentBackgroundStyle = computed(() => ({
  backgroundImage: `url(${displayedBackground.value || activeBackground.value})`,
}));
const nextBackgroundStyle = computed(() => ({
  backgroundImage: incomingBackground.value ? `url(${incomingBackground.value})` : 'none',
}));

function startBackgroundCycle() {
  stopBackgroundCycle();
  if (heroBackgrounds.value.length <= 1) return;
  backgroundTicker = window.setInterval(() => {
    backgroundIndex.value = (backgroundIndex.value + 1) % heroBackgrounds.value.length;
  }, 10000);
}
function stopBackgroundCycle() {
  if (backgroundTicker) { window.clearInterval(backgroundTicker); backgroundTicker = undefined; }
}
function preloadBackground(url: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => resolve(), 2500);
    img.onload = () => { window.clearTimeout(timer); resolve(); };
    img.onerror = () => { window.clearTimeout(timer); resolve(); };
    img.src = url;
  });
}

watch(activeBackground, async (newBg) => {
  if (!newBg || leaving.value) return;
  if (newBg === displayedBackground.value || isTransitioning.value) return;
  isTransitioning.value = true;
  await preloadBackground(newBg);
  if (leaving.value || activeBackground.value !== newBg) { isTransitioning.value = false; return; }
  displayedBackground.value = newBg;
  isTransitioning.value = false;
});

async function init() {
  await store.bootstrap();
  if (store.config?.splashEnabled === false) showSplash.value = false;
  if (heroBackgrounds.value.length > 1) startBackgroundCycle();
}

function handleOpenPost(slug: string) { router.push({ name: 'BlogDetail', params: { slug } }); }
function handleNavigate(payload: { slug?: string; route?: string }) {
  if (payload.slug) { handleOpenPost(payload.slug); return; }
  if (payload.route) { router.push(payload.route); }
}
function handleComplete() { showSplash.value = false; markSplashSeen(); }
function teardownHomeBackdrop() { leaving.value = true; stopBackgroundCycle(); isTransitioning.value = false; }

onMounted(() => {
  setPageMeta({
    title: store.config?.siteTitle || '翎巡の避风港',
    description: store.config?.heroSubtitle || '翎巡的个人主页、博客、项目记录与网站编年史。',
    type: 'website',
  });
  init();
});
onBeforeRouteLeave(() => { teardownHomeBackdrop(); });
onBeforeUnmount(() => { teardownHomeBackdrop(); });
onUnmounted(() => { stopBackgroundCycle(); });

watch(heroBackgrounds, (images) => {
  backgroundIndex.value = 0;
  displayedBackground.value = images[0] ?? fallbackBackground;
  incomingBackground.value = '';
  if (images.length > 1) startBackgroundCycle();
  else stopBackgroundCycle();
}, { immediate: true });
</script>

<template>
  <div class="home-layout">
    <!-- 背景层 -->
    <div v-if="!leaving" class="home-layout__background" :style="currentBackgroundStyle"></div>
    <div v-if="!leaving" class="home-layout__background home-layout__background--next" :style="nextBackgroundStyle"></div>
    <div v-if="!leaving" class="home-layout__overlay"></div>

    <!-- 左侧固定：通天彻地半露出的黑胶唱片 -->
    <VinylDisc :rotation="vinylRotation" :current-track="currentTrackIndex" />

    <!-- 全局顶栏：当页面滚过第一屏(Hero)的一半时自然淡入 -->
    <Transition name="fade-topbar">
      <SiteTopBar v-show="showTopBar" class="global-topbar" />
    </Transition>

    <!-- 飞行标题（FLIP 动画） -->
    <div
      class="flying-hero-title"
      :class="{ 'is-flying': showTopBar }"
    >
      <h1 class="hero-text">{{ heroTitle || '翎巡の避风港' }}</h1>
    </div>

    <!-- 右侧内容滚动流（目录式体验核心） -->
    <div class="scroll-container" ref="scrollContainer">
      <!-- 0轨: Hero -->
      <section class="snap-section hero-section">
        <HeroSection
          :title="heroTitle"
          :subtitle="heroSubtitle"
          :button-label="heroButton"
          :signature="heroSignature"
          :signatures="heroSignatures"
        />
      </section>

      <!-- 1轨: 个人资料 -->
      <section class="snap-section profile-section">
        <div class="content-wrapper">
          <Skeleton v-if="store.loading" height="200px" border-radius="24px" />
          <ProfileBanner v-else :profile="store.profile" />
        </div>
      </section>

      <!-- 2轨: 博客 -->
      <section class="snap-section blog-section">
        <div class="content-wrapper">
          <Skeleton v-if="store.loading" height="500px" border-radius="24px" />
          <BlogPreviewPanel
            v-else
            :posts="store.publishedPosts"
            @open="handleOpenPost"
          />
        </div>
      </section>

      <!-- 3轨: 友链 -->
      <section class="snap-section links-section">
        <div class="content-wrapper">
          <Skeleton v-if="store.loading" height="500px" border-radius="24px" />
          <HomeHighlights
            v-else
            variant="sidebar"
            :posts="recentPosts"
            :profile="store.profile"
            :config="store.config"
            @navigate="handleNavigate"
          />
        </div>
      </section>

      <!-- 4轨: 时间线入口 -->
      <section class="snap-section timeline-section">
        <div class="content-wrapper content-wrapper--centered">
          <ModernCard variant="gradient" hoverable class="timeline-entry-card">
            <div class="timeline-entry-card__wrapper">
              <div class="timeline-entry-card__icon">
                <AppIcon name="history" :size="32" />
              </div>
              <div class="timeline-entry-card__content">
                <h3>网站编年史</h3>
                <p>记录每一个重要时刻与成长轨迹</p>
              </div>
              <ModernButton variant="primary" icon-right="arrow-right" @click="router.push({ name: 'Timeline' })">
                查看时间线
              </ModernButton>
            </div>
          </ModernCard>
        </div>
      </section>

      <!-- 5轨: 触底弹回触发占位区 -->
      <section class="snap-section dummy-loop-section"></section>
    </div>

    <!-- 轨道指示器 -->
    <TrackIndicator :current-track="currentTrackIndex" />

    <!-- 颜文字弹出 -->
    <KaomojiPop :kaomoji="TRACKS[currentTrackIndex]?.kaomoji ?? ''" :trigger="currentTrackIndex" />

    <!-- SplashScreen -->
    <SplashScreen
      v-if="splashEnabled"
      :visible="showSplash"
      :title="store.config?.siteTitle ?? ''"
      @complete="handleComplete"
    />
  </div>
</template>

<style scoped>
.home-layout {
  display: flex;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  background-color: var(--color-bg-primary, #0a0a0a);
  position: relative;
}

/* 背景层 */
.home-layout__background {
  position: fixed;
  inset: 0;
  z-index: -1000;
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  filter: blur(20px) saturate(1.07);
  transform: scale(1.045);
  transform-origin: center;
}

.home-layout__background--next {
  z-index: -999;
  opacity: 0;
}

.home-layout__background::before {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(180deg,
      rgba(61, 47, 40, 0.35) 0%,
      rgba(107, 84, 71, 0.28) 30%,
      rgba(153, 121, 100, 0.22) 70%,
      rgba(61, 47, 40, 0.32) 100%);
  pointer-events: none;
  z-index: 1;
}

.home-layout__overlay {
  position: fixed;
  inset: 0;
  z-index: -998;
  background: rgba(255, 255, 255, 0.055);
  backdrop-filter: blur(20px) saturate(154%) brightness(1.035);
  -webkit-backdrop-filter: blur(20px) saturate(154%) brightness(1.035);
  pointer-events: none;
}

/* 顶栏 */
.global-topbar {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  z-index: 100;
}

/* 飞行标题 FLIP 动画 */
.flying-hero-title {
  position: fixed;
  top: 50%;
  left: 70%;
  transform: translate(-50%, -50%);
  z-index: 110;
  pointer-events: none;
  transition: all 0.8s cubic-bezier(0.25, 1, 0.5, 1);
}

.hero-text {
  font-family: var(--font-family-title);
  font-size: clamp(2rem, 5vw, 4.5rem);
  font-weight: 900;
  color: var(--color-text-primary, #fff);
  margin: 0;
  letter-spacing: 0.05em;
  text-shadow: 0 10px 30px rgba(0, 0, 0, 0.8);
  transition: font-size 0.8s cubic-bezier(0.25, 1, 0.5, 1);
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

/* 飞到顶栏位置 */
.flying-hero-title.is-flying {
  top: 24px;
  left: 50px;
  transform: translate(0, 0);
  opacity: 0;
}

.flying-hero-title.is-flying .hero-text {
  font-size: 1.5rem;
}

/* 右侧目录式滚动容器 */
.scroll-container {
  position: absolute;
  right: 0;
  top: 0;
  width: 60vw;
  height: 100vh;
  overflow-y: scroll;
  overflow-x: hidden;
  scroll-snap-type: y mandatory;
  z-index: 10;
  scrollbar-width: none;
}

.scroll-container::-webkit-scrollbar {
  display: none;
}

/* 每一屏独立吸附 */
.snap-section {
  width: 100%;
  height: 100vh;
  scroll-snap-align: start;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}

.hero-section {
  padding: 0;
}

.content-wrapper {
  width: 80%;
  max-width: 800px;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
  gap: 2rem;
  padding: 2rem 0;
}

.content-wrapper--centered {
  align-items: center;
  justify-content: center;
}

/* 占位触发区 */
.dummy-loop-section {
  height: 20vh;
  background: transparent;
  scroll-snap-align: none;
}

/* 顶栏渐隐渐现 */
.fade-topbar-enter-active,
.fade-topbar-leave-active {
  transition: opacity 0.5s ease;
}

.fade-topbar-enter-from,
.fade-topbar-leave-to {
  opacity: 0;
}

/* 时间线入口卡片 */
.timeline-entry-card {
  padding: 0 !important;
  max-width: 500px;
  width: 100%;
}

.timeline-entry-card__wrapper {
  display: flex;
  align-items: center;
  gap: var(--spacing-xl);
  padding: var(--spacing-2xl);
}

.timeline-entry-card__icon {
  width: 56px;
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--primary-500), var(--primary-600));
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 0 4px 16px rgba(245, 158, 66, 0.3);
  color: white;
}

.timeline-entry-card__content h3 {
  margin: 0 0 var(--spacing-xs);
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
  background: linear-gradient(135deg, var(--primary-500), var(--primary-600));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.timeline-entry-card__content p {
  margin: 0;
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
  line-height: 1.6;
}

/* 深色模式 */
:global([data-theme="dark"]) .home-layout__background::before {
  background:
    linear-gradient(180deg,
      rgba(20, 17, 14, 0.42) 0%,
      rgba(30, 25, 21, 0.34) 30%,
      rgba(46, 40, 34, 0.24) 70%,
      rgba(24, 20, 17, 0.38) 100%);
}

:global([data-theme="dark"]) .home-layout__overlay {
  background: rgba(0, 0, 0, 0.04);
  backdrop-filter: blur(20px) saturate(148%) brightness(1.02);
}

:global([data-theme="dark"]) .timeline-entry-card__content h3 {
  background: linear-gradient(135deg, var(--color-primary), var(--color-primary-light));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

/* 移动端：单栏布局 */
@media (max-width: 768px) {
  .scroll-container {
    width: 100%;
  }

  .flying-hero-title {
    left: 50%;
  }

  .flying-hero-title.is-flying {
    left: 16px;
  }

  .content-wrapper {
    width: 90%;
    padding: 1rem 0;
  }

  .timeline-entry-card__wrapper {
    flex-direction: column;
    text-align: center;
    padding: var(--spacing-xl);
    gap: var(--spacing-lg);
  }
}
</style>
