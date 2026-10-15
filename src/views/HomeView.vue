<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';
import { useViewTransition } from '@/composables/useViewTransition';
import { useAppStore } from '../stores/app';
import { useTopbarStore } from '../stores/topbar';
import HeroSection from '../components/home/HeroSection.vue';
import LoadNotice from '../components/common/LoadNotice.vue';
import ProfileBanner from '../components/home/ProfileBanner.vue';
import HomeChroniclePreview from '../components/home/HomeChroniclePreview.vue';
import KineticString from '../components/home/KineticString.vue';
import FloatingNavPod from '../components/home/FloatingNavPod.vue';
import TrackWatermark from '../components/home/TrackWatermark.vue';
import { setPageMeta } from '../services/seo';
import { useKineticScroll } from '../composables/useKineticScroll';
import { useMotionLifecycle } from '../composables/useMotionLifecycle';
import { useAnimationObserver } from '../composables/useAnimationObserver';
import { useLenis } from '../composables/useLenis';
import { useAuroraScroll } from '../composables/useAuroraScroll';
import { resolveContactLinks } from '../utils/contactLinks';
import { trackRealignTarget } from '../utils/trackGeometry';
import { TRACKS } from '../data/tracks';
import { resolveTrackMotion } from '../utils/trackMotion';
import { GITHUB_HEATMAP_URL } from '../data/homeMedia';
import type Lenis from 'lenis';

const loadBlogPreviewPanel = () => import('../components/home/BlogPreviewPanel.vue');
const loadHomeHighlights = () => import('../components/home/HomeHighlights.vue');
const loadSplashScreen = () => import('../components/home/SplashScreen.vue');

const BlogPreviewPanel = defineAsyncComponent(loadBlogPreviewPanel);
const HomeHighlights = defineAsyncComponent(loadHomeHighlights);
const SplashScreen = defineAsyncComponent(loadSplashScreen);

// 两个异步轨道 chunk 在加载期即开始取：dev 的模块瀑布/生产构建的 chunk
// 解析不再落在用户第一次滚动的关键路径上（求值发生在开屏期，对用户不可见）。
void loadBlogPreviewPanel();
void loadHomeHighlights();

let motionModulePromise: Promise<typeof import('motion')> | undefined;
function loadMotion() {
  motionModulePromise ??= import('motion');
  return motionModulePromise;
}
// 页面加载即开始预载 motion 模块（与开屏动画并行）——
// 旧实现把首次 import 留在首滚关键路径上，是第一次滚动卡顿的来源之一。
void loadMotion();

const router = useRouter();
const store = useAppStore();
const motionLifecycle = useMotionLifecycle();
motionLifecycle.start();
const { navigateWithTransition, startCoverTransition } = useViewTransition(router);

const SPLASH_STORAGE_KEY = 'splash_last_seen';
const SPLASH_COOLDOWN_MS = 60 * 60 * 1000;

/**
 * 是否处于"可以放开屏"的冷却窗口。
 *
 * 只看本地冷却，**不读 store.config**：config 是异步拉取的，HomeView setup 时
 * 几乎必然还是 null。旧实现把 `store.config?.splashEnabled` 也塞进这个同步判断，
 * 于是 showSplash 首次求值就永久锁成 false——开屏能不能出现变成一场
 * "模块加载 vs 接口返回"的竞速，本地跑通常直接跳过。
 * 现在改为：冷却期内先放行，config 到达后若明确关闭再撤回（见下方 watch）。
 */
