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
import { useVinylScroll, goToTrack } from '../composables/useVinylScroll';
import { TRACKS } from '../data/tracks';

const router = useRouter();
const store = useAppStore();

// SplashScreen 1小时记忆功能
const SPLASH_STORAGE_KEY = 'splash_last_seen';
const SPLASH_COOLDOWN_MS = 60 * 60 * 1000;

function shouldShowSplash(): boolean {
  if (!store.config?.splashEnabled) return false;
  try {
    const lastSeenStr = localStorage.getItem(SPLASH_STORAGE_KEY);
    if (!lastSeenStr) return true;
    const lastSeen = parseInt(lastSeenStr, 10);
    return Date.now() - lastSeen >= SPLASH_COOLDOWN_MS;
  } catch {
    return true;
  }
}

function markSplashSeen() {
  try { localStorage.setItem(SPLASH_STORAGE_KEY, Date.now().toString()); } catch { /* ignore */ }
}

const showSplash = ref(shouldShowSplash());
const leaving = ref(false);

// 背景图轮播
const backgroundIndex = ref(0);
const displayedBackground = ref('');
const incomingBackground = ref('');
const isTransitioning = ref(false);

const fallbackBackground = 'https://images.unsplash.com/photo-1527443154391-507e9dc6c5cc?auto=format&fit=crop&w=1600&q=80';
let backgroundTicker: number | undefined;

const heroTitle = computed(() => store.config?.heroTitle ?? '');
const heroSubtitle = computed(() => store.config?.heroSubtitle ?? '');
const heroButton = computed(() => store.config?.heroButtonLabel ?? '');
const heroSignature = computed(() => store.config?.homeSignature ?? '');
const heroSignatures = computed(() => store.config?.homeSignatures ?? []);
const recentPosts = computed(() => store.recentPosts);

// 黑胶唱片滚动
const { currentTrack, vinylRotation } = useVinylScroll();

const heroBackgrounds = computed(() => store.heroBackgrounds);
const splashEnabled = computed(() => store.config?.splashEnabled ?? false);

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

// 背景图自动轮播
function startBackgroundCycle() {
  stopBackgroundCycle();
  if (heroBackgrounds.value.length <= 1) return;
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

function preloadBackground(url: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => resolve(), 2500);
    img.onload = () => { window.clearTimeout(timer); resolve(); };
    img.onerror = () => { window.clearTimeout(timer); resolve(); };
    img.src = url;
  });
}

// 背景图切换动画（保留原有逻辑）
watch(activeBackground, async (newBg) => {
  if (!newBg || leaving.value) return;
  if (newBg === displayedBackground.value) return;
  if (isTransitioning.value) return;

  isTransitioning.value = true;
  await preloadBackground(newBg);
  if (leaving.value || activeBackground.value !== newBg) {
    isTransitioning.value = false;
    return;
  }

  displayedBackground.value = newBg;
  isTransitioning.value = false;
});

async function init() {
  await store.bootstrap();
  if (store.config?.splashEnabled === false) {
    showSplash.value = false;
  }
  if (heroBackgrounds.value.length > 1) {
    startBackgroundCycle();
  }
}

function handleOpenPost(slug: string) {
  router.push({ name: 'BlogDetail', params: { slug } });
}

function handleNavigate(payload: { slug?: string; route?: string }) {
  if (payload.slug) { handleOpenPost(payload.slug); return; }
  if (payload.route) { router.push(payload.route); }
}

function handleComplete() {
  showSplash.value = false;
  markSplashSeen();
}

