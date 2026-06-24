<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onBeforeRouteLeave, useRouter } from 'vue-router';
import Skeleton from 'primevue/skeleton';
import { useAppStore } from '../stores/app';
import HeroSection from '../components/home/HeroSection.vue';
import BlogPreviewPanel from '../components/home/BlogPreviewPanel.vue';
import ProfileBanner from '../components/home/ProfileBanner.vue';
import HomeHighlights from '../components/home/HomeHighlights.vue';
import KineticString from '../components/home/KineticString.vue';
import MiniChangelog from '../components/home/MiniChangelog.vue';
import TrackIndicator from '../components/home/TrackIndicator.vue';
import KaomojiPop from '../components/home/KaomojiPop.vue';
import SplashScreen from '../components/home/SplashScreen.vue';
import SiteTopBar from '../components/layout/SiteTopBar.vue';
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

// 数据
const heroTitle = computed(() => store.config?.heroTitle ?? '');
const heroSubtitle = computed(() => store.config?.heroSubtitle ?? '');
const heroButton = computed(() => store.config?.heroButtonLabel ?? '');
const heroSignature = computed(() => store.config?.homeSignature ?? '');
const heroSignatures = computed(() => store.config?.homeSignatures ?? []);
const recentPosts = computed(() => store.recentPosts);
const splashEnabled = computed(() => store.config?.splashEnabled ?? false);

// 滚动驱动
const { scrollContainer, currentTrackIndex, scrollTop, windowHeight } = useVinylScroll();

// 飞行标题状态
const heroScrollProgress = computed(() => {
  if (!windowHeight.value) return 0;
  return Math.min(scrollTop.value / windowHeight.value, 1);
});

const flyingTitleStyle = computed(() => {
  const p = heroScrollProgress.value;
  const scale = 1 - p * 0.6;
  // 改用视口单位，确保任何屏幕都能飞到左上角
  const translateX = -p * 30; // vw
  const translateY = -p * 40; // vh
  const opacity = p > 0.85 ? Math.max(0, 1 - (p - 0.85) / 0.15) : 1;
  return {
    transform: `translate(${translateX}vw, ${translateY}vh) scale(${scale})`,
    opacity: String(opacity),
  };
});

const showTopBar = computed(() => heroScrollProgress.value > 0.85);

// 触底大循环：滚过最后一轨时平滑回弹到顶部
watch(scrollTop, (val) => {
  if (!scrollContainer.value || !windowHeight.value) return;
  const maxScroll = scrollContainer.value.scrollHeight - scrollContainer.value.clientHeight;
  if (maxScroll <= 0) return;
  // 滚到 95% 以上时触发回弹
  if (val >= maxScroll * 0.95) {
    scrollContainer.value.scrollTo({ top: 0, behavior: 'smooth' });
  }
});

// 琴弦流光位置
const kineticScrollHeight = computed(() => {
  if (!scrollContainer.value) return 0;
  return scrollContainer.value.scrollHeight - scrollContainer.value.clientHeight;
});

function handleOpenPost(slug: string) { router.push({ name: 'BlogDetail', params: { slug } }); }
function handleNavigate(payload: { slug?: string; route?: string }) {
  if (payload.slug) { handleOpenPost(payload.slug); return; }
  if (payload.route) { router.push(payload.route); }
}
function handleComplete() { showSplash.value = false; markSplashSeen(); }

onMounted(() => {
  setPageMeta({
    title: store.config?.siteTitle || '翎巡の避风港',
    description: store.config?.heroSubtitle || '翎巡的个人主页、博客、项目记录与网站编年史。',
    type: 'website',
  });
  store.bootstrap();
});

onBeforeRouteLeave(() => {});
onBeforeUnmount(() => {});
</script>

<template>
  <div class="home-layout">
    <!-- 流体极光背景层 -->
    <div class="aurora-bg">
      <div class="aurora-orb aurora-orb--1"></div>
      <div class="aurora-orb aurora-orb--2"></div>
      <div class="aurora-orb aurora-orb--3"></div>
      <div class="aurora-orb aurora-orb--4"></div>
    </div>
    <!-- 噪点质感叠加 -->
    <div class="noise-overlay"></div>

    <!-- 左侧 15%：动态琴弦 -->
    <KineticString
      :scroll-top="scrollTop"
      :scroll-height="kineticScrollHeight"
      :current-track="currentTrackIndex"
    />

    <!-- 顶栏（飞行标题接力后淡入） -->
    <Transition name="topbar-fade">
      <SiteTopBar v-show="showTopBar" class="global-topbar" />
    </Transition>

    <!-- 飞行标题（替代 HeroSection 内置标题，避免重叠） -->
    <div
      v-if="heroTitle"
      class="flying-hero-title"
      :style="flyingTitleStyle"
    >
      <h1 class="hero-text">{{ heroTitle }}</h1>
      <p v-if="heroSubtitle" class="hero-subtitle-fly">{{ heroSubtitle }}</p>
    </div>

    <!-- 右侧 85%：滚动内容区 -->
    <div
      ref="scrollContainer"
      class="scroll-container"
    >
      <!-- 轨道 0: Hero（标题由飞行标题接管，HeroSection 只负责背景+签名+CTA） -->
      <section class="snap-section snap-section--hero">
        <HeroSection
          :title="''"
          :subtitle="''"
          :button-label="heroButton"
          :signature="heroSignature"
          :signatures="heroSignatures"
        />
      </section>

      <!-- 轨道 1: 个人信息 -->
      <section class="snap-section">
        <div class="section-content">
          <Skeleton v-if="store.loading" height="200px" border-radius="24px" />
          <ProfileBanner v-else :profile="store.profile" />
        </div>
      </section>

      <!-- 轨道 2: 博客预览 -->
      <section class="snap-section">
        <div class="section-content">
          <Skeleton v-if="store.loading" height="500px" border-radius="24px" />
          <BlogPreviewPanel
            v-else
            :posts="store.publishedPosts"
            @open="handleOpenPost"
          />
        </div>
      </section>

      <!-- 轨道 3: 友链 -->
      <section class="snap-section">
        <div class="section-content">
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

      <!-- 轨道 4: 编年史（微缩日志卡片） -->
      <section class="snap-section">
        <div class="section-content section-content--centered">
          <MiniChangelog />
        </div>
      </section>

      <!-- 触底循环触发占位区 -->
      <section class="snap-section--loop-trigger"></section>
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
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  background: #0a0a0f;
  position: relative;
}

