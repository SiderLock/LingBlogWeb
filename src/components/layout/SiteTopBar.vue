<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useAttrs } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, EyeOff } from '@lucide/vue';
import ThemeToggle from '../common/ThemeToggle.vue';
import FocusModeToggle from '../common/FocusModeToggle.vue';
import SteamBento from '../home/SteamBento.vue';
import AdminTopBar from './AdminTopBar.vue';
import { useAppStore } from '../../stores/app';
import { useThemeStore } from '../../stores/theme';
import { useFocusModeStore } from '../../stores/focusMode';
import { useViewTransition } from '../../composables/useViewTransition';
import { resolveTopBarLayout, resolveTopBarMode } from '../../utils/topBar';
import { TRACKS } from '../../data/tracks';
import type { SceneMode } from '../../types/models';
import { useSceneStore } from '../../stores/scene';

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
const themeStore = useThemeStore();
const focusModeStore = useFocusModeStore();
const { navigateWithTransition } = useViewTransition(router);

const sceneMode = computed(() => props.mode ?? resolveTopBarMode({ path: route.path, name: String(route.name ?? ''), meta: route.meta }));
const layout = computed(() => resolveTopBarLayout(sceneMode.value));
const scenePhase = computed(() => sceneStore.transitionPhase);
const isFocusMode = computed(() => focusModeStore.isFocusMode);
const isDark = computed(() => themeStore.isDark);
const showBack = computed(() => props.showBack || route.name === 'BlogDetail' || route.name === 'Timeline');
const showMermaidHint = computed(() => isDark.value && route.name === 'BlogDetail');
const isScrolled = ref(false);

const activeRoute = computed(() => {
  if (route.path === '/') return 'home';
  if (route.path.startsWith('/blog')) return 'blog';
  if (route.path.startsWith('/timeline')) return 'timeline';
  return '';
});

// 中央胶囊：首页显示当前轨道（URL hash 与首页滚动保持同步），
// 其他页面显示实时时钟——填补顶栏中部的大片空白。
const homeTrackIndex = ref(0);
function syncHomeTrackFromHash() {
  const slug = window.location.hash.replace(/^#/, '');
  const idx = TRACKS.findIndex((track) => track.slug === slug);
  homeTrackIndex.value = idx >= 0 ? idx : 0;
}
const homeTrack = computed(() => TRACKS[homeTrackIndex.value]);

const clockTime = ref('');
const clockDate = ref('');
let clockTimer: number | undefined;
function tickClock() {
  const now = new Date();
  clockTime.value = now.toLocaleTimeString('zh-CN', { hour12: false });
  clockDate.value = now.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric', weekday: 'short' });
}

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
  void router.push(route.name === 'BlogDetail' ? '/blog' : '/');
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isFocusMode.value) focusModeStore.exitFocusMode();
}

onMounted(() => {
  handleScroll();
  syncHomeTrackFromHash();
  tickClock();
  window.addEventListener('scroll', handleScroll, { passive: true });
  window.addEventListener('keydown', handleKeydown);
  window.addEventListener('hashchange', syncHomeTrackFromHash);
  clockTimer = window.setInterval(tickClock, 1000);
});

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll);
  window.removeEventListener('keydown', handleKeydown);
  window.removeEventListener('hashchange', syncHomeTrackFromHash);
  if (scrollRaf !== undefined) cancelAnimationFrame(scrollRaf);
  if (clockTimer !== undefined) window.clearInterval(clockTimer);
});
</script>