function isSplashWithinCooldown(): boolean {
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
const showSplash = ref(isSplashWithinCooldown());
const splashRevealing = ref(false);

// config 到达后校正：站点明确关掉开屏时撤下，且不写冷却（下次仍可放开屏）
watch(
  () => store.config?.splashEnabled,
  (enabled) => {
    if (enabled === false && showSplash.value) {
      showSplash.value = false;
      splashRevealing.value = false;
    }
  },
);

const heroTitle = computed(() => store.config?.heroTitle ?? '');
const heroSubtitle = computed(() => store.config?.heroSubtitle ?? '');
const heroSignatures = computed(() => store.config?.homeSignatures ?? []);
const pageCopy = computed(() => store.resolvedPageCopy);
const motionPaused = computed(() => motionLifecycle.reducedMotion.value || !motionLifecycle.documentVisible.value);

// Lenis 滚动物理引擎 — 必须在 useKineticScroll 之前创建 ref，
// 传入 useKineticScroll 供 restoreFromHash 同步引擎状态
const lenisRef = shallowRef<Lenis | null>(null);
const { scrollContainer, currentTrackIndex, scrollTop, windowHeight, onScrollUpdate, restoreFromHash, isRestoring, getTrackBounds, getTrackTop, invalidateTrackBounds } = useKineticScroll(lenisRef, restoreViewportPosition);
// 初始化 Lenis（onMounted 中创建实例并写入 lenisRef）
const { startRaf: startLenisRaf } = useLenis(scrollContainer, lenisRef, onScrollUpdate);

// 滚动联动分区极光：光斑位置随轨道进度插值，静止时零动画零开销；
// 轨道色层透明度也由它按滚动进度驱动，主题色随光区平移连续混合。
const auroraOrb1 = ref<HTMLElement | null>(null);
const auroraOrb2 = ref<HTMLElement | null>(null);
const auroraOrb3 = ref<HTMLElement | null>(null);
const trackLayerEls: (HTMLElement | null)[] = [];
function setTrackLayerEl(id: number, el: unknown) {
  trackLayerEls[id] = el instanceof HTMLElement ? el : null;
}
const auroraScroll = useAuroraScroll(scrollContainer, scrollTop, windowHeight, [auroraOrb1, auroraOrb2, auroraOrb3], trackLayerEls);

// 只挂载首屏和相邻的个人信息轨道；其余轨道在切换开始时预热并永久保留。
const mountedTracks = ref([true, true, false, false, false]);
let globalUiPrewarmTimer: number | undefined;
const warmedImages = new Map<string, HTMLImageElement>();

function warmImage(url: string | undefined, priority: 'high' | 'low' = 'low') {
  if (!url || typeof Image === 'undefined' || warmedImages.has(url)) return;
  const image = new Image();
  image.decoding = 'async';
  image.fetchPriority = priority;
  image.src = url;
  warmedImages.set(url, image);
}

function activateTrack(index: number) {
  if (mountedTracks.value[index]) return;
  mountedTracks.value[index] = true;
  if (index === 2) void loadBlogPreviewPanel();
  if (index === 3) void loadHomeHighlights();
}

// 轨道内容异步挂载会改变各 snap-section 高度，极光进度映射与逐帧
// 轨道判定都依赖几何缓存，需要一并重建。
watch(mountedTracks, () => {
  void nextTick(() => {
    invalidateTrackBounds();
    auroraScroll.refreshGeometry();
  });
}, { deep: true });

function prefetchTrack(index: number) {
  if (index === 2) void loadBlogPreviewPanel();
  if (index === 3) void loadHomeHighlights();
}

function prepareTrack(index: number) {
  if (index < 0 || index > 4) return;

  // 向下跳轨时必须补齐所有前序轨道，避免直达友链后博客仍是空容器。
  for (let trackIndex = 0; trackIndex <= index; trackIndex += 1) {
    activateTrack(trackIndex);
  }

  if (index > 0) {
    // 第一次离开 Hero 时利用 1s 切轨窗口预热后续 WAAPI 引擎。
    void loadMotion();
  }

  // 仅预取下一轨代码，不提前挂载更远的 DOM。
  prefetchTrack(index + 1);
}

function prewarmGlobalUi() {
  // 用户首次切轨进行中则让路：博客轨的重 DOM 挂载（组件初始化 + 图片解码）
  // 不能与转场动画抢同一批帧——旧实现在固定 1200ms 触发，与首滚高概率相撞。
  if (isTransitioning.value) {
    globalUiPrewarmTimer = window.setTimeout(prewarmGlobalUi, 500);
    return;
  }
  void loadMotion();
  // 欢迎动画稳定后在空闲阶段挂载博客轨，图片解码与组件初始化先于用户抵达。
  prepareTrack(2);
  prewarmTimelineHeatmap();
}

/**
 * 预热编年史页的贡献热力图。
 *
 * 那张图走 /api/media/github-heatmap（同源、服务端已缓存），但它挂在编年史页的
 * 组件里，只有路由过去才开始加载——实测切到 /timeline 时过渡已经放完、页面上还挂着
 * "Loading GitHub Data..." 占位，等图到了才填进去，观感就是"先看到半个空页面"。
 * 在首页空闲阶段先把它拉进 HTTP 缓存，抵达时就是现成的。
 */
let heatmapPrewarmed = false;
function prewarmTimelineHeatmap() {
  if (heatmapPrewarmed || typeof Image === 'undefined') return;
  heatmapPrewarmed = true;
  const image = new Image();
  image.decoding = 'async';
  image.src = GITHUB_HEATMAP_URL;
}

prepareTrack(currentTrackIndex.value);

useAnimationObserver(scrollContainer);

// 修复：将标题容器、文字、底座彻底拆分，避免嵌套缩放导致的微缩 Bug
const flyingTitleEl = ref<HTMLElement>();
const flyingTextEl = ref<HTMLElement>();
const flyingBgEl = ref<HTMLElement>();
let heroGeometryObserver: ResizeObserver | undefined;

// WAAPI 引擎：轨道容器进场动画目标元素
const blogWrapperEl = ref<HTMLElement>();    // 轨道 2: 博客预览
const friendsWrapperEl = ref<HTMLElement>(); // 轨道 3: 友链
const bentoMatrixEl = ref<HTMLElement>();    // 轨道 4: Bento Matrix

// 飞行标题：直接用 scrollTop 控制（绕开 motion scroll() 与 Lenis 的兼容问题）
let flyingTitleCleanup: (() => void) | undefined;
let flyingTextCleanup: (() => void) | undefined;
let flyingBgCleanup: (() => void) | undefined;

function stopFlyingScroll() {
  flyingTitleCleanup?.();
  flyingTextCleanup?.();
  flyingBgCleanup?.();
  flyingTitleCleanup = undefined;
  flyingTextCleanup = undefined;
  flyingBgCleanup = undefined;
}

/**
 * 把飞行标题的静止位对齐到 HeroSection 预留的标题槽（[data-flip-target]）。
 *
 * 之前两边各写各的：HeroSection 里留一个槽，飞行标题另按 CSS 百分比定位
 * （桌面 calc(50% + clamp(...))、移动端写死 34%）。那些值是按某个内容高度猜的，
 * 而 hero 内容由 flex 垂直居中、高度又随问候语文案 / 副标题 / 安全区 / 视口变化，
 * 于是必然漂移。实测四个视口三个错位：
 *   桌面 1440 偏低 48px、桌面 1280 偏低 40px、移动 390 偏高 36px（压住问候语那行）。
 * 只有 360 恰好对上。
 *
 * 改为直接量槽的中心：wrapper 是 position: fixed，所以 top 就是视口坐标；
 * 再加上当前 scrollTop 换算回轨道 0 的坐标系，中途测量也不会偏。
 * 量不到就保留 CSS 里的原值兜底，不会把布局写坏。
 */
function syncFlyingRestTop() {
  const title = flyingTitleEl.value;
  const slot = scrollContainer.value?.querySelector('[data-flip-target]') as HTMLElement | null;
  if (!title || !slot) return;
  const rect = slot.getBoundingClientRect();
  if (rect.height <= 0) return; // 槽还没参与布局，别写入 0
  // 横向也跟随真实版心，长标题换行后把实际高度留回文档流。
  title.style.setProperty('--flying-rest-left', (rect.left + rect.width / 2) + 'px');
  title.style.setProperty('--flying-rest-width', rect.width + 'px');
  const textHeight = flyingTextEl.value?.offsetHeight;
  if (textHeight) slot.style.minHeight = textHeight + 'px';
  const alignedRect = slot.getBoundingClientRect();
  const center = alignedRect.top + alignedRect.height / 2 + (scrollContainer.value?.scrollTop ?? 0);
  title.style.setProperty('--flying-rest-top', `${Math.round(center)}px`);
}

function setupFlyingScroll() {
  stopFlyingScroll();
  syncFlyingRestTop();

  if (!scrollContainer.value || !flyingTitleEl.value || !flyingTextEl.value || !flyingBgEl.value) return;
  if (motionLifecycle.reducedMotion.value || !motionLifecycle.documentVisible.value) return;

  const containerHeight = scrollContainer.value.clientHeight;

  // easeInOutQuart 缓动函数
  function easeInOutQuart(t: number): number {
    return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
  }

  // 飞行标题核心：scrollTop → 进度 → 各元素样式
  function applyFlyingStyles() {
    if (!scrollContainer.value || !flyingTitleEl.value || !flyingTextEl.value || !flyingBgEl.value) return;
    const scrollTop = scrollContainer.value.scrollTop;
    const p = containerHeight > 0 ? Math.min(scrollTop / containerHeight, 1) : 0;
    const ease = easeInOutQuart(p);

    // A. 容器：上移 + 淡出
    // 标题初始位置略高于视口中心；按实际容器高度计算行程，末端仍落在顶栏附近。
    const translateY = -ease * containerHeight * 0.38;
    const opacity = p < 0.66 ? 1 : Math.max(0, 1 - (p - 0.66) / 0.34);
    flyingTitleEl.value.style.transform = `translate(-50%, -50%) translateY(${translateY}px)`;
    flyingTitleEl.value.style.opacity = String(opacity);

    // B. 文本：仅缩放（letterSpacing 由 CSS 固定 0.1em，不再逐帧修改避免 Reflow）
    const scale = 1 - ease * 0.72;
    flyingTextEl.value.style.transform = `scale(${scale})`;

    // C. 毛玻璃底座：transform scale 代替 width/height 修改（避免 Reflow）
    // 初始尺寸 width: 500px / height: 80px 写死在 CSS 中，scale 等比缩小
    const scaleX = (500 - ease * 320) / 500;
    const scaleY = (80 - ease * 40) / 80;
    const bgRotate = -ease * 6;
    let bgOpacity = 0;
    if (p > 0.1 && p <= 0.4) bgOpacity = (p - 0.1) / 0.3;
    else if (p > 0.4 && p <= 0.7) bgOpacity = 1;
    else if (p > 0.7) bgOpacity = Math.max(0, 1 - (p - 0.7) / 0.3);
    flyingBgEl.value.style.transform = `translate(-50%, -50%) rotate(${bgRotate}deg) scale(${scaleX}, ${scaleY})`;
    flyingBgEl.value.style.opacity = String(bgOpacity);
  }

  // rAF 节流：避免 scroll 事件高频触发导致的主线程阻塞（匹配 ScrollProgress/ReadingToolbar 约定）
  let flyingScrollRafId: number | undefined;
  function throttledApplyFlyingStyles() {
    if (flyingScrollRafId !== undefined) return;
    flyingScrollRafId = requestAnimationFrame(() => {
      flyingScrollRafId = undefined;
      applyFlyingStyles();
    });
  }

  // 监听 scrollContainer 的 scroll 事件（Lenis 的 scrollTo 会触发原生 scroll 事件）
  const container = scrollContainer.value;
  container.addEventListener('scroll', throttledApplyFlyingStyles, { passive: true });
  // 首屏立即应用一次
  applyFlyingStyles();

  // cleanup：取消待执行的 rAF + 移除事件监听
  flyingTitleCleanup = () => {
    if (flyingScrollRafId !== undefined) {
      cancelAnimationFrame(flyingScrollRafId);
      flyingScrollRafId = undefined;
    }
    container.removeEventListener('scroll', throttledApplyFlyingStyles);
  };
}

// === 核心升维：Lenis 全屏阻尼劫持器 (Discrete Track Engine) ===
const isBouncing = ref(false);
const isTransitioning = ref(false); // 响应式：传递给 FloatingNavPod 驱动切轨动效
// 目标轨道：用户动作的意图落点。内容显隐（is-shown）由它声明式驱动——
// 跨多轨跳转途中扫过的中间轨道不会被误点亮，动画被打断也不会卡住内容。
const targetTrackIndex = ref(currentTrackIndex.value);
// 诗行分镜等目标轨落定、开屏撤下再起拍；跨轨途中不播放途经轨道。
const activePoemTrack = computed(() =>
  showSplash.value || isTransitioning.value || isRestoring.value
    || targetTrackIndex.value !== currentTrackIndex.value
    ? -1
    : targetTrackIndex.value,
);
const topbarStore = useTopbarStore();
watch([currentTrackIndex, activePoemTrack], ([index, active]) => {
  topbarStore.setHomeTrack(index, active === index);
}, { immediate: true });
onBeforeUnmount(() => { topbarStore.homeReady = false; });
let wheelAccumulator = 0; // 累计滚轮偏移量，防误触
let lastWheelTime = 0; // 最后一次有效滚动的时间戳，用于硬性冷却
let transitionSettleTimer: number | undefined;

// 上翻"轻抬"曲线：起始释放快（页面轻盈抬起），尾段指数级柔和收拢，
// 没有三次缓动那种"被拉住"的拖沓尾巴。
function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

function clearTransitionSettleTimer() {
  if (transitionSettleTimer === undefined) return;
  window.clearTimeout(transitionSettleTimer);
  transitionSettleTimer = undefined;
}

function settleTrackTransition(delay: number, after?: () => void) {
  clearTransitionSettleTimer();
  transitionSettleTimer = window.setTimeout(() => {
    transitionSettleTimer = undefined;
    after?.();
    isTransitioning.value = false;
    wheelAccumulator = 0;
  }, delay);
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  return 1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/**
 * 切轨落点复核：飞行途中的几何漂移在这里补齐。
 *
 * 落点目标是起飞前现测的，但飞行途中几何会变——移动端地址栏收起/展开会改
 * `dvh`，每条轨道（`min-height: 100dvh`）随之下移，落点于是停在目标轨顶上方
 * 一截：视口中心已经进轨、轨道判定与标签也对得上，但屏幕顶还露着上一轨的
 * 内容（水印、卡片边缘）。落地后按现测几何复核一次，偏差超过阈值就补一小段
 * 收尾动画。reduced-motion 下不做——那时本来就不该再有位移动画。
 *
 * @returns 是否补了动画（调用方据此延长输入锁，别让纠正动画被手势打断）
 */
function realignToTrack(index: number): boolean {
  const container = scrollContainer.value;
  if (!container || !lenisRef.value) return false;
  if (isBouncing.value || isRestoring.value || motionLifecycle.reducedMotion.value) return false;
  const target = trackRealignTarget(getTrackTop(index), container.scrollTop);
  if (target === null) return false;
  lenisRef.value.resize();
  lenisRef.value.scrollTo(target, { force: true, duration: 0.26, easing: easeOutQuart });
  startLenisRaf();
  return true;
}

/** 横竖屏重排后仍停在意图轨；保留轨内阅读偏移，不沿用旧的绝对像素落点。 */
function restoreViewportPosition(previousOffset: number) {
  const lenis = lenisRef.value;
  if (!lenis || !scrollContainer.value || isRestoring.value) return;
  const index = targetTrackIndex.value;
  const bounds = getTrackBounds()[index];
  if (!bounds) return;
  const offset = isTransitioning.value || isBouncing.value ? 0 : previousOffset;
  const target = bounds.top + Math.min(offset, Math.max(0, bounds.height - windowHeight.value));
  clearTransitionSettleTimer();
  isTransitioning.value = false;
  isBouncing.value = false;
  wheelAccumulator = 0;
  lenis.resize();
  lenis.scrollTo(target, { immediate: true, force: true });
  onScrollUpdate(target);
  setupFlyingScroll();
  auroraScroll.refreshGeometry();
}

// 执行精准轨道跳跃（交给 Lenis 做动画）
function executeTrackSwitch(direction: number) {
  if (!windowHeight.value || !lenisRef.value) return;
  const nextTrack = currentTrackIndex.value + direction;

  if (nextTrack >= 0 && nextTrack <= 4) {
    prepareTrack(nextTrack);
    // 目标几何必须现测：bounds 缓存可能在懒挂载/字体/图片落定前生成，
    // 过期值会把切轨送到错误位置（实测曾把轨道 1 算成 168px）。
    // 用户手势级离散切换每次多一次布局读取，相对动画成本可忽略。
    invalidateTrackBounds();
    clearTransitionSettleTimer();
    isTransitioning.value = true;
    targetTrackIndex.value = nextTrack;
    playTrackTransition(nextTrack, currentTrackIndex.value);
    const isMovingUp = direction < 0;
    // wrapper/content 共用固定视口时，Lenis 的 ResizeObserver 看不到子轨增高。
    // 在离散导航前刷新上限，避免短屏目标被旧 limit 截在上一轨。
    lenisRef.value.resize();
    lenisRef.value.scrollTo(getTrackTop(nextTrack), {
      force: true, // Lenis 已 stop()，程序化滚动必须显式 force
      // 上翻"轻抬"：expo 快释放 + 软着陆，比下翻更迅捷，无迟滞感；
      // 下翻保持 quart 的"沉降"重量感。
      duration: isMovingUp ? 0.76 : 0.94,
      easing: isMovingUp ? easeOutExpo : easeOutQuart,
      onComplete: () => {
        const corrected = realignToTrack(nextTrack);
        settleTrackTransition(isMovingUp ? (corrected ? 380 : 120) : (corrected ? 460 : 240));
      },
    });
    startLenisRaf();
  } else if (nextTrack > 4 && !isBouncing.value) {
    // 触发果冻回弹
    isBouncing.value = true;
    isTransitioning.value = true;
    clearTransitionSettleTimer();
    targetTrackIndex.value = 0;
    playTrackTransition(0, currentTrackIndex.value);
    lenisRef.value.scrollTo(0, {
      force: true,
      duration: 1.2,
      easing: easeOutBack,
      onComplete: () => {
        settleTrackTransition(200, () => { isBouncing.value = false; });
      },
    });
    startLenisRaf();
  }
}

function getCurrentTrackScrollRange() {
  const bounds = getTrackBounds();
  const index = currentTrackIndex.value;
  const bound = bounds[index];
  if (!bound) return null;
  const viewport = windowHeight.value || window.innerHeight;
  return {
    min: bound.top,
    max: Math.max(bound.top, bound.bottom - viewport),
    scrollable: bound.height > viewport + 1,
  };
}

function scrollWithinTrack(deltaY: number): boolean {
  const container = scrollContainer.value;
  const range = getCurrentTrackScrollRange();
  if (!container || !range || !range.scrollable) return false;
  if (deltaY > 0 && container.scrollTop < range.max - 0.5) {
    container.scrollTop = Math.min(range.max, container.scrollTop + deltaY);
    return true;
  }
  if (deltaY < 0 && container.scrollTop > range.min + 0.5) {
    container.scrollTop = Math.max(range.min, container.scrollTop + deltaY);
    return true;
  }
  return false;
}

// 劫持鼠标滚轮
function handleDiscreteWheel(e: WheelEvent) {
  abortRehearsal(); // 用户真实滚轮优先：中止彩排，避免输入锁吞掉第一滚
  if (!lenisRef.value || isBouncing.value || isRestoring.value) return;
  if (isTransitioning.value) return; // 动画期间锁死输入

  // 当当前轨道内容高于视口时，先在该轨道内自由滚动，滚到边界后再切轨。
  if (scrollWithinTrack(e.deltaY)) return;

  const now = performance.now();
  // 核心优化：强制 800ms 的硬性冷却期，防止触摸板长惯性连续触发
  if (now - lastWheelTime < 800) {
    wheelAccumulator = 0; // 清空期间累积的废弃事件
    return;
  }

  wheelAccumulator += e.deltaY;

  // 阈值 40px，突破阈值视为"拨动一次"
  if (Math.abs(wheelAccumulator) > 40) {
    const direction = wheelAccumulator > 0 ? 1 : -1;
    wheelAccumulator = 0;
    lastWheelTime = now; // 记录时间戳
    executeTrackSwitch(direction);
  }
}

// === 移动端触摸手势引擎 ===
// 与 .scroll-container 的 touch-action: pan-x pinch-zoom 配合分工：
// 浏览器只接管横向平移与捏合缩放，竖向滚动完全归本引擎。
// 1) 首次越过死区即锁定轴向：横滑交还原生（轨道内横向滚动区可用）；
// 2) 竖滑先"跟手"——轨道内容高于视口时在本轨内逐帧滚动，抬手按速度
//    惯性外推（Lenis 执行并夹紧在本轨边界内）；
// 3) 拖到轨道边界继续拉才累积切轨意图，轻弹（速度达标）可提前触发；
// 4) 双指捏合完全放行，缩放是无障碍能力，不劫持。
const TOUCH_AXIS_SLOP = 10;       // px：轴向判定死区，过滤轻微误触
const TOUCH_SWITCH_DISTANCE = 56; // px：边界外继续拖拽触发切轨的距离
const TOUCH_FLICK_VELOCITY = 0.5; // px/ms：轻弹切轨的速度阈值
const TOUCH_COOLDOWN_MS = 480;    // 触屏冷却：比滚轮短，连续翻页更跟手

interface TouchGesture {
  startX: number;
  startY: number;
  lastY: number;
  axis: 'undecided' | 'vertical' | 'horizontal';
  inTrack: boolean;      // 本段手势是否发生过轨道内跟手滚动
  edgeDistance: number;  // 触到轨道边界后继续拖拽的累计位移
  samples: Array<{ t: number; y: number }>; // 抬手速度采样窗口
}
let touchGesture: TouchGesture | null = null;
let lastTouchSwitchTime = 0;

function getRecentFlickVelocity(gesture: TouchGesture): number {
  const now = performance.now();
  // 只看最近 ~120ms 的采样：早期慢速移动不该稀释松手瞬间的速度
  const recent = gesture.samples.filter((sample) => now - sample.t <= 120);
  if (recent.length < 2) return 0;
  const first = recent[0];
  const last = recent[recent.length - 1];
  const dt = last.t - first.t;
  return dt > 0 ? (first.y - last.y) / dt : 0; // 正值 = 向上轻弹
}

function handleTouchStart(e: TouchEvent) {
  // 双指落下：让位给捏合缩放，当前手势作废
  if (e.touches.length > 1) {
    touchGesture = null;
    return;
  }
  abortRehearsal(); // 用户真实触摸优先：中止彩排，避免输入锁吞掉第一滑
  // 新触摸立即冻结进行中的惯性滑行，避免旧动画吃掉新手势的首段位移
  if (lenisRef.value && scrollContainer.value && !isRestoring.value && !isTransitioning.value && !isBouncing.value) {
    lenisRef.value.scrollTo(scrollContainer.value.scrollTop, { immediate: true, force: true });
  }
  const touch = e.touches[0];
  touchGesture = {
    startX: touch.clientX,
    startY: touch.clientY,
    lastY: touch.clientY,
    axis: 'undecided',
    inTrack: false,
    edgeDistance: 0,
    samples: [{ t: performance.now(), y: touch.clientY }],
  };
  // 手势起点重测轨道几何：轨内滚动范围与切轨边界都依赖它
  invalidateTrackBounds();
  wheelAccumulator = 0;
}

function handleTouchMove(e: TouchEvent) {
  if (!touchGesture || e.touches.length > 1) return;
  const gesture = touchGesture;
  const touch = e.touches[0];
  const dx = touch.clientX - gesture.startX;
  const dy = touch.clientY - gesture.startY;

  // 轴向锁定：越过死区前不表态，之后整段手势固定轴向
  if (gesture.axis === 'undecided') {
    if (Math.abs(dx) < TOUCH_AXIS_SLOP && Math.abs(dy) < TOUCH_AXIS_SLOP) return;
    gesture.axis = Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical';
  }
  if (gesture.axis === 'horizontal') return; // 横向平移交还浏览器

  // 竖向由本引擎全权接管（touch-action 已禁原生竖向滚动，此处兜底）
  e.preventDefault();
  if (!lenisRef.value || isBouncing.value || isRestoring.value || isTransitioning.value) return;

  const now = performance.now();
  gesture.samples.push({ t: now, y: touch.clientY });
  if (gesture.samples.length > 6) gesture.samples.shift();

  const stepDelta = gesture.lastY - touch.clientY; // 正值 = 手指上滑
  gesture.lastY = touch.clientY;

  // 轨道内容高于视口：先在本轨内跟手滚动
  if (scrollWithinTrack(stepDelta)) {
    gesture.inTrack = true;
    gesture.edgeDistance = 0;
    return;
  }

  // 已在轨道边界：继续拖拽累积切轨意图；轻弹（速度达标）可提前触发
  if (now - lastTouchSwitchTime < TOUCH_COOLDOWN_MS) return;
  gesture.edgeDistance += stepDelta;
  const velocity = getRecentFlickVelocity(gesture);
  const distanceReached = Math.abs(gesture.edgeDistance) >= TOUCH_SWITCH_DISTANCE;
  const flickReached = Math.abs(velocity) >= TOUCH_FLICK_VELOCITY && Math.abs(gesture.edgeDistance) >= 18;
  if (distanceReached || flickReached) {
    lastTouchSwitchTime = now;
    touchGesture = null; // 手势已消费，同段触摸不再重复切轨
    executeTrackSwitch(gesture.edgeDistance > 0 ? 1 : -1);
  }
}

function handleTouchEnd(e: TouchEvent) {
  const gesture = touchGesture;
  touchGesture = null;
  if (!gesture || gesture.axis !== 'vertical' || e.touches.length > 0) return;
  // 轨道内跟手滚动结束后：按抬手速度惯性外推，夹紧在本轨范围内滑行
  if (!gesture.inTrack || !lenisRef.value || !scrollContainer.value) return;
  if (isTransitioning.value || isBouncing.value || isRestoring.value) return;

  const range = getCurrentTrackScrollRange();
  if (!range || !range.scrollable) return;
  const velocity = getRecentFlickVelocity(gesture);
  if (Math.abs(velocity) < 0.25) return; // 停住再松手：无需惯性

  // 物理外推 v²/2a（a ≈ 2.4 px/ms²），落点夹紧在本轨边界内
  const projected = scrollContainer.value.scrollTop + (velocity * Math.abs(velocity)) / (2 * 2.4);
  const target = Math.min(range.max, Math.max(range.min, projected));
  if (Math.abs(target - scrollContainer.value.scrollTop) < 2) return;
  lenisRef.value.scrollTo(target, { duration: 0.55, easing: easeOutQuart, force: true });
  startLenisRaf();
}

function handleTouchCancel() {
  touchGesture = null;
}

// 快捷舱导航
const route = useRoute();
function followTrackHash() {
  const index = TRACKS.findIndex(track => `#${track.slug}` === window.location.hash);
  if (index < 0 || index === currentTrackIndex.value || (isTransitioning.value && index === targetTrackIndex.value)) return;
  scrollToTrack(index);
}
watch(() => route.hash, followTrackHash);

function scrollToTrack(index: number) {
  if (!windowHeight.value || !lenisRef.value) return;
  const direction = Math.sign(index - currentTrackIndex.value);
  if (direction === 0) return;
  prepareTrack(index);
  // 同 executeTrackSwitch：跨轨跳跃目标必须基于现测几何
  invalidateTrackBounds();
  clearTransitionSettleTimer();
  isTransitioning.value = true;
  targetTrackIndex.value = index;
  playTrackTransition(index, currentTrackIndex.value);
  const distance = Math.abs(index - currentTrackIndex.value);
  const isMovingUp = direction < 0;
  lenisRef.value.resize();
  lenisRef.value.scrollTo(getTrackTop(index), {
    force: true,
    duration: Math.min(1.08, (isMovingUp ? 0.68 : 0.86) + Math.max(0, distance - 1) * 0.1),
    easing: isMovingUp ? easeOutExpo : easeOutQuart,
    onComplete: () => {
      const corrected = realignToTrack(index);
      settleTrackTransition(isMovingUp ? (corrected ? 380 : 120) : (corrected ? 440 : 220));
    },
  });
  startLenisRaf();
}

// === 开屏隐形彩排：把"第一次滚动"的全部冷启动开销搬到开屏期 ===
// splash 完全不透明，期间真实执行一次 0→1→0 翻页：Lenis 动画循环、
// 轨道几何、aurora/KineticString 逐帧写入、Vue 重渲染、轨道 1 内容的
// 首次光栅化与 JIT 编译全部预热。无 splash 时退化为 2px 隐形微动。
let rehearseTimer: number | undefined;
let rehearseFailSafe: number | undefined;
let rehearseActive = false;

/**
 * 彩排是一次"幻影滚动"：它会把视图真实地拉到轨道 1 再拉回来。
 * 用户在此期间发起的真实输入（触摸/滚轮/跳过开屏）必须立即接管——
 * 否则 isTransitioning 的输入锁会吃掉跳过开屏后的前几下滑动，
 * 而且彩排中途穿越轨道 1 会把 URL hash 写成 #profile，看起来就像
 * "滑到博客轨时标签显示成了 #profile、页面却下不去"。
 */
function finishRehearsal() {
  rehearseActive = false;
  if (rehearseFailSafe !== undefined) {
    window.clearTimeout(rehearseFailSafe);
    rehearseFailSafe = undefined;
  }
  isTransitioning.value = false;
  isRestoring.value = false;
}

function abortRehearsal() {
  if (!rehearseActive && rehearseTimer === undefined) return;
  if (rehearseTimer !== undefined) {
    window.clearTimeout(rehearseTimer);
    rehearseTimer = undefined;
  }
  rehearseActive = false;
  if (rehearseFailSafe !== undefined) {
    window.clearTimeout(rehearseFailSafe);
    rehearseFailSafe = undefined;
  }
  // 立即回到欢迎轨顶：彩排可能正把视图拽在半路，真实手势要从确定位置起步
  if (lenisRef.value && scrollContainer.value) {
    lenisRef.value.scrollTo(0, { immediate: true, force: true });
  }
  onScrollUpdate(0);
  isTransitioning.value = false;
  isRestoring.value = false;
}

function rehearseScrollPipeline() {
  rehearseTimer = undefined;
  if (!lenisRef.value || !scrollContainer.value) return;
  if (motionLifecycle.reducedMotion.value || !motionLifecycle.documentVisible.value) return;
  if (lastWheelTime !== 0 || scrollContainer.value.scrollTop > 5) return; // 用户已操作

  const covered = showSplash.value;
  const target = covered ? getTrackTop(1) : 2;
  rehearseActive = true;
  isTransitioning.value = true;
  // 彩排期间穿越轨道会触发 hash 同步（#profile 一闪而过）；
  // isRestoring 抑制这批写入，落定后轨道回到 0 不会留下多余变更。
  isRestoring.value = true;
  // 兜底：任何路径下都不留下输入锁
  rehearseFailSafe = window.setTimeout(() => {
    finishRehearsal();
  }, 2600);
  lenisRef.value.scrollTo(target, {
    force: true,
    duration: covered ? 0.4 : 0.3,
    easing: easeOutExpo,
    onComplete: () => {
      lenisRef.value?.scrollTo(0, {
        force: true,
        duration: covered ? 0.5 : 0.2,
        easing: easeOutExpo,
        onComplete: () => {
          finishRehearsal();
        },
      });
      startLenisRaf();
    },
  });
  startLenisRaf();
}

// 揭幕提前（用户跳过 splash）时，未完成的彩排立即归零，避免被看见；
// 同时释放输入锁——旧实现只回滚位置，锁还挂着，接下来的滑动会被静默吃掉。
watch(splashRevealing, (revealing) => {
  if (!revealing) return;
  abortRehearsal();
});

// 滚动方向追踪
const isScrolling = ref(false);
const scrollDirection = ref<'up' | 'down' | 'idle'>('idle');
let scrollTimer: number | undefined;
let lastScrollTop = 0;

watch(scrollTop, (val) => {
  const newDirection = val > lastScrollTop ? 'down' : (val < lastScrollTop ? 'up' : scrollDirection.value);
  lastScrollTop = val;

  // 仅在值变化时赋值，减少 Vue 响应式触发
  if (!isScrolling.value) isScrolling.value = true;
  if (scrollDirection.value !== newDirection) scrollDirection.value = newDirection;

  if (scrollTimer) clearTimeout(scrollTimer);
  scrollTimer = window.setTimeout(() => {
    isScrolling.value = false;
    scrollDirection.value = 'idle';
  }, 150);
});

// 果冻回弹状态 + 离散轨道引擎已在上方定义

// 转场期间挂起全站 backdrop-filter：背景在动时，每块玻璃都要逐帧重采样
// 并重新模糊其后方区域，是翻页像素级开销的大头（软光栅/GPU 通吃）。
// 运动本身遮蔽玻璃质感的短暂缺失，落定后立即恢复。
watch(isTransitioning, (moving) => {
  document.documentElement.classList.toggle('home-moving', moving);
});

const kineticScrollHeight = computed(() => {
  if (!scrollContainer.value) return 0;
  return scrollContainer.value.scrollHeight - scrollContainer.value.clientHeight;
});

// scrollTop 以 ref 本体传给 KineticString（普通对象包裹绕过模板自动解包）：
// 模板不再逐帧读取 scrollTop 值，Home/KineticString 退出每帧 vdom diff。
const scrollSource = { scrollTop };

// 详细介绍文章：按 profile.aboutPostSlug 从已发布列表解析。
// 解析不到（文章被删/下架）时传 null，档案轨道不渲染跳转按钮，
// 避免"配置仍在、游客点了 404"的悬空引用
const aboutPost = computed(() => {
  const slug = store.profile?.aboutPostSlug;
  if (!slug) return null;
  return store.publishedPosts.find((post) => post.slug === slug) ?? null;
});

function handleOpenPost(slug: string, coverEl: HTMLElement | null) {
  startCoverTransition(slug, coverEl);
}
function handleSplashReveal() {
  splashRevealing.value = true;
}
function handleComplete() {
  showSplash.value = false;
  splashRevealing.value = false;
  markSplashSeen();
}

// === 键盘切轨 ===
// 纯键盘用户此前只有 FloatingNavPod 一个入口。方向键在首页不切轨（留给
// 轨内横滑区与阅读），这里补 PageDown/PageUp/Home/End——轨内竖滚本就被
// 滚轮引擎接管，这几颗键不会与内容滚动抢语义。
function handleTrackKeydown(event: KeyboardEvent) {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target as HTMLElement | null;
  if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
  if (showSplash.value || isTransitioning.value || isBouncing.value) return;

  if (event.key === 'PageDown') {
    event.preventDefault();
    executeTrackSwitch(1);
  } else if (event.key === 'PageUp') {
    event.preventDefault();
    executeTrackSwitch(-1);
  } else if (event.key === 'Home' && currentTrackIndex.value !== 0) {
    event.preventDefault();
    scrollToTrack(0);
  } else if (event.key === 'End' && currentTrackIndex.value !== 4) {
    event.preventDefault();
    scrollToTrack(4);
  }
}

onMounted(() => {
  setPageMeta({
    title: store.config?.siteTitle || '翎巡の避风港',
    description: store.config?.heroSubtitle || '翎巡的个人主页、博客、项目记录与网站编年史。',
    type: 'website',
  });
  store.bootstrap();
  // 从 URL hash 恢复轨道
  requestAnimationFrame(() => restoreFromHash());
  // 首屏建立飞行标题滚动驱动动画（config 异步加载后通过 watch 重建）
  nextTick(() => setupFlyingScroll());
  void document.fonts.ready.then(() => syncFlyingRestTop());
  const heroContent = scrollContainer.value?.querySelector('.hero__content');
  if (heroContent && typeof ResizeObserver !== 'undefined') {
    heroGeometryObserver = new ResizeObserver(syncFlyingRestTop);
    heroGeometryObserver.observe(heroContent);
  }
  // 视口变化统一由 useKineticScroll 回调恢复轨道并重建飞行标题的几何。
  // 避开首次切轨热路径：首屏稳定后预取并隐藏挂载顶栏，同时预热 WAAPI 模块。
  globalUiPrewarmTimer = window.setTimeout(prewarmGlobalUi, 1200);
  // 开屏彩排：splash 揭幕（~2.8s，含逐字入场与稳定阅读）前完成，用户第一次滚动零冷启动。
  rehearseTimer = window.setTimeout(rehearseScrollPipeline, 700);
  // 离散轨道引擎：wheel 劫持 + 触摸手势引擎通过模板事件绑定（触摸为非被动监听）
  window.addEventListener('keydown', handleTrackKeydown);
  window.addEventListener('hashchange', followTrackHash);
});

watch(currentTrackIndex, (index) => prepareTrack(index));

// 利用 1s 切轨时间预热下一轨道图片，减少第三方握手和解码造成的空白等待。
watch(
  [currentTrackIndex, () => store.profile],
  ([index, profile]) => {
    warmImage(profile?.avatar, 'high');
    if (index >= 1) warmImage(store.publishedPosts[0]?.cover, 'high');
  },
  { immediate: true },
);

// WAAPI 引擎：轨道容器进场/退场动画
// 由用户动作显式发起（executeTrackSwitch / scrollToTrack），不再监听
// currentTrackIndex——跨多轨跳转途中扫过的中间轨道不会触发"过路动画风暴"。
type MotionControl = { stop: () => void };
let trackAnimationGeneration = 0;
let trackAnimationControls: MotionControl[] = [];

function stopTrackAnimations() {
  trackAnimationControls.forEach((control) => {
    // 单个 control 停止失败不能级联杀死后续所有入场动画
    try { control.stop(); } catch { /* 已停止/已完成的动画忽略 */ }
  });
  trackAnimationControls = [];
}

watch([motionLifecycle.documentVisible, motionLifecycle.reducedMotion], ([visible, reduced]) => {
  trackAnimationGeneration += 1;
  stopTrackAnimations();
  stopFlyingScroll();
  clearTransitionSettleTimer();
  isTransitioning.value = false;
  wheelAccumulator = 0;
  if (visible && !reduced) {
    void nextTick(() => setupFlyingScroll());
  }
});

motionLifecycle.registerCleanup(() => {
  stopTrackAnimations();
  stopFlyingScroll();
});

/**
 * 轨道切换动画：透明度完全交给 CSS is-shown 类（声明式、被打断也能自愈），
 * motion 只负责 y/scale 位移细节。任何中断（快翻、切后台、reduced-motion）
 * 都不可能再把内容卡在不可见状态。
 */
const washKey = ref(0);

function playTrackTransition(newIndex: number, oldIndex: number) {
  if (newIndex === oldIndex) return;
  washKey.value += 1;
  void (async () => {
    const generation = ++trackAnimationGeneration;
    stopTrackAnimations();
    const { animate, stagger, spring } = await loadMotion();
    await nextTick();
    if (generation !== trackAnimationGeneration) return;
    const reducedMotion = motionLifecycle.reducedMotion.value || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!motionLifecycle.documentVisible.value || reducedMotion) return;

    const direction = newIndex > oldIndex ? 1 : -1;
    const isMovingUp = direction < 0;
    // 落版节奏从表读出：改一轨性格只动 trackMotion.ts
    const nextMotion = resolveTrackMotion(newIndex);
    const prevMotion = resolveTrackMotion(oldIndex);
    // 下翻内容从下方沉降进入；上翻内容从上方短行程落回。
    const enterY = isMovingUp ? -Math.abs(nextMotion.enterY) * 0.8 : nextMotion.enterY;
    // 上翻时旧内容向下坠离（与页面抬升形成对比），下翻时向上退出。
    const exitY = isMovingUp ? Math.abs(prevMotion.exitY) * -1.2 : prevMotion.exitY;
    // 上翻弹簧接近临界阻尼：软着陆、不回弹；下翻稍硬一点保留"落位"感。
    const springEnter = {
      type: spring,
      stiffness: isMovingUp ? nextMotion.springStiffness - 10 : nextMotion.springStiffness,
      damping: isMovingUp ? nextMotion.springDamping + 4 : nextMotion.springDamping,
    };
    const quickExit = { duration: isMovingUp ? 0.2 : 0.24, ease: [0.4, 0, 1, 1] as const };
    const keep = (control: MotionControl) => {
      trackAnimationControls.push(control);
      const finished = (control as MotionControl & { finished?: Promise<unknown> }).finished;
      if (finished) {
        void finished.then(() => {
          if (generation === trackAnimationGeneration) {
            trackAnimationControls = trackAnimationControls.filter((item) => item !== control);
          }
        }).catch(() => undefined);
      }
    };

    // === 轨道 0/1（欢迎/档案）：data-stagger 子元素交错动效 ===
    // 这两轨没有大卡片容器，用子元素级联入场作为切换标志物。
    // 退场只做 y/scale（不碰 opacity）：任何中断都不可能留下"内容不可见"残留。
    const staggerScope = (trackIndex: number) =>
      trackIndex === 0 ? '.hero-track' : trackIndex === 1 ? '.snap-section--profile' : '';
    if (newIndex <= 1) {
      const items = document.querySelectorAll(`${staggerScope(newIndex)} [data-stagger]`);
      if (items.length) {
        keep(animate(
          items,
          { opacity: [0, 1], y: [enterY * 0.7, 0], scale: [0.98, 1] },
          { delay: stagger(0.07), type: spring, stiffness: 230, damping: 26 },
        ));
      }
    }
    if (oldIndex <= 1) {
      const items = document.querySelectorAll(`${staggerScope(oldIndex)} [data-stagger]`);
      if (items.length) {
        keep(animate(items, { y: exitY * 0.7, scale: 0.985 }, quickExit));
      }
    }

    // === 进场：新轨道容器（y/scale 细节） ===
    if (newIndex === 2 && blogWrapperEl.value) {
      keep(animate(blogWrapperEl.value, { y: [enterY, 0], scale: [nextMotion.enterScale, 1] }, springEnter));
    } else if (newIndex === 3 && friendsWrapperEl.value) {
      keep(animate(friendsWrapperEl.value, { y: [enterY, 0], scale: [nextMotion.enterScale, 1] }, springEnter));
    } else if (newIndex === 4 && bentoMatrixEl.value) {
      keep(animate(bentoMatrixEl.value, { y: [enterY, 0], scale: [nextMotion.enterScale, 1] }, springEnter));
    }

    // === 退场：旧轨道容器（y/scale 细节） ===
    if (oldIndex === 2 && blogWrapperEl.value) {
      keep(animate(blogWrapperEl.value, { y: exitY, scale: prevMotion.exitScale }, quickExit));
    } else if (oldIndex === 3 && friendsWrapperEl.value) {
      keep(animate(friendsWrapperEl.value, { y: exitY, scale: prevMotion.exitScale }, quickExit));
    } else if (oldIndex === 4 && bentoMatrixEl.value) {
      keep(animate(bentoMatrixEl.value, { y: exitY, scale: prevMotion.exitScale }, quickExit));
    }

    // === 分轨子元素差异化：每条轨道有自己的入场性格 ===
    // 入场用显式 opacity 关键帧（被打断也能在下次入场自愈）；退场交给容器。
    if (newIndex === 2 && blogWrapperEl.value) {
      // 博客轨：卡片自下级联沉降（软弹簧，"内容落座"感）
      const heading = blogWrapperEl.value.querySelector('.blog-bento__heading');
      const cards = blogWrapperEl.value.querySelectorAll('.blog-featured, .blog-stack-item');
      if (heading) keep(animate(heading, { opacity: [0, 1], y: [22, 0] }, { duration: 0.38, ease: [0.22, 1, 0.36, 1] }));
      if (cards.length) {
        keep(animate(cards, { opacity: [0, 1], y: [34, 0] }, { delay: stagger(0.07, { startDelay: 0.07 }), type: spring, stiffness: 190, damping: 24 }));
      }
    } else if (newIndex === 3 && friendsWrapperEl.value) {
      // 友链轨：胶囊弹跳 pop（高刚度低阻尼，活泼）
      const heading = friendsWrapperEl.value.querySelector('.friend-section__heading');
      const items = friendsWrapperEl.value.querySelectorAll('.friend-grid__item');
      if (heading) keep(animate(heading, { opacity: [0, 1], y: [18, 0] }, { duration: 0.34, ease: [0.22, 1, 0.36, 1] }));
      if (items.length) {
        keep(animate(items, { opacity: [0, 1], scale: [0.88, 1], y: [12, 0] }, { delay: stagger(0.07, { startDelay: 0.07 }), type: spring, stiffness: 320, damping: 17 }));
      }
    } else if (newIndex === 4 && bentoMatrixEl.value) {
      // 编年史轨：档案门左右合拢（终端卡自左、右栏自右，精准弹簧）
      const masthead = bentoMatrixEl.value.querySelector('.home-chronicle__masthead');
      const terminal = bentoMatrixEl.value.querySelector('.home-chronicle__terminal');
      const rightColumn = bentoMatrixEl.value.querySelectorAll('.home-chronicle__grid > *:not(.home-chronicle__terminal)');
      if (masthead) keep(animate(masthead, { opacity: [0, 1], y: [16, 0] }, { duration: 0.4, ease: [0.22, 1, 0.36, 1] }));
      if (terminal) keep(animate(terminal, { opacity: [0, 1], x: [-42, 0] }, { delay: 0.05, type: spring, stiffness: 200, damping: 26 }));
      if (rightColumn.length) {
        keep(animate(rightColumn, { opacity: [0, 1], x: [42, 0] }, { delay: stagger(0.07, { startDelay: 0.07 }), type: spring, stiffness: 200, damping: 26 }));
      }
    }
  })();
}

function releaseHomeAnimationResources() {
  trackAnimationGeneration += 1;
  stopTrackAnimations();
  stopFlyingScroll();
  clearTransitionSettleTimer();
  document.documentElement.classList.remove('home-moving');
  if (scrollTimer !== undefined) {
    window.clearTimeout(scrollTimer);
    scrollTimer = undefined;
  }
  if (globalUiPrewarmTimer !== undefined) {
    window.clearTimeout(globalUiPrewarmTimer);
    globalUiPrewarmTimer = undefined;
  }
  if (rehearseTimer !== undefined) {
    window.clearTimeout(rehearseTimer);
    rehearseTimer = undefined;
  }
  if (rehearseFailSafe !== undefined) {
    window.clearTimeout(rehearseFailSafe);
    rehearseFailSafe = undefined;
  }
  isTransitioning.value = false;
  isBouncing.value = false;
  wheelAccumulator = 0;
  warmedImages.clear();
}

onBeforeRouteLeave(releaseHomeAnimationResources);
onBeforeUnmount(() => {
  heroGeometryObserver?.disconnect();
  window.removeEventListener('keydown', handleTrackKeydown);
  window.removeEventListener('hashchange', followTrackHash);
  releaseHomeAnimationResources();
  motionLifecycle.stop();
});

// config 异步加载后 heroTitle 变为可用，重建飞行标题滚动绑定
watch(heroTitle, () => {
  nextTick(() => setupFlyingScroll());
});
</script>

<template>
  <div
    class="home-layout"
    :class="{
      'home-layout--splash': showSplash,
      'home-layout--revealing': splashRevealing,
      'home-layout--motion-paused': motionPaused,
    }"
  >
    <div class="track-wash" :class="{ 'track-wash--run': washKey }" :key="washKey" aria-hidden="true"></div>
    <div class="aurora-bg" :class="{ 'aurora-bg--alive': currentTrackIndex === 0 }">
      <!-- 滚动联动分区光场：位置由 useAuroraScroll 追赶写入；
           欢迎轨时光球附加缓慢呼吸（::before 承载，不与定位 transform 冲突） -->
      <div ref="auroraOrb1" class="aurora-orb aurora-orb--1"></div>
      <div ref="auroraOrb2" class="aurora-orb aurora-orb--2"></div>
      <div ref="auroraOrb3" class="aurora-orb aurora-orb--3"></div>
      <div
        v-for="track in TRACKS"
        :key="track.id"
        :ref="(el) => setTrackLayerEl(track.id, el)"
        class="track-color-layer"
        :style="{ '--track-accent': track.accentColor }"
        aria-hidden="true"
      ></div>
    </div>
    <div class="noise-overlay"></div>
    <LoadNotice v-if="store.resources.config.error" class="home-load-notice" :message="store.resources.config.error" retry :loading="store.resources.config.loading" @retry="store.retryResource('config')" />

    <KineticString
      :scroll-top-ref="scrollSource.scrollTop"
      :scroll-height="kineticScrollHeight"
      :current-track="currentTrackIndex"
      :target-track="targetTrackIndex"
      :is-transitioning="isTransitioning"
      :is-bouncing="isBouncing"
    />

    <!-- 单实例巨型活字：切轨时 FLIP 在 high/low/center 落点间位移并重排字面 -->
    <TrackWatermark
      :track-index="targetTrackIndex"
      :active="targetTrackIndex === currentTrackIndex"
      :transitioning="isTransitioning"
    />

    <!-- 飞行标题：Wrapper 解耦初始入场动画与滚动驱动 -->
    <div v-if="heroTitle" class="flying-hero-wrapper">
      <div ref="flyingTitleEl" class="flying-hero-title">
        <div ref="flyingBgEl" class="flying-hero-bg"></div>
        <h1 ref="flyingTextEl" class="hero-text">{{ heroTitle }}</h1>
      </div>
    </div>

    <div
      ref="scrollContainer"
      class="scroll-container"
      @wheel.prevent="handleDiscreteWheel"
      @touchstart="handleTouchStart"
      @touchmove="handleTouchMove"
      @touchend="handleTouchEnd"
      @touchcancel="handleTouchCancel"
    >
      <!-- 轨道 0: Hero -->
      <section class="snap-section hero-track">
        <HeroSection
          :title="''"
          :subtitle="heroSubtitle"
          :signatures="heroSignatures"
          :is-transitioning="isTransitioning"
          :is-on-first-track="currentTrackIndex === 0"
          :intro-active="showSplash && !splashRevealing"
          :contacts="resolveContactLinks(store.profile)"
        />
      </section>

      <!-- 轨道 1: 个人信息 -->
      <section class="snap-section snap-section--profile">
        <div v-if="store.resources.profile.loading && !store.resources.profile.loaded" class="home-skeleton home-skeleton--profile" data-animate aria-hidden="true"></div>
        <LoadNotice v-else-if="store.resources.profile.error && !store.profile" :message="store.resources.profile.error" retry :loading="store.resources.profile.loading" @retry="store.retryResource('profile')" />
        <div
          v-else
          class="profile-track-shell"
          :class="{ 'is-shown': targetTrackIndex === 1 }"
        >
          <ProfileBanner :profile="store.profile" :copy="pageCopy.about" :about-post="aboutPost" @open-about-post="handleOpenPost" />
        </div>
      </section>

      <!-- 轨道 2: 博客预览 -->
      <section class="snap-section">
        <div ref="blogWrapperEl" class="modern-wrapper surface-sheen" :class="{ 'is-shown': targetTrackIndex === 2 }">
          <LoadNotice v-if="store.resources.posts.error" :message="store.resources.posts.error" retry :loading="store.resources.posts.loading" @retry="store.retryResource('posts')" />
          <div v-if="(store.resources.posts.loading && !store.resources.posts.loaded) || !mountedTracks[2]" class="home-skeleton home-skeleton--panel" data-animate aria-hidden="true"></div>
          <Suspense v-else-if="store.resources.posts.loaded">
            <BlogPreviewPanel
              :posts="store.publishedPosts"
              :copy="pageCopy.blog"
              @open="handleOpenPost"
              @view-all="navigateWithTransition('/blog')"
            />
            <template #fallback>
              <div class="home-skeleton home-skeleton--panel" aria-hidden="true"></div>
            </template>
          </Suspense>
        </div>
      </section>

      <!-- 轨道 3: 友链 -->
      <section class="snap-section">
        <div ref="friendsWrapperEl" class="modern-wrapper surface-sheen" :class="{ 'is-shown': targetTrackIndex === 3 }">
          <LoadNotice v-if="store.resources.profile.error" :message="store.resources.profile.error" retry :loading="store.resources.profile.loading" @retry="store.retryResource('profile')" />
          <div v-if="(store.resources.profile.loading && !store.resources.profile.loaded) || !mountedTracks[3]" class="home-skeleton home-skeleton--panel" data-animate aria-hidden="true"></div>
          <Suspense v-else-if="store.resources.profile.loaded">
            <HomeHighlights :profile="store.profile" :copy="pageCopy.friends" />
            <template #fallback>
              <div class="home-skeleton home-skeleton--panel" aria-hidden="true"></div>
            </template>
          </Suspense>
        </div>
      </section>

      <!-- 轨道 4: 单弦 / 乐谱式编年史入口 -->
      <section class="snap-section history-section">
        <div ref="bentoMatrixEl" class="chronicle-entry-wrap" :class="{ 'is-shown': targetTrackIndex === 4 }">
          <HomeChroniclePreview
            :copy="pageCopy.chronicle"
            @open="navigateWithTransition('/timeline')"
          />
        </div>
      </section>

      <!-- 回弹触发区：提供额外滚动空间 -->
      <section class="snap-section dummy-loop-section"></section>
    </div>

    <FloatingNavPod
      :current-track="Math.min(currentTrackIndex, 4)"
      :is-scrolling="isScrolling"
      :scroll-direction="scrollDirection"
      :is-transitioning="isTransitioning"
      @navigate="scrollToTrack"
      @prefetch="prefetchTrack"
    />

    <SplashScreen
      v-if="showSplash"
      :visible="showSplash"
      :title="store.config?.siteTitle ?? ''"
      @reveal="handleSplashReveal"
      @complete="handleComplete"
    />
  </div>
