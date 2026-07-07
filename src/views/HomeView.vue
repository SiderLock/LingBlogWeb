<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { onBeforeRouteLeave, useRouter } from 'vue-router';
import Skeleton from 'primevue/skeleton';
import { useAppStore } from '../stores/app';
import HeroSection from '../components/home/HeroSection.vue';
import BlogPreviewPanel from '../components/home/BlogPreviewPanel.vue';
import ProfileBanner from '../components/home/ProfileBanner.vue';
import HomeHighlights from '../components/home/HomeHighlights.vue';
import KineticString from '../components/home/KineticString.vue';
import MiniChangelog from '../components/home/MiniChangelog.vue';
import GithubHeatmap from '../components/home/GithubHeatmap.vue';
import FloatingNavPod from '../components/home/FloatingNavPod.vue';
import SplashScreen from '../components/home/SplashScreen.vue';
import SiteTopBar from '../components/layout/SiteTopBar.vue';
import { setPageMeta } from '../services/seo';
import { useVinylScroll } from '../composables/useVinylScroll';
import { useSpotlight } from '../composables/useSpotlight';
import { useAnimationObserver } from '../composables/useAnimationObserver';
import { useSound } from '../composables/useSound';
import { useLenis } from '../composables/useLenis';
import { animate, scroll, stagger, spring } from 'motion';
import Lenis from 'lenis';

const router = useRouter();
const store = useAppStore();

const SPLASH_STORAGE_KEY = 'splash_last_seen';
const SPLASH_COOLDOWN_MS = 60 * 60 * 1000;
function shouldShowSplash(): boolean {
  if (!store.config?.splashEnabled) return false;
  try {
    const lastSeenStr = localStorage.getItem(SPLASH_STORAGE_KEY);
    if (!lastSeenStr) return true;
    const parsed = Number(lastSeenStr);
    if (!Number.isFinite(parsed)) return true;
    return Date.now() - parsed >= SPLASH_COOLDOWN_MS;
  } catch { return true; }
}
function markSplashSeen() {
  try { localStorage.setItem(SPLASH_STORAGE_KEY, Date.now().toString()); } catch { /* ignore */ }
}
const showSplash = ref(shouldShowSplash());

const heroTitle = computed(() => store.config?.heroTitle ?? '');
const heroSubtitle = computed(() => store.config?.heroSubtitle ?? '');
const heroButton = computed(() => store.config?.heroButtonLabel ?? '');
const heroSignature = computed(() => store.config?.homeSignature ?? '');
const heroSignatures = computed(() => store.config?.homeSignatures ?? []);
const splashEnabled = computed(() => store.config?.splashEnabled ?? false);

// Lenis 滚动物理引擎 — 必须在 useVinylScroll 之前创建 ref，
// 传入 useVinylScroll 供 restoreFromHash 同步引擎状态
const lenisRef = shallowRef<Lenis | null>(null);
const { scrollContainer, currentTrackIndex, scrollTop, windowHeight, restoreFromHash, isRestoring } = useVinylScroll(lenisRef);
// 初始化 Lenis（onMounted 中创建实例并写入 lenisRef）
useLenis(scrollContainer, lenisRef);

const { mouseX, mouseY, isHovering, onMouseMove, onMouseEnter, onMouseLeave } = useSpotlight();

useAnimationObserver(scrollContainer);

const { preloadSounds, play } = useSound();

const flyingTitleEl = ref<HTMLElement>();
const flyingBgEl = ref<HTMLElement>();

// WAAPI 引擎：轨道容器进场动画目标元素
const blogWrapperEl = ref<HTMLElement>();    // 轨道 2: 博客预览
const friendsWrapperEl = ref<HTMLElement>(); // 轨道 3: 友链
const bentoMatrixEl = ref<HTMLElement>();    // 轨道 4: Bento Matrix

function handleBentoSpotlight(e: MouseEvent) {
  // 移动端（无 hover 能力）直接跳过光标追踪，避免状态粘滞和性能损耗
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const el = e.currentTarget as HTMLElement;
  onMouseMove(e, el);
  el.style.setProperty('--mouse-x', mouseX.value);
  el.style.setProperty('--mouse-y', mouseY.value);
  el.style.setProperty('--spotlight-opacity', isHovering.value ? '1' : '0');
}