function teardownHomeBackdrop() {
  leaving.value = true;
  stopBackgroundCycle();
  isTransitioning.value = false;
}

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
  <div class="vinyl-home" :class="{ 'vinyl-home--leaving': leaving }">
    <!-- 背景层 -->
    <div v-if="!leaving" class="vinyl-home__background" :style="currentBackgroundStyle"></div>
    <div v-if="!leaving" class="vinyl-home__background vinyl-home__background--next" :style="nextBackgroundStyle"></div>
    <div v-if="!leaving" class="vinyl-home__overlay"></div>

    <!-- 唱片背景 -->
    <VinylDisc :current-track="currentTrack" :vinyl-rotation="vinylRotation" />

    <!-- 顶栏（轨道 0 隐藏） -->
    <Transition name="topbar-fade">
      <SiteTopBar v-show="currentTrack > 0" />
    </Transition>

    <!-- 轨道内容 -->
    <div class="vinyl-home__tracks">
      <!-- 轨道 0: Hero -->
      <section
        class="vinyl-track vinyl-track--hero"
        :class="{ 'vinyl-track--active': currentTrack === 0, 'vinyl-track--inactive': currentTrack !== 0 }"
      >
        <HeroSection
          :title="heroTitle"
          :subtitle="heroSubtitle"
          :button-label="heroButton"
          :signature="heroSignature"
          :signatures="heroSignatures"
          @explore="goToTrack(1)"
        />
      </section>

      <!-- 轨道 1: 个人信息 -->
      <section
        class="vinyl-track"
        :class="{ 'vinyl-track--active': currentTrack === 1, 'vinyl-track--inactive': currentTrack !== 1 }"
      >
        <div class="vinyl-track__content">
          <Skeleton v-if="store.loading" height="200px" border-radius="24px" />
          <ProfileBanner v-else :profile="store.profile" />
        </div>
      </section>

      <!-- 轨道 2: 博客预览 -->
      <section
        class="vinyl-track"
        :class="{ 'vinyl-track--active': currentTrack === 2, 'vinyl-track--inactive': currentTrack !== 2 }"
      >
        <div class="vinyl-track__content">
          <Skeleton v-if="store.loading" height="500px" border-radius="24px" />
          <BlogPreviewPanel
            v-else
            :posts="store.publishedPosts"
            @open="handleOpenPost"
            @view-all="goToTrack(2)"
          />
        </div>
      </section>

      <!-- 轨道 3: 友链 -->
      <section
        class="vinyl-track"
        :class="{ 'vinyl-track--active': currentTrack === 3, 'vinyl-track--inactive': currentTrack !== 3 }"
      >
        <div class="vinyl-track__content">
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
      <section
        class="vinyl-track"
        :class="{ 'vinyl-track--active': currentTrack === 4, 'vinyl-track--inactive': currentTrack !== 4 }"
      >
        <div class="vinyl-track__content vinyl-track__content--centered">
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
      </section>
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

/* 轨道容器 */
.vinyl-home__tracks {
  position: relative;
  z-index: 10;
  height: 100vh;
  height: 100dvh;
}

.vinyl-track {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  padding: 80px 24px 120px;
  padding-right: 40%;
  overflow: hidden;
  opacity: 0;
  transform: translateY(20px);
  transition: opacity 0.4s cubic-bezier(0.4, 0, 0.2, 1), transform 0.4s cubic-bezier(0.4, 0, 0.2, 1);
  pointer-events: none;
  visibility: hidden;
}

.vinyl-track--active {
  opacity: 1;
  transform: translateY(0);
  pointer-events: auto;
  visibility: visible;
}

.vinyl-track--inactive {
  opacity: 0;
  transform: translateY(-20px);
  pointer-events: none;
  visibility: hidden;
}

.vinyl-track--hero {
  padding: 0;
  padding-right: 0;
  justify-content: center;
}

.vinyl-track__content {
  width: 100%;
  max-width: 600px;
  margin: 0;
  padding-left: clamp(24px, 5vw, 80px);
}

.vinyl-track__content--centered {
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

/* 时间线入口卡片 */
.timeline-entry-card {
  padding: 0 !important;
  max-width: 600px;
  width: 100%;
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
  color: white;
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

/* 移动端 */
@media (max-width: 768px) {
  .vinyl-track {
    padding: 60px 16px calc(80px + env(safe-area-inset-bottom));
    padding-right: 16px;
  }

  .timeline-entry-card__wrapper {
    flex-direction: column;
    text-align: center;
    padding: var(--spacing-xl);
    gap: var(--spacing-lg);
  }
}
</style>