</template>

<style scoped>
.home-load-notice { position: absolute; top: calc(86px + env(safe-area-inset-top, 0px)); inset-inline: 16px; z-index: 31; max-width: 580px; margin-inline: auto; }
.home-layout {
  --home-content-width: min(1240px, calc(100% - clamp(48px, 5vw, 96px)));
  width: 100vw;
  height: 100vh; /* 旧设备兜底 */
  height: 100dvh; /* 现代移动端完美适配地址栏 */
  overflow: hidden;
  position: relative;
  --home-liquid-filter: blur(22px) saturate(158%) contrast(1.02);
  /* 近不透明但仍透一点的实底：单块卡内水印被大幅压低（空档+衰减），
     缝里仍能穿出并上下拼接。上层液态渐变只负责色泽。 */
  --home-liquid-base: rgb(255 250 246 / 0.9);
  --home-liquid-surface:
    radial-gradient(circle at 12% 0%, rgba(255, 255, 255, 0.34), transparent 34%),
    linear-gradient(138deg, rgba(255, 255, 255, 0.2), rgba(246, 248, 250, 0.09) 48%, rgba(88, 108, 132, 0.06)),
    var(--home-liquid-base);
  /* 棱光描边：斜向高光→暗部→回亮，和 padding-box 叠成玻璃折射边（不加大 blur） */
  --home-liquid-rim:
    linear-gradient(
      148deg,
      rgba(255, 255, 255, 0.92) 0%,
      rgba(255, 255, 255, 0.28) 22%,
      rgba(255, 255, 255, 0.04) 44%,
      rgba(255, 255, 255, 0.12) 68%,
      rgba(255, 255, 255, 0.52) 100%
    );
  /* 收敛：首页卡片的描边不再自成一套白线，直接取公共页卡片的发丝边框。
     白线在浅底上几乎不可见、压在封面图上更是等于没画——这正是首页卡片
     读起来比公共页卡片「散」的原因。令牌值一改，下面 50 处引用自动跟上。 */
  --home-liquid-border: var(--surface-card-border);
  /* 3D 厚度 + 覆盖渗透衰减晕圈：大扩散 shadow 在卡外把水印再压一档 */
  --home-liquid-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.78),
    inset 1px 0 0 rgba(255, 255, 255, 0.28),
    inset -1px 0 0 rgba(0, 0, 0, 0.03),
    inset 0 -2px 0 rgba(31, 42, 56, 0.07),
    inset 0 -1px 0 rgba(255, 255, 255, 0.1),
    0 18px 48px rgba(31, 42, 56, 0.14),
    0 3px 12px rgba(31, 42, 56, 0.08),
    0 0 36px 10px rgba(31, 42, 56, 0.06);
}