// 终极优化：motion scroll() GPU 驱动飞行标题 — 替代 40 行手摇贝塞尔计算
let flyingTitleCleanup: (() => void) | undefined;
let flyingBgCleanup: (() => void) | undefined;

function setupFlyingScroll() {
  // 清理上一次绑定（slug 切换 / config 异步加载时重新建立）
  flyingTitleCleanup?.();
  flyingBgCleanup?.();
  flyingTitleCleanup = undefined;
  flyingBgCleanup = undefined;

  if (!scrollContainer.value || !flyingTitleEl.value || !flyingBgEl.value) return;

  // 滚动范围：0 到一屏高度（与原始 p = scrollTop / windowHeight 一致）
  const endOffset = `${scrollContainer.value.clientHeight}px` as `${number}px`;
  // easeInOutQuart 的三次贝塞尔近似
  const easeInOutQuart: [number, number, number, number] = [0.76, 0, 0.24, 1];

  // 飞行标题：缩放 + 上移 + 字距收窄 + 透明度淡出
  flyingTitleCleanup = scroll(
    animate(flyingTitleEl.value, {
      transform: [
        'translate(-50%, -50%) translate(0, 0vh) scale(1)',
        'translate(-50%, -50%) translate(0, -45vh) scale(0.18)',
      ],
      letterSpacing: ['0.1em', '0.04em'],
      opacity: [1, 1, 0],
    }, { ease: easeInOutQuart }),
    { container: scrollContainer.value, offset: ['0px', endOffset] },
  );

  // 毛玻璃底座：尺寸收缩 + 上移 + 旋转 + 透明度淡入淡出
  flyingBgCleanup = scroll(
    animate(flyingBgEl.value, {
      width: ['600px', '200px'],
      height: ['80px', '44px'],
      borderRadius: ['36px', '20px'],
      transform: [
        'translate(-50%, -50%) translate(0, 0vh) rotate(0deg)',
        'translate(-50%, -50%) translate(0, -45vh) rotate(-8deg)',
      ],
      opacity: [0, 1, 0],
    }, { ease: easeInOutQuart }),
    { container: scrollContainer.value, offset: ['0px', endOffset] },
  );
}

// 顶栏：飞出去时 50% 淡入，飞回来时 50% 淡出——双向交叉
const showTopBar = computed(() => {
  if (!windowHeight.value) return false;
  return scrollTop.value / windowHeight.value > 0.5;
});

// 滚动方向追踪
const isScrolling = ref(false);
const scrollDirection = ref<'up' | 'down' | 'idle'>('idle');
let scrollTimer: number | undefined;
let lastScrollTop = 0;

watch(scrollTop, (val) => {
  isScrolling.value = true;
  scrollDirection.value = val > lastScrollTop ? 'down' : 'up';
  lastScrollTop = val;

  if (scrollTimer) clearTimeout(scrollTimer);
  scrollTimer = window.setTimeout(() => {
    isScrolling.value = false;
    scrollDirection.value = 'idle';
  }, 150);
});

// 果冻回弹：到达最后一轨后继续滑，触发弹性回顶
const isBouncing = ref(false);

// 果冻缓动：先快后慢，带轻微过冲
function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

watch(scrollTop, (val) => {
  if (!windowHeight.value || !lenisRef.value) return;
  const lastTrackTop = 4 * windowHeight.value;
  if (val < lastTrackTop) return;
  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  const extraThreshold = isMobile ? windowHeight.value * 0.33 : windowHeight.value;
  if (val > lastTrackTop + extraThreshold && !isBouncing.value) {
    isBouncing.value = true;
    lenisRef.value.scrollTo(0, {
      duration: 1.2,
      easing: easeOutBack,
      onComplete: () => {
        isBouncing.value = false;
      },
    });
  }
});

// 快捷舱导航
function scrollToTrack(index: number) {
  if (!windowHeight.value || !lenisRef.value) return;
  lenisRef.value.scrollTo(index * windowHeight.value, {
    duration: 1.0,
    easing: (t: number) => 1 - Math.pow(1 - t, 4), // easeOutQuart
  });
}

const kineticScrollHeight = computed(() => {
  if (!scrollContainer.value) return 0;
  return scrollContainer.value.scrollHeight - scrollContainer.value.clientHeight;
});

