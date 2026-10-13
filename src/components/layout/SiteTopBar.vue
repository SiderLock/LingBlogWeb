<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useAttrs } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, EyeOff } from '@lucide/vue';
import ThemeToggle from '../common/ThemeToggle.vue';
import FocusModeToggle from '../common/FocusModeToggle.vue';
import SteamBento from '../home/SteamBento.vue';
import AdminTopBar from './AdminTopBar.vue';
import MusicDailyPill from './MusicDailyPill.vue';
import TopbarMessage from './TopbarMessage.vue';
import { useAppStore } from '../../stores/app';
import { useThemeStore } from '../../stores/theme';
import { useFocusModeStore } from '../../stores/focusMode';
import { useViewTransition } from '../../composables/useViewTransition';
import { resolveTopBarLayout, resolveTopBarMode } from '../../utils/topBar';
import type { SceneMode } from '../../types/models';
import { useSceneStore } from '../../stores/scene';
import { useTopbarStore } from '../../stores/topbar';
import { resolveTopbarMessage } from '../../utils/topbarMessage';

const props = withDefaults(defineProps<{
  mode?: SceneMode;
  showBack?: boolean;
  reducedEffects?: boolean;
}>(), {
  mode: undefined,
  showBack: false,
  reducedEffects: false,
});

const emit = defineEmits<{ back: [] }>();
const attrs = useAttrs();
const route = useRoute();
const router = useRouter();
const appStore = useAppStore();
const sceneStore = useSceneStore();
const topbarStore = useTopbarStore();
const themeStore = useThemeStore();
const focusModeStore = useFocusModeStore();
const { navigateWithTransition, goBackOrPush } = useViewTransition(router);

const sceneMode = computed(() => props.mode ?? resolveTopBarMode({ path: route.path, name: String(route.name ?? ''), meta: route.meta }));
const layout = computed(() => resolveTopBarLayout(sceneMode.value));
const scenePhase = computed(() => sceneStore.transitionPhase);
const isFocusMode = computed(() => focusModeStore.isFocusMode);
// 只有用户主动开启的沉浸模式才隐藏顶栏；正文悬停自动触发的阅读沉浸保留顶栏——
// 自动隐没曾被误解为"顶栏跟着滚动被划走"，顶栏应当常驻。
const isManualFocusMode = computed(() => focusModeStore.isManualFocusMode);
const isReadingFocusMode = computed(() => isFocusMode.value && !isManualFocusMode.value);
const isDark = computed(() => themeStore.isDark);
const showBack = computed(() => props.showBack || route.name === 'BlogDetail' || route.name === 'Timeline');
const showMermaidHint = computed(() => isDark.value && route.name === 'BlogDetail');
const isScrolled = ref(false);
const messageContext = computed(() => resolveTopbarMessage({
  path: route.path,
  copy: appStore.resolvedPageCopy,
  homeTrackIndex: topbarStore.homeTrackIndex,
  homeReady: topbarStore.homeReady,
  friendsCount: appStore.profile?.friendLinks.length ?? 0,
  detail: topbarStore.detail,
}));
const messageActive = computed(() => !isManualFocusMode.value && scenePhase.value === 'idle');

const activeRoute = computed(() => {
  if (route.path === '/') return 'home';
  if (route.path.startsWith('/blog')) return 'blog';
  if (route.path.startsWith('/timeline')) return 'timeline';
  return '';
});

let scrollRaf: number | undefined;
function handleScroll() {
  if (scrollRaf !== undefined) return;
  scrollRaf = requestAnimationFrame(() => {
    isScrolled.value = window.scrollY > 24;
    scrollRaf = undefined;
  });
}

function navigateTo(path: string) {
  void navigateWithTransition(path);
}

function handleBack() {
  if (typeof attrs.onBack === 'function') {
    emit('back');
    return;
  }
  // 有历史就真正回退（浏览器前进键随之可用），直接打开时降级到语义兜底路由
  goBackOrPush(route.name === 'BlogDetail' ? '/blog' : '/');
}

function handleKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented) return;
  if (event.key === 'Escape' && isFocusMode.value) {
    event.preventDefault();
    focusModeStore.exitFocusMode();
  }
}