:global([data-theme="dark"] .home-layout) {
  --home-liquid-filter: blur(22px) saturate(145%) contrast(1.04);
  --home-liquid-base: rgb(30 26 22 / 0.92);
  --home-liquid-surface:
    radial-gradient(circle at 12% 0%, rgba(255, 255, 255, 0.12), transparent 34%),
    linear-gradient(138deg, rgba(44, 37, 31, 0.68), rgba(25, 21, 18, 0.54) 52%, rgba(245, 158, 66, 0.06)),
    var(--home-liquid-base);
  --home-liquid-rim:
    linear-gradient(
      148deg,
      rgba(255, 255, 255, 0.42) 0%,
      rgba(255, 255, 255, 0.1) 24%,
      rgba(255, 255, 255, 0.02) 48%,
      rgba(245, 158, 66, 0.12) 72%,
      rgba(255, 255, 255, 0.28) 100%
    );
  --home-liquid-border: var(--surface-card-border);
  --home-liquid-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.16),
    inset 1px 0 0 rgba(255, 255, 255, 0.08),
    inset -1px 0 0 rgba(0, 0, 0, 0.2),
    inset 0 -2px 0 rgba(0, 0, 0, 0.28),
    inset 0 -1px 0 rgba(0, 0, 0, 0.22),
    0 20px 52px rgba(0, 0, 0, 0.34),
    0 3px 12px rgba(0, 0, 0, 0.2),
    0 0 40px 12px rgba(0, 0, 0, 0.18);
}

