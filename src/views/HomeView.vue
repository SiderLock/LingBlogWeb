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

// 右栏滚动容器 ref
const scrollContainerRef = ref<HTMLElement | null>(null);

// 滚动驱动的唱片交互
const { currentTrack, vinylRotation, onScroll, checkLoop, scrollToTrack } = useVinylScroll(scrollContainerRef);

// 顶栏显示状态（轨道 0 隐藏）
const showTopBar = computed(() => currentTrack.value > 0);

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

// 无限循环：滚动到克隆轨道后瞬间跳回
function handleScroll() {
  onScroll();
  checkLoop();
}
</script>

<template>
  <div class="vinyl-home" :class="{ 'vinyl-home--leaving': leaving }">
    <!-- 背景层 -->
    <div v-if="!leaving" class="vinyl-home__background" :style="currentBackgroundStyle"></div>
    <div v-if="!leaving" class="vinyl-home__background vinyl-home__background--next" :style="nextBackgroundStyle"></div>
    <div v-if="!leaving" class="vinyl-home__overlay"></div>

    <!-- 唱片（fixed 定位在左侧） -->
    <VinylDisc :current-track="currentTrack" :vinyl-rotation="vinylRotation" />

    <!-- 顶栏 -->
    <Transition name="topbar-fade">
      <SiteTopBar v-show="showTopBar" />
    </Transition>

    <!-- 浮动标题（FLIP 飞行效果） -->
    <Transition name="title-fly">
      <div
        v-if="heroTitle"
        class="floating-title"
        :class="{ 'floating-title--topbar': showTopBar }"
      >
        <span class="floating-title__text">{{ heroTitle }}</span>
      </div>
    </Transition>

    <!-- 主容器：左右分栏 -->
    <div class="vinyl-home__layout">
      <!-- 左栏：视觉锚点区（留空，唱片在背景层） -->
      <div class="vinyl-home__left" aria-hidden="true"></div>

      <!-- 右栏：滚动内容区 -->
      <div
        ref="scrollContainerRef"
        class="vinyl-home__right"
        @scroll="handleScroll"
      >
        <!-- 轨道 0: Hero -->
        <section class="vinyl-section vinyl-section--hero" data-track="0">
          <HeroSection
            :title="heroTitle"
            :subtitle="heroSubtitle"
            :button-label="heroButton"
            :signature="heroSignature"
            :signatures="heroSignatures"
            @explore="scrollToTrack(1)"
          />
        </section>

        <!-- 轨道 1: 个人信息 -->
        <section class="vinyl-section" data-track="1">
          <div class="vinyl-section__content">
            <Skeleton v-if="store.loading" height="200px" border-radius="24px" />
            <ProfileBanner v-else :profile="store.profile" />
          </div>
        </section>

        <!-- 轨道 2: 博客预览 -->
        <section class="vinyl-section" data-track="2">
          <div class="vinyl-section__content">
            <Skeleton v-if="store.loading" height="500px" border-radius="24px" />
            <BlogPreviewPanel
              v-else
              :posts="store.publishedPosts"
              @open="handleOpenPost"
              @view-all="scrollToTrack(2)"
            />
          </div>
        </section>

        <!-- 轨道 3: 友链 -->
        <section class="vinyl-section" data-track="3">
          <div class="vinyl-section__content">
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

        <!-- 轨道 4: 时间线入口 -->
        <section class="vinyl-section" data-track="4">
          <div class="vinyl-section__content vinyl-section__content--centered">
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

        <!-- 克隆轨道 0（用于无限循环触发） -->
        <section class="vinyl-section vinyl-section--clone" data-track="clone" aria-hidden="true">
          <HeroSection
            :title="heroTitle"
            :subtitle="heroSubtitle"
            :button-label="heroButton"
            :signature="heroSignature"
            :signatures="heroSignatures"
          />
        </section>
      </div>
    </div>

    <!-- 轨道指示器 -->
    <TrackIndicator :current-track="currentTrack" />

    <!-- 颜文字弹出 -->
    <KaomojiPop :kaomoji="TRACKS[currentTrack]?.kaomoji ?? ''" :trigger="currentTrack" />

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
.vinyl-home {
  position: relative;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
}