onMounted(() => {
  handleScroll();
  window.addEventListener('scroll', handleScroll, { passive: true });
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll);
  window.removeEventListener('keydown', handleKeydown);
  if (scrollRaf !== undefined) cancelAnimationFrame(scrollRaf);
});
</script>

<template>
  <AdminTopBar v-if="sceneMode === 'admin'" />

  <header
    v-else-if="sceneMode !== 'auth'"
    class="site-topbar"
    :class="[
      `site-topbar--${layout.kind}`,
      {
        'site-topbar--focused': isManualFocusMode,
        'site-topbar--reading': isReadingFocusMode,
        'site-topbar--article': route.name === 'BlogDetail',
        'site-topbar--reduced-effects': props.reducedEffects,
      },
    ]"
    :data-scene-mode="sceneMode"
    :data-scene-phase="scenePhase"
  >
    <div class="site-topbar__frame" :class="{ 'site-topbar__frame--scrolled': isScrolled }" :inert="isManualFocusMode">
      <nav v-if="layout.kind === 'double-island'" class="site-topbar__home site-topbar__nav" aria-label="首页导航">
        <div class="site-topbar__island site-topbar__island--leading">
          <TopbarMessage v-if="messageContext" :context="messageContext" :welcome="appStore.config?.siteTitle ?? '翎巡'" :active="messageActive" />
          <span class="site-topbar__rule" aria-hidden="true"></span>
          <a href="/" class="site-topbar__link" :class="{ 'is-active': activeRoute === 'home' }" :aria-current="activeRoute === 'home' ? 'page' : undefined" @click.prevent="navigateTo('/')">首页</a>
          <a href="/blog" class="site-topbar__link" :class="{ 'is-active': activeRoute === 'blog' }" :aria-current="activeRoute === 'blog' ? 'page' : undefined" @click.prevent="navigateTo('/blog')">博客</a>
          <a href="/timeline" class="site-topbar__link" :class="{ 'is-active': activeRoute === 'timeline' }" :aria-current="activeRoute === 'timeline' ? 'page' : undefined" @click.prevent="navigateTo('/timeline')">编年史</a>
        </div>
        <div class="site-topbar__bridge site-topbar__music--bridge">
          <MusicDailyPill />
        </div>
        <div class="site-topbar__island site-topbar__island--trailing" aria-label="首页状态控制">
          <div class="site-topbar__music site-topbar__music--mobile"><MusicDailyPill compact /></div>
          <div class="site-topbar__steam" aria-label="Steam 状态"><SteamBento /></div>
          <FocusModeToggle />
          <div class="site-topbar__theme-wrap"><ThemeToggle /><span v-if="showMermaidHint" class="site-topbar__hint" role="tooltip">图表已适配深色配色</span></div>
        </div>
      </nav>

      <nav v-else class="site-topbar__public site-topbar__nav" aria-label="主导航">
        <button v-if="showBack || activeRoute === 'blog'" type="button" class="site-topbar__back" :class="{ 'site-topbar__back--narrow-only': !showBack }" aria-label="返回上一页" @click="handleBack"><ArrowLeft :size="17" aria-hidden="true" /><span>返回</span></button>
        <TopbarMessage v-if="messageContext" :context="messageContext" :welcome="appStore.config?.siteTitle ?? '翎巡'" :active="messageActive" />
        <span class="site-topbar__rule" aria-hidden="true"></span>
        <a href="/" class="site-topbar__link" :class="{ 'is-active': activeRoute === 'home' }" :aria-current="activeRoute === 'home' ? 'page' : undefined" @click.prevent="navigateTo('/')">首页</a>
        <a href="/blog" class="site-topbar__link" :class="{ 'is-active': activeRoute === 'blog' }" :aria-current="activeRoute === 'blog' ? 'page' : undefined" @click.prevent="navigateTo('/blog')">博客</a>
        <a href="/timeline" class="site-topbar__link" :class="{ 'is-active': activeRoute === 'timeline' }" :aria-current="activeRoute === 'timeline' ? 'page' : undefined" @click.prevent="navigateTo('/timeline')">编年史</a>
        <div class="site-topbar__music site-topbar__music--public"><MusicDailyPill compact /></div>
        <div class="site-topbar__public-tools" aria-label="阅读与显示设置"><FocusModeToggle compact /><ThemeToggle /></div>
      </nav>
    </div>

    <button v-if="isManualFocusMode" type="button" class="site-topbar__focus-peek" aria-label="退出沉浸阅读" @click="focusModeStore.exitFocusMode"><EyeOff :size="14" aria-hidden="true" /><span>沉浸阅读中</span><kbd>Esc</kbd></button>
  </header>