/* ===== 浅色模式 · 冷峻化调色（主页组件层） =====
   全局冷调令牌（主色/文字/场景底色/极光等）统一挂在
   .scene-shell[data-scene-mode='home'] 上（见 design-tokens.css），
   让顶栏、音乐胶囊、场景光场一起变冷；这里只保留主页专属的
   液态玻璃表面参数与轨道色场强度。暗色模式不受影响。 */
:global(html[data-theme='light'] .home-layout) {
  /* 液态玻璃表面：暖橙渗透 → 冷白 + 极轻钢青 */
  --home-liquid-filter: blur(22px) saturate(118%) contrast(1.02);
  --home-liquid-base: rgb(247 249 252 / 0.9);
  --home-liquid-surface:
    radial-gradient(circle at 12% 0%, rgba(255, 255, 255, 0.42), transparent 34%),
    linear-gradient(138deg, rgba(255, 255, 255, 0.22), rgba(246, 248, 250, 0.1) 48%, rgba(88, 108, 132, 0.06)),
    var(--home-liquid-base);
  --home-liquid-rim:
    linear-gradient(
      148deg,
      rgba(255, 255, 255, 0.96) 0%,
      rgba(255, 255, 255, 0.35) 20%,
      rgba(180, 196, 210, 0.18) 42%,
      rgba(255, 255, 255, 0.1) 66%,
      rgba(255, 255, 255, 0.62) 100%
    );
  --home-liquid-border: var(--surface-card-border);
  --home-liquid-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.85),
    inset 1px 0 0 rgba(255, 255, 255, 0.4),
    inset -1px 0 0 rgba(120, 136, 152, 0.08),
    inset 0 -2px 0 rgba(31, 42, 56, 0.08),
    inset 0 -1px 0 rgba(255, 255, 255, 0.12),
    0 18px 48px rgba(31, 42, 56, 0.1),
    0 3px 12px rgba(31, 42, 56, 0.05),
    0 0 36px 10px rgba(31, 42, 56, 0.05);

  /* 轨道色场强度降档：五轨扫过多色相改为低饱和钢青微光（暗色走默认值）。
     档位与 design-tokens 的场景光晕同批下调（方案 A），两者叠加才是最终底色。 */
  --track-wash-strong: 10%;
  --track-wash-soft: 7%;
}