<template>
  <AdminTopBar v-if="sceneMode === 'admin'" />

  <header
    v-else-if="sceneMode !== 'auth'"
    class="site-topbar"
    :class="[
      `site-topbar--${layout.kind}`,
      { 'site-topbar--focused': isFocusMode, 'site-topbar--reduced-effects': props.reducedEffects },
    ]"
    :data-scene-mode="sceneMode"
    :data-scene-phase="scenePhase"
  >
    <div class="site-topbar__frame" :class="{ 'site-topbar__frame--scrolled': isScrolled }">
      <nav v-if="layout.kind === 'double-island'" class="site-topbar__home" aria-label="首页导航">
        <div class="site-topbar__island site-topbar__island--leading">
          <button type="button" class="site-topbar__brand" aria-label="返回首页" @click="navigateTo('/')">
            <span class="site-topbar__brand-mark" aria-hidden="true">✦</span>
            <span>{{ appStore.config?.siteTitle ?? '翎巡' }}</span>
          </button>
          <span class="site-topbar__rule" aria-hidden="true"></span>
          <a href="/" class="site-topbar__link" :class="{ 'is-active': activeRoute === 'home' }" :aria-current="activeRoute === 'home' ? 'page' : undefined" @click.prevent="navigateTo('/')">首页</a>
          <a href="/blog" class="site-topbar__link" :class="{ 'is-active': activeRoute === 'blog' }" :aria-current="activeRoute === 'blog' ? 'page' : undefined" @click.prevent="navigateTo('/blog')">博客</a>
          <a href="/timeline" class="site-topbar__link" :class="{ 'is-active': activeRoute === 'timeline' }" :aria-current="activeRoute === 'timeline' ? 'page' : undefined" @click.prevent="navigateTo('/timeline')">编年史</a>
        </div>
        <div class="site-topbar__bridge">
          <div v-if="activeRoute === 'home'" class="site-topbar__track-chip" :title="`当前轨道：${homeTrack?.title ?? ''}`">
            <span class="site-topbar__track-index">{{ String(homeTrackIndex + 1).padStart(2, '0') }}</span>
            <span class="site-topbar__track-name">{{ homeTrack?.title }}</span>
            <span class="site-topbar__track-kaomoji" aria-hidden="true">{{ homeTrack?.kaomoji }}</span>
          </div>
          <div v-else class="site-topbar__clock" aria-label="当前时间">
            <span class="site-topbar__clock-date">{{ clockDate }}</span>
            <span class="site-topbar__clock-time">{{ clockTime }}</span>
          </div>
        </div>
        <div class="site-topbar__island site-topbar__island--trailing" aria-label="首页状态控制">
          <div class="site-topbar__steam" aria-label="Steam 状态"><SteamBento /></div>
          <FocusModeToggle />
          <div class="site-topbar__theme-wrap"><ThemeToggle /><span v-if="showMermaidHint" class="site-topbar__hint" role="tooltip">图表已适配深色配色</span></div>
        </div>
      </nav>

      <nav v-else class="site-topbar__public" aria-label="主导航">
        <button v-if="showBack" type="button" class="site-topbar__back" aria-label="返回上一页" @click="handleBack"><ArrowLeft :size="17" aria-hidden="true" /><span>返回</span></button>
        <button type="button" class="site-topbar__brand" aria-label="返回首页" @click="navigateTo('/')"><span class="site-topbar__brand-mark" aria-hidden="true">✦</span><span>{{ appStore.config?.siteTitle ?? '翎巡' }}</span></button>
        <span class="site-topbar__rule" aria-hidden="true"></span>
        <a href="/" class="site-topbar__link" :class="{ 'is-active': activeRoute === 'home' }" :aria-current="activeRoute === 'home' ? 'page' : undefined" @click.prevent="navigateTo('/')">首页</a>
        <a href="/blog" class="site-topbar__link" :class="{ 'is-active': activeRoute === 'blog' }" :aria-current="activeRoute === 'blog' ? 'page' : undefined" @click.prevent="navigateTo('/blog')">博客</a>
        <a href="/timeline" class="site-topbar__link" :class="{ 'is-active': activeRoute === 'timeline' }" :aria-current="activeRoute === 'timeline' ? 'page' : undefined" @click.prevent="navigateTo('/timeline')">编年史</a>
        <div class="site-topbar__public-tools" aria-label="阅读与显示设置"><span class="site-topbar__public-clock" aria-label="当前时间">{{ clockTime }}</span><FocusModeToggle compact /><ThemeToggle /></div>
      </nav>
    </div>

    <button v-if="isFocusMode" type="button" class="site-topbar__focus-peek" aria-label="退出沉浸阅读" @click="focusModeStore.exitFocusMode"><EyeOff :size="14" aria-hidden="true" /><span>沉浸阅读中</span><kbd>Esc</kbd></button>
  </header>
</template>