function handleOpenPost(slug: string) { router.push({ name: 'BlogDetail', params: { slug } }); }
function handleComplete() { showSplash.value = false; markSplashSeen(); }

// View Transitions API 导航
function navigateWithTransition(path: string) {
  if (!document.startViewTransition) {
    router.push(path);
    return;
  }
  document.startViewTransition(async () => {
    await router.push(path);
    await nextTick();
  });
}

onMounted(() => {
  setPageMeta({
    title: store.config?.siteTitle || '翎巡の避风港',
    description: store.config?.heroSubtitle || '翎巡的个人主页、博客、项目记录与网站编年史。',
    type: 'website',
  });
  store.bootstrap();
  preloadSounds();
  play('startup');
  // 从 URL hash 恢复轨道
  requestAnimationFrame(() => restoreFromHash());
  // 首屏建立飞行标题滚动驱动动画（config 异步加载后通过 watch 重建）
  nextTick(() => setupFlyingScroll());

  // JS 轨道吸附：替代 CSS scroll-snap，由 Lenis 驱动物理吸附
  // 滚动停止 150ms 后自动吸附到最近轨道
  let snapTimer: number | undefined;
  let isProgrammaticScroll = false;

  lenisRef.value?.on('scroll', () => {
    // 程序化滚动（吸附/回弹/恢复）期间不触发吸附
    if (isProgrammaticScroll || isRestoring.value || isBouncing.value) return;

    if (snapTimer) clearTimeout(snapTimer);
    snapTimer = window.setTimeout(() => {
      if (!windowHeight.value || !lenisRef.value) return;
      const currentScroll = lenisRef.value.scroll;
      const nearestTrack = Math.round(currentScroll / windowHeight.value);
      const clampedTrack = Math.min(Math.max(nearestTrack, 0), 4);
      const targetScroll = clampedTrack * windowHeight.value;

      // 偏移 > 5px 才触发吸附，避免微小抖动
      if (Math.abs(currentScroll - targetScroll) > 5) {
        isProgrammaticScroll = true;
        lenisRef.value.scrollTo(targetScroll, {
          duration: 0.4,
          easing: (t: number) => 1 - Math.pow(1 - t, 4), // easeOutQuart
          onComplete: () => { isProgrammaticScroll = false; },
        });
      }
    }, 150);
  });
});

// 轨道切换时播放音效
watch(currentTrackIndex, () => {
  play('trackSwitch');
});

// WAAPI 引擎：轨道容器进场/退场动画
// 保留 currentTrackIndex 响应式触发（与 scroll-snap 精准对齐），
// 用 motion animate() 替代 CSS transition 执行实际动画（获得 WAAPI 硬件加速）
watch(currentTrackIndex, (newIndex, oldIndex) => {
  const enter = { opacity: [0, 1], y: [80, 0], scale: [0.95, 1] };
  const exit = { opacity: 0, y: 80, scale: 0.95 };
  const springEnter = { type: spring, stiffness: 200, damping: 26 };
  const quickExit = { duration: 0.3 };

  // === 进场：新轨道容器 ===
  if (newIndex === 2 && blogWrapperEl.value) {
    animate(blogWrapperEl.value, enter, springEnter);
  } else if (newIndex === 3 && friendsWrapperEl.value) {
    animate(friendsWrapperEl.value, enter, springEnter);
  } else if (newIndex === 4 && bentoMatrixEl.value) {
    // Bento Matrix：容器淡入 + 卡片交错弹簧进场
    animate(bentoMatrixEl.value, { opacity: [0, 1] }, { duration: 0.3 });
    const cards = bentoMatrixEl.value.querySelectorAll('.bento-card');
    animate(
      cards,
      { opacity: [0, 1], y: [60, 0], scale: [0.95, 1] },
      { delay: stagger(0.1), type: spring, stiffness: 300, damping: 20 }
    );
  }

  // === 退场：旧轨道容器 ===
  if (oldIndex === 2 && blogWrapperEl.value) {
    animate(blogWrapperEl.value, exit, quickExit);
  } else if (oldIndex === 3 && friendsWrapperEl.value) {
    animate(friendsWrapperEl.value, exit, quickExit);
  } else if (oldIndex === 4 && bentoMatrixEl.value) {
    animate(bentoMatrixEl.value, { opacity: 0 }, quickExit);
    // 重置卡片状态，以便下次进场时交错动画重新播放
    const cards = bentoMatrixEl.value.querySelectorAll('.bento-card');
    animate(cards, { opacity: 0, y: 60, scale: 0.95 }, { duration: 0 });
  }
});