</template>

<style scoped>
.site-topbar { --topbar-height: 64px; position: relative; z-index: var(--z-fixed); pointer-events: none; font-family: var(--font-family-ui); }
/* 只过渡 opacity：frame 是 backdrop-filter 玻璃岛的父级，transform 动画会迫使 GPU 每帧重新采样模糊背景（极光/唱片持续运动），是顶栏卡顿的根源。 */
/* ===== 场景衔接：帧宽平滑形变 + 导航退场淡出 ===== */
/* 玻璃框架是持久节点，宽度由 header 上的场景类驱动变量；路由确认（交换点）
   时类翻转，宽度以一次性过渡滑向目标场景，消除此前的瞬时跳宽。
   历史结论仍然成立：frame 不做持续性 transform 动画（backdrop-filter 玻璃岛
   会被迫逐帧重采样，极光/唱片持续运动时是顶栏卡顿根源）——宽度形变仅在
   路由交换瞬间发生一次，属可接受的一次性成本。 */
.site-topbar--double-island { --topbar-frame-w: min(1240px, calc(100vw - 32px)); }
.site-topbar--single-island { --topbar-frame-w: min(920px, calc(100vw - 32px)); }
.site-topbar__frame { position: fixed; inset: 12px 0 auto; z-index: var(--z-fixed); display: flex; justify-content: center; width: var(--topbar-frame-w, min(1240px, calc(100vw - 32px))); margin-inline: auto; height: var(--topbar-height); pointer-events: none; transition: opacity .28s var(--ease-standard), width .38s var(--ease-out-expo); }
/* 旧导航淡出仅用于 public↔public 的 80-110ms 短窗（轻微脉冲提示换页）；
   home-public 退场窗长达 360ms，若提前淡出会留下空杆期——该场景下旧导航
   保持可见直到交换点，由 swap-in 与帧宽形变完成衔接。 */