.home-layout--splash {
  opacity: 0.78;
}

.home-layout--splash.home-layout--revealing {
  opacity: 1;
  transition: opacity 0.72s var(--ease-out-expo);
}

/* 欢迎幕完全覆盖时暂停主页的循环动画；揭幕开始即恢复，避免双层 GPU 合成。 */
.home-layout--splash:not(.home-layout--revealing) *,
.home-layout--splash:not(.home-layout--revealing) *::before,
.home-layout--splash:not(.home-layout--revealing) *::after {
  animation-play-state: paused !important;
}

.home-skeleton {
  width: 100%;
  border-radius: 24px;
  background: linear-gradient(
    100deg,
    rgba(255, 255, 255, 0.18) 20%,
    rgba(255, 255, 255, 0.42) 38%,
    rgba(255, 255, 255, 0.18) 56%
  );
  background-size: 220% 100%;
  animation: home-skeleton-shimmer 1.4s ease-in-out infinite;
}

.home-skeleton--profile { height: 200px; }
.home-skeleton--panel { height: min(500px, 60dvh); }

@keyframes home-skeleton-shimmer {
  from { background-position: 100% 0; }
  to { background-position: -120% 0; }
}

/* ===== 日照金山 深度色彩优化 ===== */
.track-wash {
  position: absolute;
  inset: 0;
  z-index: 15;
  pointer-events: none;
  opacity: 0;
  background: linear-gradient(
    105deg,
    transparent 18%,
    color-mix(in srgb, var(--color-primary) 16%, transparent) 42%,
    color-mix(in srgb, var(--color-mint) 12%, transparent) 58%,
    transparent 82%
  );
  mix-blend-mode: soft-light;
}
.track-wash--run {
  animation: track-wash-pass 280ms var(--ease-out-expo) both;
}
@keyframes track-wash-pass {
  0% { opacity: 0; transform: translateX(-12%); }
  35% { opacity: 1; }
  100% { opacity: 0; transform: translateX(12%); }
}
@media (prefers-reduced-motion: reduce) {
  .track-wash { display: none; }
}
.aurora-bg {
  position: fixed;
  inset: -10%;
  z-index: 0;
  pointer-events: none;
  contain: layout style paint;
}
/* 光斑不再跑常驻 CSS 动画：位置/缩放/透明度由 useAuroraScroll 随滚动写入。
   初始移出视口 + 透明，避免 JS 首帧落位前的闪现。 */