onBeforeRouteLeave(() => {});
onBeforeUnmount(() => {
  flyingTitleCleanup?.();
  flyingBgCleanup?.();
});

// config 异步加载后 heroTitle 变为可用，重建飞行标题滚动绑定
watch(heroTitle, () => {
  nextTick(() => setupFlyingScroll());
});
</script>

<template>
  <div class="home-layout">
    <div class="aurora-bg">
      <div class="aurora-orb aurora-orb--1" data-animate></div>
      <div class="aurora-orb aurora-orb--2" data-animate></div>
      <div class="aurora-orb aurora-orb--3" data-animate></div>
      <div class="aurora-orb aurora-orb--4" data-animate></div>
    </div>
    <div class="noise-overlay"></div>

    <KineticString
      :scroll-top="scrollTop"
      :scroll-height="kineticScrollHeight"
      :current-track="currentTrackIndex"
      :is-bouncing="isBouncing"
    />

    <Transition name="topbar-fade">
      <SiteTopBar v-show="showTopBar" class="global-topbar" />
    </Transition>

    <!-- 飞行标题 + 毛玻璃底座 -->
    <div v-if="heroTitle" ref="flyingTitleEl" class="flying-hero-title">
      <div ref="flyingBgEl" class="flying-hero-bg"></div>
      <h1 class="hero-text">{{ heroTitle }}</h1>
    </div>

    <div ref="scrollContainer" class="scroll-container">
      <!-- 轨道 0: Hero -->
      <section class="snap-section">
        <div class="track-watermark" aria-hidden="true">WEL_COME</div>
        <HeroSection
          :title="''"
          :subtitle="heroSubtitle"
          :button-label="heroButton"
          :signature="heroSignature"
          :signatures="heroSignatures"
        />
      </section>

      <!-- 轨道 1: 个人信息 -->
      <section class="snap-section snap-section--profile">
        <Skeleton v-if="store.loading" height="200px" border-radius="24px" />
        <ProfileBanner v-else :profile="store.profile" />
      </section>

      <!-- 轨道 2: 博客预览 -->
      <section class="snap-section">
        <div class="track-watermark" aria-hidden="true">BL.___.OG</div>
        <div ref="blogWrapperEl" class="modern-wrapper">
          <Skeleton v-if="store.loading" height="min(500px, 60dvh)" border-radius="24px" />
          <BlogPreviewPanel
            v-else
            :posts="store.publishedPosts"
            @open="handleOpenPost"
            @view-all="navigateWithTransition('/blog')"
          />
        </div>
      </section>

      <!-- 轨道 3: 友链 -->
      <section class="snap-section">
        <div class="track-watermark" aria-hidden="true">FRI__ENDS</div>
        <div ref="friendsWrapperEl" class="modern-wrapper">
          <Skeleton v-if="store.loading" height="min(500px, 60dvh)" border-radius="24px" />
          <HomeHighlights
            v-else
            :profile="store.profile"
          />
        </div>
      </section>

      <!-- 轨道 4: 编年史中控台 (Bento Matrix) -->
      <section class="snap-section history-section">
        <div class="track-watermark" aria-hidden="true">CHRONICLE</div>

        <div ref="bentoMatrixEl" class="bento-matrix">
          <!-- 左侧大卡：微缩日志终端 -->
          <div class="bento-card bento-terminal spotlight-card"
            @mousemove="handleBentoSpotlight"
            @mouseenter="onMouseEnter"
            @mouseleave="onMouseLeave"
          >
            <MiniChangelog />
          </div>

          <!-- 右上方：活跃度雷达 -->
          <div class="bento-card bento-radar spotlight-card"
            @mousemove="handleBentoSpotlight"
            @mouseenter="onMouseEnter"
            @mouseleave="onMouseLeave"
          >
            <GithubHeatmap />
          </div>

          <!-- 右下方：时光机跃迁引擎 -->
          <div class="bento-card bento-portal spotlight-card"
            @click="navigateWithTransition('/timeline')"
            @mousemove="handleBentoSpotlight"
            @mouseenter="onMouseEnter"
            @mouseleave="onMouseLeave"
          >
            <div class="portal-content">
              <h3>启动时光机</h3>
              <p>进入完整编年史</p>
            </div>
            <div class="portal-arrow">➔</div>
          </div>
        </div>
      </section>

      <!-- 回弹触发区：提供额外滚动空间 -->
      <section class="snap-section dummy-loop-section"></section>
    </div>

    <TrackIndicator :current-track="Math.min(currentTrackIndex, 4)" />
    <FloatingNavPod
      :current-track="Math.min(currentTrackIndex, 4)"
      :is-scrolling="isScrolling"
      :scroll-direction="scrollDirection"
      @navigate="scrollToTrack"
    />

    <SplashScreen v-if="splashEnabled" :visible="showSplash" :title="store.config?.siteTitle ?? ''" @complete="handleComplete" />
  </div>