.site-topbar__nav { transition: opacity .15s var(--ease-standard), transform .15s var(--ease-standard); }
:global(html[data-scene-transition='public-public']) .site-topbar[data-scene-phase='exiting'] .site-topbar__nav,
:global(html[data-scene-transition='public-public']) .site-topbar[data-scene-phase='swapping'] .site-topbar__nav { opacity: 0; transform: translateY(-4px); }
:global(html[data-scene-transition='public-public'][data-route-direction='back']) .site-topbar[data-scene-phase='exiting'] .site-topbar__nav,
:global(html[data-scene-transition='public-public'][data-route-direction='back']) .site-topbar[data-scene-phase='swapping'] .site-topbar__nav { transform: translateY(4px); }
.site-topbar__home, .site-topbar__public { pointer-events: auto; min-height: var(--topbar-height); box-sizing: border-box; align-items: stretch; animation: site-topbar-swap-in .34s var(--ease-out-expo) both; }
@keyframes site-topbar-swap-in { from { opacity: 0; } to { opacity: 1; } }
/* 宽度职责上移：导航铺满由场景变量驱动的 frame，宽度形变才能整体平滑 */
.site-topbar__home { width: 100%; }
.site-topbar__public { width: 100%; }
.site-topbar__home { display: grid; grid-template-columns: minmax(0, max-content) minmax(0, 1fr) minmax(0, max-content); gap: 0; }
.site-topbar__public { display: flex; justify-content: center; gap: 8px; padding: 6px 14px; border: 1px solid var(--scene-shell-border, var(--border-glass)); border-radius: var(--radius-full); background: color-mix(in srgb, var(--scene-shell-surface-strong, var(--bg-glass-strong)) 86%, transparent); box-shadow: var(--scene-shell-shadow, var(--shadow-glass)); -webkit-backdrop-filter: blur(14px) saturate(140%); backdrop-filter: blur(14px) saturate(140%); transition: background-color .3s var(--ease-standard), box-shadow .3s var(--ease-standard); }
.site-topbar__island { display: flex; align-items: center; min-width: 0; padding: 6px 16px; border: 1px solid var(--scene-shell-border, var(--border-glass)); background: color-mix(in srgb, var(--scene-shell-surface-strong, var(--bg-glass-strong)) 88%, transparent); -webkit-backdrop-filter: blur(14px) saturate(140%); backdrop-filter: blur(14px) saturate(140%); box-shadow: var(--scene-shell-shadow, var(--shadow-glass)); transition: background-color .3s var(--ease-standard), box-shadow .3s var(--ease-standard); }
/* 滚动态：不再位移/缩放（几何变化会让 backdrop-filter 逐帧重采样），改为玻璃密度加深这一纯绘制提示。 */
.site-topbar__frame--scrolled .site-topbar__island,
.site-topbar__frame--scrolled .site-topbar__public { background: color-mix(in srgb, var(--scene-shell-surface-strong, var(--bg-glass-strong)) 96%, transparent); box-shadow: 0 12px 36px rgba(31, 22, 14, 0.12), var(--scene-shell-shadow, var(--shadow-glass)); }
.site-topbar--focused .site-topbar__frame { opacity: 0; pointer-events: none; }
/* 阅读沉浸（自动触发）保留顶栏：只把玻璃密度加深到滚动态，提示仍在沉浸中 */
.site-topbar--reading .site-topbar__island,
.site-topbar--reading .site-topbar__public,
.site-topbar--reading .site-topbar__music--bridge { background: color-mix(in srgb, var(--scene-shell-surface-strong, var(--bg-glass-strong)) 94%, transparent); }
/* 文章正文紧贴顶栏经过：短阴影保留悬浮层次，避免滚动态的大阴影再压住一行字。 */
.site-topbar--article .site-topbar__public {
  background: rgba(var(--public-scrim-rgb), 0.96);
  box-shadow: 0 2px 8px rgba(31, 22, 14, 0.1);
}
.site-topbar__island--leading { border-radius: 18px 8px 8px 18px; gap: 12px; }
.site-topbar__island--trailing { border-radius: 8px 18px 18px 8px; gap: 6px; justify-content: flex-end; }
.site-topbar__bridge { display: flex; align-items: center; justify-content: center; min-width: 0; padding-inline: 10px; }
.site-topbar__music { display: inline-flex; min-width: 0; }
.site-topbar__music--bridge { border: 1px solid var(--scene-shell-border, var(--border-glass)); border-radius: var(--radius-full); background: color-mix(in srgb, var(--scene-shell-surface-strong, var(--bg-glass-strong)) 88%, transparent); box-shadow: var(--scene-shell-shadow, var(--shadow-glass)); -webkit-backdrop-filter: blur(14px) saturate(140%); backdrop-filter: blur(14px) saturate(140%); }
.site-topbar__music--mobile { display: none; }
.site-topbar__music--public { margin-left: 3px; }
.site-topbar__brand, .site-topbar__back, .site-topbar__icon-button { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; border: 0; color: var(--text-main); background: transparent; cursor: pointer; font: inherit; scale: 1; transition: color .2s ease, background-color .2s ease, scale var(--press-out) var(--ease-spring), transform .18s var(--ease-spring); }
.site-topbar__brand:active, .site-topbar__back:active, .site-topbar__icon-button:active { scale: var(--press-sink); transition-duration: var(--press-in); transition-timing-function: var(--ease-standard); }
.site-topbar__brand { gap: 7px; padding: 0 4px; font-family: var(--font-family-display-serif); font-weight: 700; white-space: nowrap; }
.site-topbar__brand-mark { color: var(--accent); font-family: Georgia, serif; }
.site-topbar__back { gap: 5px; padding-inline: 8px; border-radius: var(--radius-full); color: var(--text-muted); font-size: .84rem; }
.site-topbar__back--narrow-only { display: none; }
.site-topbar__rule { width: 1px; height: 26px; background: var(--border-glass); flex: 0 0 auto; }
.site-topbar__link { position: relative; display: inline-flex; align-items: center; justify-content: center; min-width: 46px; min-height: 44px; padding: 0 8px; color: var(--text-muted); text-decoration: none; font-size: .85rem; white-space: nowrap; scale: 1; transition: color .2s ease, scale var(--press-out) var(--ease-spring); }
.site-topbar__link:active { scale: var(--press-sink); transition-duration: var(--press-in); transition-timing-function: var(--ease-standard); }
.site-topbar__link::after { content: ''; position: absolute; left: 6px; right: 6px; bottom: 5px; height: 1px; background: var(--accent); transform: scaleX(0); transform-origin: left; transition: transform .24s var(--ease-out-expo); }
.site-topbar__link:hover, .site-topbar__link.is-active { color: var(--text-main); }
.site-topbar__link:hover::after, .site-topbar__link.is-active::after { transform: scaleX(1); }
.site-topbar__steam { min-width: 0; max-width: 210px; overflow: visible; }
.site-topbar__steam :deep(.steam-terminal) { max-width: 210px; border-radius: 10px; }
.site-topbar__steam :deep(.terminal-row--meta) { display: none; }
.site-topbar__steam :deep(.terminal-detail-panel) { position: absolute !important; top: calc(100% + 8px); right: 0; width: 320px !important; z-index: var(--z-popover); }
.site-topbar__icon-button { width: 44px; height: 44px; border-radius: var(--radius-full); color: var(--text-muted); }
.site-topbar__icon-button:hover, .site-topbar__icon-button:focus-visible { color: var(--text-main); background: var(--bg-glass); }
.site-topbar__icon-button.is-muted { color: var(--color-secondary); }
.site-topbar__theme-wrap { position: relative; display: flex; align-items: center; }
.site-topbar__hint { position: absolute; top: calc(100% + 8px); right: 0; padding: 7px 10px; border: 1px solid var(--border-glass); border-radius: 10px; background: var(--bg-glass-strong); color: var(--text-muted); font-size: .7rem; white-space: nowrap; pointer-events: none; }
.site-topbar__public-tools { display: flex; align-items: center; gap: 3px; margin-left: 8px; padding-left: 5px; border-left: 1px solid var(--border-glass); }
.site-topbar__focus-peek { position: fixed; top: 12px; left: 50%; z-index: calc(var(--z-fixed) + 1); display: inline-flex; align-items: center; gap: 7px; min-height: 44px; padding: 6px 10px; border: 1px solid color-mix(in srgb, var(--accent) 42%, transparent); border-radius: var(--radius-full); background: var(--bg-glass-strong); color: var(--text-main); transform: translateX(-50%); cursor: pointer; font-size: .75rem; pointer-events: auto; }
.site-topbar__focus-peek kbd { padding: 2px 5px; border: 1px solid var(--border-glass); border-radius: 4px; color: var(--text-muted); font-size: .65rem; }
:where(.site-topbar button, .site-topbar a):focus-visible { outline: 2px solid var(--public-focus-ring); outline-offset: 2px; }
@media (max-width: 900px) { .site-topbar__steam { display: none; } .site-topbar__bridge { display: none; } .site-topbar__music--mobile { display: inline-flex; } .site-topbar__island--leading { gap: 6px; } }
@media (max-width: 768px) {
  .site-topbar__frame { inset: calc(8px + env(safe-area-inset-top, 0px)) 8px auto; width: auto; height: 54px; }
  .site-topbar__home, .site-topbar__public { width: 100%; min-width: 0; min-height: 54px; overflow: hidden; }
  .site-topbar__music--mobile { min-width: 0; max-width: 100%; overflow: hidden; }
  .site-topbar__home { display: flex; gap: 0; padding: 3px 4px; border: 1px solid var(--scene-shell-border, var(--border-glass)); border-radius: 16px; background: color-mix(in srgb, var(--scene-shell-surface-strong, var(--bg-glass-strong)) 88%, transparent); box-shadow: var(--scene-shell-shadow, var(--shadow-glass)); }
  .site-topbar__home .site-topbar__bridge { display: none; }
  .site-topbar__island { min-width: 0; padding-inline: 2px; border: 0; background: transparent; box-shadow: none; }
  /* 首岛只吃播放甲板让出的剩余空间（basis 0）：歌名保住可读宽度，
     品牌文字按需截断 */
  .site-topbar__island--leading { flex: 1 1 0; gap: 2px; border-radius: 0; overflow: hidden; }
  /* 播放甲板原地替换胶囊时不得把主题/专注按钮挤出胶囊边缘：
     尾岛允许收缩（min-width:0），甲板在预算内截断歌名而不是顶破容器 */
  .site-topbar__island--trailing { flex: 0 1 auto; min-width: 0; gap: 1px; border-radius: 0; }
  .site-topbar__rule, .site-topbar__home .site-topbar__link { display: none; }
  .site-topbar__brand { flex: 1 1 auto; min-width: 44px; justify-content: flex-start; overflow: hidden; }
  .site-topbar__island--trailing :deep(.focus-mode-toggle) { display: none; }
  .site-topbar__island--trailing .site-topbar__theme-wrap { flex: 0 0 62px; }
  /* 44px 条内按钮收进 36px，避免上下溢出胶囊弧线；间距放宽消除贴边 */
  .site-topbar__public { padding: 3px 6px; gap: 4px; }
  .site-topbar__public .site-topbar__link, .site-topbar__public .site-topbar__rule { display: none; }
  .site-topbar__public .site-topbar__brand { margin-right: auto; justify-content: flex-start; }
  .site-topbar__public .site-topbar__back { min-width: 44px; min-height: 44px; padding-inline: 0; }
  .site-topbar__back--narrow-only { display: inline-flex; }
  .site-topbar__public .site-topbar__back span { display: none; }
  .site-topbar__music--public { flex: 0 0 44px; margin-left: 0; }
  .site-topbar__public-tools { flex: 0 0 auto; margin-left: 2px; padding-left: 0; border-left: 0; gap: 2px; }
  .site-topbar__public-tools :deep(.focus-mode-toggle) { display: none; }
  .site-topbar__public-tools .site-topbar__icon-button { width: 36px; height: 36px; }
}
@media (max-width: 360px) {
  .site-topbar__island--trailing .site-topbar__icon-button, .site-topbar__public-tools .site-topbar__icon-button { display: none; }
}
@media (min-width: 1101px) {
  .site-topbar--double-island { --topbar-frame-w: min(1400px, calc(100vw - 48px)); }
  .site-topbar__home {
    grid-template-columns: minmax(0, max-content) minmax(0, 1fr) minmax(0, max-content);
  }

  .site-topbar__island { padding-inline: 18px; }
  .site-topbar__island--leading { gap: 14px; }
  .site-topbar__island--trailing { gap: 5px; }
  .site-topbar__brand { font-size: clamp(.94rem, .86rem + .18vw, 1.06rem); font-weight: 600; }
  .site-topbar__link { min-width: 46px; padding-inline: 8px; font-size: clamp(.86rem, .82rem + .12vw, .94rem); font-weight: 500; }
  .site-topbar__steam { max-width: 210px; }
  .site-topbar__steam :deep(.steam-terminal) { max-width: 210px; }
}
@media (min-width: 901px) and (max-width: 1100px) {
  .site-topbar__home {
    width: calc(100vw - 32px);
    grid-template-columns: minmax(0, max-content) minmax(0, 1fr) minmax(0, max-content);
  }

  .site-topbar__island { padding-inline: 12px; }
  .site-topbar__island--leading { gap: 9px; }
  .site-topbar__island--trailing { gap: 4px; }
  .site-topbar__brand { font-size: .9rem; font-weight: 600; }
  .site-topbar__link { min-width: 44px; padding-inline: 6px; font-size: .82rem; font-weight: 500; }
  .site-topbar__steam { max-width: 178px; }
  .site-topbar__steam :deep(.steam-terminal) { max-width: 178px; }
}
@media (prefers-reduced-motion: reduce) { .site-topbar__frame { transition-duration: .01ms !important; } .site-topbar__nav { transition-duration: .01ms !important; } .site-topbar__home, .site-topbar__public { animation-duration: .01ms !important; } .site-topbar__link::after { transition-duration: .01ms !important; } }
</style>