.aurora-orb {
  position: absolute;
  left: 0;
  top: 0;
  border-radius: 50%;
  opacity: 0;
  transform: translate3d(-50vw, -50vh, 0);
  will-change: transform, opacity;
}
.aurora-orb--1 {
  width: 44vw; height: 44vw;
  --orb-g: radial-gradient(circle, var(--aurora-1) 0%, transparent 72%);
}
.aurora-orb--2 {
  width: 40vw; height: 40vw;
  --orb-g: radial-gradient(circle, var(--aurora-2) 0%, transparent 72%);
}
.aurora-orb--3 {
  width: 34vw; height: 34vw;
  --orb-g: radial-gradient(circle, var(--aurora-3) 0%, transparent 72%);
}
/* 渐变由 ::before 承载：JS 定位写在元素 transform 上，呼吸动画写在
   ::before 上，两者互不打架。仅欢迎轨（.aurora-bg--alive）运行，
   其余轨道 paused 零开销；splash/reduced-motion 由既有暂停规则覆盖。 */
.aurora-orb::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: var(--orb-g);
  transform: translate3d(0, 0, 0) scale(1);
  animation: orb-breathe 26s ease-in-out infinite alternate;
  animation-play-state: paused;
  will-change: transform;
}
.aurora-bg--alive .aurora-orb::before {
  animation-play-state: running;
}
.aurora-orb--2::before { animation-delay: -9s; }
.aurora-orb--3::before { animation-delay: -18s; }

@keyframes orb-breathe {
  0% { transform: translate3d(0, 0, 0) scale(1); }
  50% { transform: translate3d(2.5%, -3%, 0) scale(1.06); }
  100% { transform: translate3d(-2%, 2.5%, 0) scale(0.96); }
}

/* 自动轻量模式（aurora-lite 由帧时监测触发，会话内记忆）：
   砍掉第三光球与呼吸动画，保留双球滑行的核心观感 */
.aurora-lite .aurora-orb--3 { display: none; }
.aurora-lite .aurora-orb::before { animation: none; transform: none; }

/* 翻页进行中冻结呼吸：追赶循环与呼吸在同一区域叠加合成，
   冻结其一可显著降低转场帧压力；落定后自动恢复 */
.home-moving .aurora-orb::before {
  animation-play-state: paused !important;
}

/* 轨道色场：跨轨连续性的主载体。透明度由 useAuroraScroll 按滚动进度逐帧
   写入——主题色随光区平移连续混合，静止时零写入；不加 CSS transition，
   避免与逐帧写入叠加出滞后。
   will-change: opacity 把每层提升为独立合成层：逐帧透明度写入从
   "整层重绘"降级为"纯合成"，这是光区性能的关键一步。 */
.track-color-layer {
  position: absolute;
  inset: 0;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  will-change: opacity;
  background:
    radial-gradient(circle at 14% 18%, color-mix(in srgb, var(--track-accent) var(--track-wash-strong, 32%), transparent), transparent 46%),
    radial-gradient(circle at 86% 76%, color-mix(in srgb, var(--track-accent) var(--track-wash-soft, 22%), transparent), transparent 52%);
}

.noise-overlay {
  position: fixed;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  opacity: 0.04;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)'/%3E%3C/svg%3E");
  background-size: 200px;
}