</template>

<style scoped>
.home-layout {
  width: 100vw;
  height: 100vh; /* 旧设备兜底 */
  height: 100dvh; /* 现代移动端完美适配地址栏 */
  overflow: hidden;
  position: relative;
}

/* ===== 日照金山 深度色彩优化 ===== */
.aurora-bg {
  position: fixed;
  inset: -10%;
  z-index: 0;
  pointer-events: none;
}
.aurora-orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(30px);
  will-change: transform;
}
.aurora-orb--1 {
  top: 10%; left: 15%; width: 50vw; height: 50vw;
  background: radial-gradient(circle, var(--aurora-1), transparent 85%);
  animation: aurora-flow-1 25s ease-in-out infinite alternate;
}
.aurora-orb--2 {
  top: 40%; right: 5%; width: 60vw; height: 60vw;
  background: radial-gradient(circle, var(--aurora-2), transparent 85%);
  animation: aurora-flow-2 30s ease-in-out infinite alternate-reverse;
}
.aurora-orb--3 {
  bottom: -5%; left: 35%; width: 40vw; height: 40vw;
  background: radial-gradient(circle, var(--aurora-3), transparent 85%);
  animation: aurora-flow-3 20s ease-in-out infinite alternate;
}
.aurora-orb--4 {
  top: 15%; right: 40%; width: 45vw; height: 45vw;
  background: radial-gradient(circle, var(--aurora-4), transparent 85%);
  animation: aurora-flow-4 28s ease-in-out infinite alternate-reverse;
}

@keyframes aurora-flow-1 {
  0%   { transform: scale(1) translate(0, 0) rotate(0deg); }
  33%  { transform: scale(1.1) translate(4vw, 2vh) rotate(8deg); }
  66%  { transform: scale(0.95) translate(-2vw, 4vh) rotate(-5deg); }
  100% { transform: scale(1.15) translate(5vw, -4vh) rotate(15deg); }
}

@keyframes aurora-flow-2 {
  0%   { transform: scale(1) translate(0, 0) rotate(0deg); }
  33%  { transform: scale(1.08) translate(-3vw, -3vh) rotate(-10deg); }
  66%  { transform: scale(1.12) translate(4vw, 2vh) rotate(6deg); }
  100% { transform: scale(0.9) translate(-5vw, 3vh) rotate(-15deg); }
}

@keyframes aurora-flow-3 {
  0%   { transform: scale(1) translate(0, 0) rotate(0deg); }
  33%  { transform: scale(1.05) translate(3vw, -2vh) rotate(5deg); }
  66%  { transform: scale(1.1) translate(-4vw, -3vh) rotate(-8deg); }
  100% { transform: scale(0.95) translate(3vw, 4vh) rotate(10deg); }
}

@keyframes aurora-flow-4 {
  0%   { transform: scale(1) translate(0, 0) rotate(0deg); }
  33%  { transform: scale(0.92) translate(-3vw, 3vh) rotate(-7deg); }
  66%  { transform: scale(1.08) translate(2vw, -4vh) rotate(10deg); }
  100% { transform: scale(1.12) translate(4vw, 2vh) rotate(-12deg); }
}

.noise-overlay {
  position: fixed;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  opacity: 0.04;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)'/%3E%3C/svg%3E");
}

/* ===== 飞行标题 ===== */
.flying-hero-title {
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: var(--z-sticky);
  pointer-events: none;
  will-change: transform, opacity, letter-spacing;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0; /* 初始隐藏，由滚动驱动回调控制显示 */
}