<style scoped>
.site-topbar { --topbar-height: 64px; position: relative; z-index: var(--z-fixed); pointer-events: none; font-family: var(--font-family-ui); }
/* 只过渡 opacity：frame 是 backdrop-filter 玻璃岛的父级，transform 动画会迫使 GPU 每帧重新采样模糊背景（极光/唱片持续运动），是顶栏卡顿的根源。 */
.site-topbar__frame { position: fixed; inset: 12px 0 auto; z-index: var(--z-fixed); display: flex; justify-content: center; height: var(--topbar-height); pointer-events: none; transition: opacity .28s var(--ease-standard); }
.site-topbar__home, .site-topbar__public { pointer-events: auto; min-height: var(--topbar-height); box-sizing: border-box; align-items: stretch; animation: site-topbar-swap-in .34s var(--ease-out-expo) both; }
@keyframes site-topbar-swap-in { from { opacity: 0; } to { opacity: 1; } }
.site-topbar__home { width: min(1240px, calc(100vw - 32px)); }
.site-topbar__public { width: min(920px, calc(100vw - 32px)); }
.site-topbar__home { display: grid; grid-template-columns: minmax(0, max-content) minmax(0, 1fr) minmax(0, max-content); gap: 0; }
.site-topbar__public { display: flex; justify-content: center; gap: 8px; padding: 6px 14px; border: 1px solid var(--scene-shell-border, var(--border-glass)); border-radius: var(--radius-full); background: color-mix(in srgb, var(--scene-shell-surface-strong, var(--bg-glass-strong)) 86%, transparent); box-shadow: var(--scene-shell-shadow, var(--shadow-glass)); -webkit-backdrop-filter: blur(14px) saturate(140%); backdrop-filter: blur(14px) saturate(140%); transition: background-color .3s var(--ease-standard), box-shadow .3s var(--ease-standard); }
.site-topbar__island { display: flex; align-items: center; min-width: 0; padding: 6px 16px; border: 1px solid var(--scene-shell-border, var(--border-glass)); background: color-mix(in srgb, var(--scene-shell-surface-strong, var(--bg-glass-strong)) 88%, transparent); -webkit-backdrop-filter: blur(14px) saturate(140%); backdrop-filter: blur(14px) saturate(140%); box-shadow: var(--scene-shell-shadow, var(--shadow-glass)); transition: background-color .3s var(--ease-standard), box-shadow .3s var(--ease-standard); }
/* 滚动态：不再位移/缩放（几何变化会让 backdrop-filter 逐帧重采样），改为玻璃密度加深这一纯绘制提示。 */
.site-topbar__frame--scrolled .site-topbar__island,
.site-topbar__frame--scrolled .site-topbar__public { background: color-mix(in srgb, var(--scene-shell-surface-strong, var(--bg-glass-strong)) 96%, transparent); box-shadow: 0 12px 36px rgba(31, 22, 14, 0.12), var(--scene-shell-shadow, var(--shadow-glass)); }
.site-topbar--focused .site-topbar__frame { opacity: 0; pointer-events: none; }
.site-topbar__island--leading { border-radius: 18px 8px 8px 18px; gap: 12px; }
.site-topbar__island--trailing { border-radius: 8px 18px 18px 8px; gap: 6px; justify-content: flex-end; }
.site-topbar__bridge { display: flex; align-items: center; justify-content: center; min-width: 0; padding-inline: 10px; }
/* 轨道指示胶囊（首页）：hash 与滚动同步，翻页时实时更新 */
.site-topbar__track-chip { display: inline-flex; align-items: center; gap: 8px; max-width: 100%; padding: 6px 16px; border: 1px solid var(--scene-shell-border, var(--border-glass)); border-radius: var(--radius-full); background: color-mix(in srgb, var(--scene-shell-surface-strong, var(--bg-glass-strong)) 88%, transparent); box-shadow: var(--scene-shell-shadow, var(--shadow-glass)); -webkit-backdrop-filter: blur(14px) saturate(140%); backdrop-filter: blur(14px) saturate(140%); white-space: nowrap; overflow: hidden; }
.site-topbar__track-index { font-family: 'JetBrains Mono', monospace; font-size: .78rem; font-weight: 700; letter-spacing: .08em; color: var(--accent); }
.site-topbar__track-name { font-size: .8rem; font-weight: 600; color: var(--text-main); }
.site-topbar__track-kaomoji { font-size: .72rem; color: var(--text-muted); }
/* 时钟胶囊（非首页）：逐秒走字，填充顶栏中部 */
.site-topbar__clock { display: inline-flex; align-items: baseline; gap: 9px; padding: 6px 16px; border: 1px solid var(--scene-shell-border, var(--border-glass)); border-radius: var(--radius-full); background: color-mix(in srgb, var(--scene-shell-surface-strong, var(--bg-glass-strong)) 88%, transparent); box-shadow: var(--scene-shell-shadow, var(--shadow-glass)); -webkit-backdrop-filter: blur(14px) saturate(140%); backdrop-filter: blur(14px) saturate(140%); }
.site-topbar__clock-date { font-size: .72rem; color: var(--text-muted); }
.site-topbar__clock-time { font-family: 'JetBrains Mono', monospace; font-size: .8rem; font-weight: 600; letter-spacing: .06em; color: var(--text-main); font-variant-numeric: tabular-nums; }
.site-topbar__brand, .site-topbar__back, .site-topbar__icon-button { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; border: 0; color: var(--text-main); background: transparent; cursor: pointer; font: inherit; }
.site-topbar__brand { gap: 7px; padding: 0 4px; font-family: var(--font-family-display-serif); font-weight: 700; white-space: nowrap; }
.site-topbar__brand-mark { color: var(--accent); font-family: Georgia, serif; }
.site-topbar__back { gap: 5px; padding-inline: 8px; color: var(--text-muted); font-size: .84rem; }
.site-topbar__rule { width: 1px; height: 26px; background: var(--border-glass); flex: 0 0 auto; }
.site-topbar__link { position: relative; display: inline-flex; align-items: center; justify-content: center; min-width: 46px; min-height: 44px; padding: 0 8px; color: var(--text-muted); text-decoration: none; font-size: .85rem; white-space: nowrap; }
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
.site-topbar__public-clock { padding-inline: 5px; font-family: 'JetBrains Mono', monospace; font-size: .74rem; font-weight: 600; letter-spacing: .05em; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.site-topbar__focus-peek { position: fixed; top: 12px; left: 50%; z-index: calc(var(--z-fixed) + 1); display: inline-flex; align-items: center; gap: 7px; min-height: 44px; padding: 6px 10px; border: 1px solid color-mix(in srgb, var(--accent) 42%, transparent); border-radius: var(--radius-full); background: var(--bg-glass-strong); color: var(--text-main); transform: translateX(-50%); cursor: pointer; font-size: .75rem; pointer-events: auto; }
.site-topbar__focus-peek kbd { padding: 2px 5px; border: 1px solid var(--border-glass); border-radius: 4px; color: var(--text-muted); font-size: .65rem; }
:where(.site-topbar button, .site-topbar a):focus-visible { outline: 2px solid color-mix(in srgb, var(--accent) 72%, white); outline-offset: 2px; }
@media (max-width: 900px) { .site-topbar__steam { display: none; } .site-topbar__bridge { display: none; } .site-topbar__island--leading { gap: 6px; } }
@media (max-width: 768px) {
  .site-topbar__frame { inset: calc(8px + env(safe-area-inset-top, 0px)) 8px auto; height: 44px; }
  .site-topbar__home, .site-topbar__public { width: 100%; min-width: 0; min-height: 44px; overflow: hidden; }
  .site-topbar__home { display: flex; gap: 0; padding: 3px 4px; border: 1px solid var(--scene-shell-border, var(--border-glass)); border-radius: 16px; background: color-mix(in srgb, var(--scene-shell-surface-strong, var(--bg-glass-strong)) 88%, transparent); box-shadow: var(--scene-shell-shadow, var(--shadow-glass)); }
  .site-topbar__home .site-topbar__bridge { display: none; }
  .site-topbar__island { min-width: 0; padding-inline: 2px; border: 0; background: transparent; box-shadow: none; }
  .site-topbar__island--leading { flex: 1 1 auto; gap: 2px; border-radius: 0; overflow: hidden; }
  .site-topbar__island--trailing { flex: 0 0 auto; gap: 1px; border-radius: 0; }
  .site-topbar__rule, .site-topbar__home .site-topbar__link { display: none; }
  .site-topbar__brand { flex: 1 1 auto; min-width: 44px; justify-content: flex-start; overflow: hidden; }
  .site-topbar__brand span:last-child { max-width: 7em; overflow: hidden; text-overflow: ellipsis; }
  .site-topbar__island--trailing .focus-mode-toggle__label { display: none; }
  .site-topbar__island--trailing .site-topbar__theme-wrap { flex: 0 0 62px; }
  .site-topbar__public { padding: 2px 4px; gap: 1px; }
  .site-topbar__public .site-topbar__link, .site-topbar__public .site-topbar__rule { display: none; }
  .site-topbar__public-clock { display: none; }
  .site-topbar__public .site-topbar__brand { margin-right: auto; justify-content: flex-start; }
  .site-topbar__public-tools { flex: 0 0 auto; margin-left: 0; padding-left: 0; border-left: 0; }
}
@media (max-width: 360px) {
  .site-topbar__brand span:last-child { display: none; }
  .site-topbar__island--trailing .site-topbar__icon-button, .site-topbar__public-tools .site-topbar__icon-button { display: none; }
}
@media (min-width: 1101px) {
  .site-topbar__home {
    width: min(1400px, calc(100vw - 48px));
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
  .site-topbar__track-chip, .site-topbar__clock { padding-inline: 12px; }
  .site-topbar__track-kaomoji { display: none; }
  .site-topbar__steam { max-width: 178px; }
  .site-topbar__steam :deep(.steam-terminal) { max-width: 178px; }
}
@media (prefers-reduced-motion: reduce) { .site-topbar__frame { transition-duration: .01ms !important; } .site-topbar__home, .site-topbar__public { animation-duration: .01ms !important; } .site-topbar__link::after { transition-duration: .01ms !important; } }
</style>