/* 背景层 */
.vinyl-home__background {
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

.vinyl-home__background--next {
  z-index: -999;
  opacity: 0;
}

.vinyl-home__background::before {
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

.vinyl-home__overlay {
  position: fixed;
  inset: 0;
  z-index: -998;
  background: rgba(255, 255, 255, 0.055);
  backdrop-filter: blur(20px) saturate(154%) brightness(1.035);
  -webkit-backdrop-filter: blur(20px) saturate(154%) brightness(1.035);
  pointer-events: none;
}

/* ===== 左右分栏布局 ===== */
.vinyl-home__layout {
  display: flex;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  position: relative;
  z-index: 10;
}

/* 左栏：视觉锚点区（唱片在此区域露出） */
.vinyl-home__left {
  width: 35%;
  height: 100%;
  flex-shrink: 0;
  pointer-events: none;
}

/* 右栏：滚动内容区 */
.vinyl-home__right {
  width: 65%;
  height: 100%;
  overflow-y: scroll;
  scroll-snap-type: y mandatory;
  scroll-behavior: smooth;
  -webkit-overflow-scrolling: touch;
}

/* 隐藏滚动条但保留功能 */
.vinyl-home__right::-webkit-scrollbar {
  width: 0;
  display: none;
}
.vinyl-home__right {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

/* ===== 轨道 section ===== */
.vinyl-section {
  width: 100%;
  height: 100vh;
  height: 100dvh;
  scroll-snap-align: start;
  scroll-snap-stop: always;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 80px 48px 120px;
  box-sizing: border-box;
  flex-shrink: 0;
}

.vinyl-section--hero {
  padding: 0;
}

.vinyl-section--clone {
  /* 克隆轨道：不可见，仅用于触发循环 */
  opacity: 0;
  pointer-events: none;
  height: 1px;
  min-height: 1px;
  scroll-snap-align: none;
}

.vinyl-section__content {
  width: 100%;
  max-width: 600px;
}

.vinyl-section__content--centered {
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 顶栏淡入淡出 */
.topbar-fade-enter-active,
.topbar-fade-leave-active {
  transition: opacity 0.3s ease, transform 0.3s ease;
}

.topbar-fade-enter-from,
.topbar-fade-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}

/* ===== 浮动标题 FLIP 飞行 ===== */
.floating-title {
  position: fixed;
  z-index: 1001;
  pointer-events: none;
  transition:
    top 0.5s cubic-bezier(0.34, 1.56, 0.64, 1),
    left 0.5s cubic-bezier(0.34, 1.56, 0.64, 1),
    transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1),
    opacity 0.3s ease;

  /* 默认位置：屏幕中心（Hero 标题位置） */
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%) scale(1);
  opacity: 0;
}

.floating-title__text {
  font-family: var(--font-family-title);
  font-size: clamp(2rem, 5vw, 4.5rem);
  font-weight: 800;
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  white-space: nowrap;
}

/* 飞到顶栏位置 */
.floating-title--topbar {
  top: 12px;
  left: 160px;
  transform: translate(0, 0) scale(0.35);
  opacity: 0.9;
}

.floating-title--topbar .floating-title__text {
  font-size: var(--font-size-lg);
}

/* 进入/离开动画 */
.title-fly-enter-active {
  transition: opacity 0.3s ease;
}

.title-fly-leave-active {
  transition: opacity 0.2s ease;
}

.title-fly-enter-from,
.title-fly-leave-to {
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
:global([data-theme="dark"]) .vinyl-home__background::before {
  background:
    linear-gradient(180deg,
      rgba(20, 17, 14, 0.42) 0%,
      rgba(30, 25, 21, 0.34) 30%,
      rgba(46, 40, 34, 0.24) 70%,
      rgba(24, 20, 17, 0.38) 100%);
}

:global([data-theme="dark"]) .vinyl-home__overlay {
  background: rgba(0, 0, 0, 0.04);
  backdrop-filter: blur(20px) saturate(148%) brightness(1.02);
}

:global([data-theme="dark"]) .timeline-entry-card__content h3 {
  background: linear-gradient(135deg, var(--color-primary), var(--color-primary-light));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

/* 移动端：单栏布局，唱片移到底部 */
@media (max-width: 768px) {
  .vinyl-home__left {
    display: none;
  }

  .vinyl-home__right {
    width: 100%;
  }

  .vinyl-section {
    padding: 60px 16px calc(80px + env(safe-area-inset-bottom));
  }

  .timeline-entry-card__wrapper {
    flex-direction: column;
    text-align: center;
    padding: var(--spacing-xl);
    gap: var(--spacing-lg);
  }
}
</style>