/* 飞行毛玻璃底座：跟随标题飞到顶栏位置变成胶囊底 */
.flying-hero-bg {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background: var(--bg-glass);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
  border: 1px solid var(--border-glass);
  box-shadow: var(--shadow-glass);
  pointer-events: none;
  will-change: transform, opacity, width, height, border-radius;
}

.hero-text {
  font-size: clamp(3rem, 6vw, 5rem);
  font-weight: 900;
  color: var(--text-main);
  margin: 0;
  letter-spacing: 0.1em;
  text-shadow: 0 10px 30px var(--border-glass);
  transition: letter-spacing 0.1s linear;
  position: relative;
  z-index: 1;
}

/* ===== 核心滚动流 ===== */
.scroll-container {
  position: absolute;
  right: 0;
  top: 0;
  width: 86%;
  height: 100vh; /* 旧设备兜底 */
  height: 100dvh; /* 现代移动端完美适配地址栏 */
  overflow-y: scroll;
  overflow-x: hidden;
  /* scroll-snap-type 已移除，由 Lenis JS 吸附逻辑接管 */
  z-index: 10;
  scrollbar-width: none;
}
.scroll-container::-webkit-scrollbar { display: none; }

.snap-section {
  position: relative;
  width: 100%;
  height: 100vh; /* 旧设备兜底 */
  height: 100dvh; /* 现代移动端完美适配地址栏 */
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  /* 浏览器跳过视口外 section 的渲染/布局/绘制，
     contain-intrinsic-size 的 auto 关键字让浏览器在首次渲染后
     记住实际尺寸作为占位，避免滚动条跳动 */
  content-visibility: auto;
  contain-intrinsic-size: auto 100dvh;
}

/* 回弹触发区：不占满一屏，覆盖 content-visibility 避免占位高度错误 */
.dummy-loop-section {
  height: 1px;
  content-visibility: visible;
  contain-intrinsic-size: auto 1px;
}

/* 轨道 1 个人信息：全宽内容，去掉水印 */
.snap-section--profile {
  padding: 0 8%;
  overflow: hidden;
}

/* ===== 高级玻璃卡片容器 ===== */
.modern-wrapper {
  width: 80%;
  max-width: 900px;
  background: var(--bg-glass);
  border: 1px solid var(--border-glass);
  border-radius: 24px;
  padding: 2.5rem;
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  opacity: 0; /* 初始隐藏，由 motion animate() 接管进场动画 */
  box-shadow: var(--shadow-glass);
}

/* ===== 编年史 Bento Matrix ===== */
.history-section {
  position: relative;
  overflow: hidden;
}

/* 巨型视差水印 */
.track-watermark {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  font-size: 15vw;
  font-family: 'JetBrains Mono', monospace;
  font-weight: 900;
  color: var(--text-main);
  opacity: 0.03;
  pointer-events: none;
  white-space: nowrap;
  user-select: none;
  z-index: 0;
}

/* 便当盒排版 */
.bento-matrix {
  position: relative;
  z-index: 10;
  width: 90%;
  max-width: 1000px;
  display: grid;
  grid-template-columns: 1.5fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: 20px;
  opacity: 0; /* 初始隐藏，由 motion animate() 接管进场动画 */
}

/* 基础卡片样式 */
.bento-card {
  background: var(--bg-glass);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
  border: 1px solid var(--border-glass);
  border-radius: 24px;
  padding: 24px;
  box-shadow: var(--shadow-glass);
  transition: all 0.4s var(--ease-jelly);
}

@media (hover: hover) and (pointer: fine) {
  .bento-card:hover {
    border-color: var(--border-glass-hover);
    box-shadow: var(--shadow-glass);
  }
}

/* 左侧大卡：纵跨两行 */
.bento-terminal {
  grid-row: 1 / 3;
  grid-column: 1 / 2;
  padding: 0;
  overflow: hidden;
}

/* 右上方：活跃度雷达 */
.bento-radar {
  grid-row: 1 / 2;
  grid-column: 2 / 3;
  display: flex;
  align-items: center;
  gap: 16px;
  overflow: hidden;
}