/* ===== 飞行标题 ===== */
/* Wrapper：固定定位 + 初始入场动画，与滚动驱动彻底隔离 */
.flying-hero-wrapper {
  position: fixed;
  inset: 0;
  z-index: var(--z-sticky);
  pointer-events: none;
  animation: hero-fade-in 1.2s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

@keyframes hero-fade-in {
  0% { opacity: 0; }
  100% { opacity: 1; }
}

.flying-hero-title {
  position: absolute;
  /* 静止位优先取 syncFlyingRestTop() 实测的标题槽中心；下面这串只是量不到时的兜底。 */
  top: var(--flying-rest-top, calc(50% + clamp(1.75rem, 4vh, 2.75rem)));
  left: var(--flying-rest-left, calc(41.8vw + 9.5px));
  width: var(--flying-rest-width, min(680px, calc(86vw - 160px)));
  transform: translate(-50%, -50%);
  will-change: transform, opacity;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 飞行毛玻璃底座：跟随标题飞到顶栏位置变成胶囊底 */
.flying-hero-bg {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 500px;
  height: 80px;
  border-radius: 36px;
  transform: translate(-50%, -50%);
  background: var(--bg-glass-strong);
  border: 1px solid var(--border-glass);
  box-shadow: var(--shadow-glass);
  pointer-events: none;
  will-change: transform, opacity;
}

.hero-text {
  font-family: var(--font-family-display-serif);
  font-size: clamp(3.25rem, 4.55vw, 4.5rem);
  font-weight: 600;
  color: var(--text-main);
  margin: 0;
  width: 100%;
  line-height: 1.08;
  letter-spacing: -0.025em;
  text-align: left;
  white-space: normal;
  overflow-wrap: anywhere;
  text-wrap: balance;
  text-shadow: 0 10px 30px var(--border-glass);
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
  /* 触摸手势分工：浏览器只接管横向平移与捏合缩放（轨道内横滑区/无障碍缩放可用），
     竖向滚动禁掉原生行为，完全交给 HomeView 的触摸手势引擎驱动。
     子元素的 touch-action 会与本值取交集：交互元素上的 manipulation 不冲突。 */
  touch-action: pan-x pinch-zoom;
}
.scroll-container::-webkit-scrollbar { display: none; }

.snap-section {
  position: relative;
  width: 100%;
  min-height: 100vh; /* 旧设备兜底 */
  min-height: 100dvh; /* 现代移动端完美适配地址栏 */
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

/* 回弹触发区：不占满一屏 */
.dummy-loop-section {
  height: 1px;
  min-height: 0;
}

/* 轨道 1 个人信息：全宽内容，去掉水印 */
.snap-section--profile {
  padding: 0 8%;
  overflow: hidden;
}

/* ===== 高级玻璃布局壳（整轨容器）=====
   实际视觉面在轨内单块卡（.blog-stack-item / .capsule / …）。
   此处只负责排版与进出场 opacity；文件末尾会强制 background: transparent，
   勿依赖整壳玻璃——否则卡缝里露不出水印，字面上下无法拼接。 */
.modern-wrapper {
  position: relative;
  width: 82%;
  max-width: 1040px;
  border: 0;
  border-radius: 0;
  padding: 2.5rem;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  box-shadow: none;
  background: transparent;
  /* 初始隐藏；显隐由 targetTrackIndex 驱动的 is-shown 类声明式接管——
     JS 动画被打断（快翻/切后台）时 CSS 仍保证内容落在正确可见状态。
     退场淡出 0.28s 干脆离场；入场淡入由 is-shown 规则放宽到 0.45s。 */
  opacity: 0;
  transition: opacity 0.28s var(--ease-standard);
}

/* 目标轨道内容可见：声明式兜底，永不卡死在 opacity:0 */
.modern-wrapper.is-shown,
.chronicle-entry-wrap.is-shown,
.profile-track-shell.is-shown {
  opacity: 1;
  transition: opacity 0.45s var(--ease-standard);
}

/* ===== 编年史轨（V2 安静档案门）===== */
.history-section {
  position: relative;
  overflow: hidden;
}

/* 整轨壳：与 modern-wrapper 同一显隐契约，透明铺底让水印从卡缝穿出 */
.profile-track-shell {
  width: min(960px, calc(100% - 64px));
  opacity: 0;
  transition: opacity 0.28s var(--ease-standard);
}

@media (max-width: 768px) {
  .profile-track-shell {
    width: calc(100% - 36px);
  }
}

/* 移动端响应式 */
@media (max-width: 768px) {
  /* 极光背景降级：只保留两个光斑（渐变自带 72% 羽化，无需整层 blur——
     对动画中的图层做整层模糊会让 GPU 逐帧重栅格化，已移除） */
  .aurora-orb--3 { display: none; }

  /* 滚动容器全宽 */
  .scroll-container { width: 100%; }

  .flying-hero-title {
    top: var(--flying-rest-top, calc(50% - 1.65rem));
    left: var(--flying-rest-left, 50%);
    width: var(--flying-rest-width, calc(100vw - 48px));
  }

  .hero-text {
    font-size: clamp(2rem, 8.8vw, 2.45rem);
    line-height: 1.12;
    letter-spacing: 0.015em;
  }

  /* snap-section 允许内容超出时滚动 */
  .snap-section {
    height: auto;
    min-height: 100dvh;
    /* 顶/底距必须带 env(safe-area-inset-*)：顶栏在刘海屏上下移到 8px + inset，
       而固定的 60px 不会跟着走——差多少就被盖多少。与内容轨的 86px / 72px 同源，
       只是 Hero 轨道更贴顶。 */
    padding:
      calc(74px + env(safe-area-inset-top, 0px))
      16px
      calc(40px + env(safe-area-inset-bottom, 0px));
  }

  /* 为移动顶栏和右下快捷舱预留稳定的安全区。
     顺带统一置顶：基类是 align-items:center，内容比视口矮时会整块悬在中间
     （实测博客轨在 390x844 下上方空 217px、下方空 200px），读起来像"滑不动"。
     轨道 0 由下面的 :first-child 规则显式保持居中。 */
  .snap-section:not(:first-child) {
    align-items: flex-start;
    padding:
      calc(86px + env(safe-area-inset-top, 0px))
      16px
      calc(72px + env(safe-area-inset-bottom, 0px));
  }

  /* 轨道 0 Hero：居中 */
  .snap-section:first-child {
    align-items: center;
    justify-content: center;
  }

  /* 轨道 1 Profile：置顶 */
  .snap-section--profile {
    align-items: flex-start;
    padding:
      calc(86px + env(safe-area-inset-top, 0px))
      16px
      calc(72px + env(safe-area-inset-bottom, 0px));
    overflow: visible;
  }

  /* 轨道 2 Blog / 轨道 3 Friends 原先在这里单独 align-items:center。
     现已删除：它的优先级 (0,2,0) 与位置都在上面 :not(:first-child) 之后，
     会把内容重新按垂直居中摆回轨道中部——内容比视口矮时上下各留一大片空白
     （实测 iPhone 12 下博客轨上方空 217px、下方空 200px，友链轨空 285px），
     看起来像"滑不动、内容没加载"。统一置顶后与轨道 1/4 一致。 */

  /* 轨道 4 Chronicle：从顶栏安全区开始排布，完整露出三张卡。 */
  .history-section {
    align-items: flex-start;
  }

  /* 玻璃壳保持透明（与文件末尾 .modern-wrapper 规则一致） */
  .modern-wrapper {
    width: 100%;
    max-width: none;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent !important;
    box-shadow: none !important;
    -webkit-backdrop-filter: none !important;
    backdrop-filter: none !important;
  }

}

.global-topbar {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  z-index: var(--z-sticky);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.3s var(--ease-standard), visibility 0s 0.3s;
}

@media (max-width: 380px) {
  .hero-text {
    font-size: 1.95rem;
  }
}
.global-topbar--visible {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transition-delay: 0s;
}

:global([data-focus-mode="true"] .global-topbar) {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transition-delay: 0s;
}
/* 整轨壳强制透明：水印只在单块卡缝隙穿出，勿被整层玻璃盖死 */
.modern-wrapper { width: min(1000px, calc(100% - 64px)); max-width: none; padding: 0; border: 0; border-radius: 0; background: transparent !important; box-shadow: none !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }
.snap-section--profile { padding-inline: clamp(18px, 7vw, 96px); }
.home-layout--motion-paused *, .home-layout--motion-paused *::before, .home-layout--motion-paused *::after { animation-play-state: paused !important; }
@media (max-width: 768px) { .modern-wrapper { width: calc(100% - 36px); } .snap-section--profile { padding-inline: 18px; } }

/* 首页第五轨是乐谱式入口；Timeline 的完整阅读界面留在 /timeline。 */
.history-section { align-items: center; padding-inline: clamp(24px, 7vw, 96px); }
.chronicle-entry-wrap { display: block; position: relative; z-index: 10; width: min(1040px, 100%); max-width: none; min-height: 0; opacity: 0; transition: opacity 0.28s var(--ease-standard); }
.chronicle-entry-wrap :deep(.home-chronicle) { min-height: 0; }
.hero-track { justify-content: flex-start; padding-left: clamp(32px, 8vw, 120px); }

/* 桌面端响应式画布：内容随滚动区扩展，不再被 1000px 固定上限锁死。 */
@media (min-width: 769px) {
  .snap-section--profile {
    padding-inline: clamp(24px, 4vw, 96px);
  }

  .modern-wrapper {
    width: min(1400px, calc(100% - clamp(48px, 5vw, 112px)));
  }

  .profile-track-shell {
    width: min(1400px, calc(100% - clamp(48px, 5vw, 112px)));
  }

  .history-section {
    padding-inline: clamp(24px, 4vw, 96px);
  }

  .chronicle-entry-wrap {
    width: min(1400px, 100%);
  }

  .hero-track {
    padding-left: clamp(32px, 8vw, 160px);
  }
}

@media (min-width: 1210px) {
  .flying-hero-title {
    /* 980px 编辑画布在大屏上停止增长后，标题继续跟随主叙事列。 */
    left: var(--flying-rest-left, calc(57vw - 175px));
  }
}

@media (max-width: 768px) {
  .history-section { padding-inline: 18px; }
  .chronicle-entry-wrap { width: 100%; height: auto; }
  .hero-track { justify-content: center; padding-inline: 16px; }
  .flying-hero-title {
    /* 旧值 34% 是按内容高度猜的，实测在 390 宽下偏高 36px、压住问候语那行。
       现在由 syncFlyingRestTop() 量 [data-flip-target] 的真实中心写入，
       34% 仅作量不到时的兜底。 */
    top: var(--flying-rest-top, 34%);
    width: var(--flying-rest-width, min(360px, calc(100vw - 32px)));
  }
  .hero-text {
    font-size: clamp(2rem, 8.8vw, 2.8rem);
    letter-spacing: -0.025em;
  }
}

/* 五轨共用版心：标题、内容与页脚沿同一条阅读边线展开。 */
.hero-track, .snap-section--profile, .history-section { padding-inline: 0; }
.modern-wrapper, .profile-track-shell, .chronicle-entry-wrap { width: var(--home-content-width); }
@media (max-width: 768px) {
  .home-layout { --home-content-width: 100%; }
  .snap-section, .snap-section:not(:first-child), .hero-track, .snap-section--profile, .history-section {
    padding-left: max(clamp(20px, 5vw, 32px), env(safe-area-inset-left, 0px));
    padding-right: max(clamp(20px, 5vw, 32px), env(safe-area-inset-right, 0px));
  }
}

/* 横屏手机与矮窗口保留原有分栏，为固定顶栏与快捷舱让位。
   内容超高时由现有 scrollWithinTrack 接管，不能裁掉首行或底部入口。 */
@media (min-width: 769px) and (max-height: 700px) {
  .snap-section:not(.dummy-loop-section) {
    padding-top: calc(96px + env(safe-area-inset-top, 0px));
    padding-bottom: calc(72px + env(safe-area-inset-bottom, 0px));
  }
}

/* 占位轨不继承移动端整屏高度与上下留白。 */
.snap-section.dummy-loop-section { height: 1px; min-height: 0; padding: 0; }
</style>

<style>
/* 转场期间（html.home-moving 由 watch(isTransitioning) 切换）：
   挂起所有 backdrop-filter。玻璃叠在运动的极光上时，GPU/软光栅都要
   逐帧重采样并重新模糊每块玻璃后方的区域——翻页掉帧的像素级大头。
   玻璃底色保留（半透明渐变仍在），运动停止后模糊质感无缝恢复。 */
html.home-moving *,
html.home-moving *::before,
html.home-moving *::after {
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
}
</style>