/* ===== 流体极光背景 ===== */
.aurora-bg {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
}

.aurora-orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(70px);
  opacity: 0.4;
  will-change: transform;
}

.aurora-orb--1 {
  top: -10%;
  left: 10%;
  width: 500px;
  height: 500px;
  background: radial-gradient(circle, rgba(245, 158, 66, 0.6), transparent 70%);
  animation: aurora-breath 20s ease-in-out infinite alternate;
}

.aurora-orb--2 {
  top: 40%;
  right: 5%;
  width: 600px;
  height: 600px;
  background: radial-gradient(circle, rgba(120, 60, 180, 0.5), transparent 70%);
  animation: aurora-breath 25s ease-in-out infinite alternate-reverse;
}

.aurora-orb--3 {
  bottom: -10%;
  left: 30%;
  width: 450px;
  height: 450px;
  background: radial-gradient(circle, rgba(255, 138, 128, 0.4), transparent 70%);
  animation: aurora-breath 22s ease-in-out infinite alternate;
  animation-delay: -5s;
}

.aurora-orb--4 {
  top: 20%;
  left: -5%;
  width: 400px;
  height: 400px;
  background: radial-gradient(circle, rgba(100, 80, 200, 0.3), transparent 70%);
  animation: aurora-breath 28s ease-in-out infinite alternate-reverse;
  animation-delay: -10s;
}

@keyframes aurora-breath {
  0% {
    transform: scale(1) translate(0, 0) rotate(0deg);
  }
  100% {
    transform: scale(1.3) translate(40px, -30px) rotate(30deg);
  }
}

/* 噪点质感叠加 */
.noise-overlay {
  position: fixed;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  opacity: 0.03;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)'/%3E%3C/svg%3E");
}

/* ===== 顶栏 ===== */
.global-topbar {
  position: fixed;
  top: 0;
  left: 15%;
  width: 85%;
  z-index: 100;
}

.topbar-fade-enter-active,
.topbar-fade-leave-active {
  transition: opacity 0.5s ease;
}

.topbar-fade-enter-from,
.topbar-fade-leave-to {
  opacity: 0;
}

/* ===== 飞行标题 ===== */
.flying-hero-title {
  position: fixed;
  top: 50%;
  left: 57.5%;
  transform: translate(-50%, -50%);
  z-index: 110;
  pointer-events: none;
  will-change: transform, opacity;
}

.hero-text {
  font-family: var(--font-family-title);
  font-size: clamp(2rem, 5vw, 4.5rem);
  font-weight: 900;
  margin: 0;
  letter-spacing: 0.05em;
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  text-shadow: 0 10px 30px rgba(0, 0, 0, 0.8);
}

.hero-subtitle-fly {
  font-family: var(--font-family-subtitle);
  font-size: clamp(0.9rem, 1.5vw, 1.2rem);
  color: rgba(255, 255, 255, 0.6);
  margin: 0.5rem 0 0;
  text-align: center;
}

/* Hero 轨道特殊处理 */
.snap-section--hero {
  padding: 0;
}

/* ===== 右侧滚动容器 ===== */
.scroll-container {
  position: absolute;
  right: 0;
  top: 0;
  width: 85%;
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

/* 每一屏吸附 */
.snap-section {
  width: 100%;
  height: 100vh;
  scroll-snap-align: start;
  scroll-snap-stop: always;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.section-content {
  width: 80%;
  max-width: 800px;
  max-height: 85vh;
  overflow-y: auto;
  scrollbar-width: none;
  display: flex;
  flex-direction: column;
  gap: 2rem;
  padding: 2rem 0;
}

.section-content::-webkit-scrollbar {
  display: none;
}

/* 暗色背景适配：确保内容可读 */
.section-content :deep(.card) {
  background: rgba(20, 20, 30, 0.6) !important;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.08) !important;
  color: rgba(255, 255, 255, 0.9);
}

.section-content :deep(h2),
.section-content :deep(h3) {
  color: rgba(255, 255, 255, 0.95) !important;
}

.section-content :deep(p) {
  color: rgba(255, 255, 255, 0.7) !important;
}

.section-content--centered {
  align-items: center;
  justify-content: center;
}

/* 移动端 */
@media (max-width: 768px) {
  .scroll-container {
    width: 100%;
  }

  .flying-hero-title {
    left: 50%;
  }

  .section-content {
    width: 90%;
    padding: 1rem 0;
  }
}
</style>