/* 右下方：时光机跃迁引擎 */
.bento-portal {
  grid-row: 2 / 3;
  grid-column: 2 / 3;
  cursor: pointer;
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  background: linear-gradient(135deg, var(--bg-glass), rgba(245, 158, 66, 0.08));
  position: relative;
  overflow: hidden;
  view-transition-name: timeline-space-expansion;
}

.bento-portal::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 80% 80%, rgba(245, 158, 66, 0.15), transparent 60%);
  opacity: 0;
  transition: opacity 0.5s ease;
}

@media (hover: hover) and (pointer: fine) {
  .bento-portal:hover {
    border-color: rgba(245, 158, 66, 0.4);
    transform: scale(1.02);
    box-shadow: 0 15px 40px rgba(245, 158, 66, 0.15);
  }

  .bento-portal:hover::before {
    opacity: 1;
  }
}

/* 移动端用 :active 替代 hover，给按压反馈 */
@media (hover: none) {
  .bento-portal:active {
    transform: scale(0.98);
    background: rgba(245, 158, 66, 0.15);
  }
}

.bento-portal:active {
  transform: scale(0.98);
}

.portal-content {
  position: relative;
  z-index: 1;
}

.portal-content h3 {
  font-family: 'JetBrains Mono', monospace;
  font-size: 1.3rem;
  font-weight: 700;
  color: var(--text-main);
  margin: 0 0 8px;
}

.portal-content p {
  font-size: 0.9rem;
  color: var(--text-muted);
  margin: 0;
}

.portal-arrow {
  font-size: 2.5rem;
  color: rgba(245, 158, 66, 0.6);
  transition: all 0.4s var(--ease-jelly);
  position: relative;
  z-index: 1;
}

@media (hover: hover) and (pointer: fine) {
  .bento-portal:hover .portal-arrow {
    color: rgba(245, 158, 66, 1);
    transform: translateX(8px);
    text-shadow: 0 0 20px rgba(245, 158, 66, 0.5);
  }
}

/* 移动端响应式 */
@media (max-width: 768px) {
  /* 极光背景降级：减少模糊半径、隐藏 3/4 号球 */
  .aurora-orb { filter: blur(40px); }
  .aurora-orb--3, .aurora-orb--4 { display: none; }

  /* 滚动容器全宽 */
  .scroll-container { width: 100%; }

  /* snap-section 允许内容超出时滚动 */
  .snap-section {
    height: auto;
    min-height: 100dvh;
    padding: 60px 16px 40px;
  }

  /* 轨道 0 Hero：居中 */
  .snap-section:first-child {
    align-items: center;
    justify-content: center;
  }

  /* 轨道 1 Profile：置顶 */
  .snap-section--profile {
    align-items: flex-start;
    padding: 60px 16px 40px;
    overflow: visible;
  }

  /* 轨道 2 Blog / 轨道 3 Friends：居中 */
  .snap-section:nth-child(3),
  .snap-section:nth-child(4) {
    align-items: center;
  }

  /* 轨道 4 Chronicle：居中 */
  .history-section {
    align-items: center;
  }

  /* 玻璃卡片容器：全宽 + 紧凑内边距 */
  .modern-wrapper {
    width: 100%;
    max-width: none;
    padding: 1.25rem;
    border-radius: 20px;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    background: var(--bg-glass-strong);
    border-color: var(--border-glass);
    box-shadow: var(--shadow-glass);
  }

  /* 移动端关闭 bento-card 毛玻璃，避免 GPU 合成卡顿 */
  .bento-card {
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    background: var(--bg-glass-strong);
  }

  /* 编年史 Bento Matrix：单列堆叠，紧凑间距 */
  .bento-matrix {
    grid-template-columns: 1fr;
    grid-template-rows: auto auto auto;
    width: 100%;
    max-width: none;
    gap: 12px;
  }

  .bento-terminal,
  .bento-radar,
  .bento-portal {
    grid-row: auto;
    grid-column: auto;
    min-height: 160px;
  }

  .bento-terminal {
    min-height: 220px;
  }

  .track-watermark {
    font-size: 18vw;
  }

  .portal-content h3 {
    font-size: 1.1rem;
  }
}

.global-topbar { position: fixed; top: 0; left: 0; width: 100%; z-index: var(--z-sticky); }
.topbar-fade-enter-active, .topbar-fade-leave-active { transition: opacity 0.5s ease; }
.topbar-fade-enter-from, .topbar-fade-leave-to { opacity: 0; }
</style>
