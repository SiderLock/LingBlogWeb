<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { ArrowLeft, EyeOff, House as Home, Menu, Moon, Sun, Volume2, VolumeX, X } from '@lucide/vue';
import ThemeToggle from '../common/ThemeToggle.vue';
import FocusModeToggle from '../common/FocusModeToggle.vue';
import SteamBento from '../home/SteamBento.vue';
import { useAppStore } from '../../stores/app';
import { useSound } from '../../composables/useSound';
import { useThemeStore } from '../../stores/theme';
import { useFocusModeStore } from '../../stores/focusMode';
import { useViewTransition } from '../../composables/useViewTransition';

const props = defineProps<{
  showBack?: boolean;
  reducedEffects?: boolean;
}>();

const emit = defineEmits<{
  back: [];
}>();

const router = useRouter();
const route = useRoute();
const store = useAppStore();
const themeStore = useThemeStore();
const focusModeStore = useFocusModeStore();
const { navigateWithTransition } = useViewTransition(router);
const { isMuted, toggleMute } = useSound();
const isScrolled = ref(false);
const isMobileMenuOpen = ref(false);

const isDark = computed(() => themeStore.isDark);

// 博客详情页 + 深色模式时显示 mermaid 提示
const showMermaidHint = computed(() => {
  return isDark.value && route.name === 'BlogDetail';
});
const isFocusMode = computed(() => focusModeStore.isFocusMode);

function toggleTheme(event: MouseEvent) {
  const rect = (event.currentTarget as HTMLElement | null)?.getBoundingClientRect();
  themeStore.toggleTheme(rect ? {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  } : undefined);
}

function navigateTo(path: string) {
  isMobileMenuOpen.value = false;
  navigateWithTransition(path);
}

// 当前路由高亮
const activeRoute = computed(() => {
  if (route.path === '/') return 'home';
  if (route.path.startsWith('/blog')) return 'blog';
  if (route.path.startsWith('/timeline')) return 'timeline';
  return '';
});

let scrollRafId: number | undefined;
const handleScroll = () => {
  if (scrollRafId !== undefined) return;
  scrollRafId = requestAnimationFrame(() => {
    // 进入/离开使用不同阈值，避免临界点反复吸附。
    isScrolled.value = isScrolled.value ? window.scrollY > 24 : window.scrollY > 72;
    scrollRafId = undefined;
  });
};

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isFocusMode.value) {
    focusModeStore.exitFocusMode();
  }
}

watch(isFocusMode, (active) => {
  if (active) isMobileMenuOpen.value = false;
});

onMounted(() => {
  handleScroll();
  window.addEventListener('scroll', handleScroll, { passive: true });
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll);
  window.removeEventListener('keydown', handleKeydown);
  if (scrollRafId !== undefined) cancelAnimationFrame(scrollRafId);
});
</script>

<template>
  <header
    class="site-topbar"
    :class="{
      'site-topbar--focused': isFocusMode,
      'site-topbar--reduced-effects': props.reducedEffects,
    }"
  >
    <div class="site-topbar-wrapper" :class="{ 'site-topbar-wrapper--scrolled': isScrolled }">
      <nav class="glass-pill-nav" :class="{ 'is-scrolled': isScrolled }" aria-label="主导航">
        <div class="nav-leading">
          <button
            v-if="props.showBack"
            type="button"
            class="nav-back"
            aria-label="返回博客列表"
            @click="emit('back')"
          >
            <ArrowLeft :size="18" />
            <span class="nav-back__label">返回</span>
          </button>

          <button type="button" class="nav-brand" aria-label="返回首页" @click="navigateTo('/')">
            <span class="brand-text">{{ store.config?.siteTitle ?? '翎巡' }}</span>
          </button>
        </div>

        <div class="nav-links" aria-label="页面导航">
          <a
            href="/"
            class="nav-item"
            :class="{ 'nav-item--active': activeRoute === 'home' }"
            @click.prevent="navigateTo('/')"
          >首页</a>
          <a
            href="/blog"
            class="nav-item"
            :class="{ 'nav-item--active': activeRoute === 'blog' }"
            @click.prevent="navigateTo('/blog')"
          >博客</a>
          <a
            href="/timeline"
            class="nav-item"
            :class="{ 'nav-item--active': activeRoute === 'timeline' }"
            @click.prevent="navigateTo('/timeline')"
          >编年史</a>
        </div>

        <div class="nav-trailing">
          <div class="topbar-steam" aria-label="Steam 状态">
            <SteamBento />
          </div>
          <div class="nav-tool-group" aria-label="阅读与显示设置">
            <FocusModeToggle />
            <button
              type="button"
              class="sound-toggle"
              :class="{ 'sound-toggle--muted': isMuted }"
              :title="isMuted ? '开启音效' : '静音'"
              :aria-label="isMuted ? '开启音效' : '静音'"
              @click="toggleMute"
            >
              <VolumeX v-if="isMuted" :size="18" />
              <Volume2 v-else :size="18" />
            </button>
            <div class="theme-wrap">
              <ThemeToggle />
              <div v-if="showMermaidHint" class="mermaid-hint" role="tooltip">
                图表已自动适配深色配色
              </div>
            </div>
          </div>
        </div>
      </nav>
    </div>

    <Transition name="focus-peek">
      <button
        v-if="isFocusMode"
        type="button"
        class="focus-mode-peek"
        aria-label="退出沉浸阅读"
        title="退出沉浸阅读（Esc）"
        @click="focusModeStore.exitFocusMode()"
      >
        <span class="focus-mode-peek__dot" aria-hidden="true"></span>
        <EyeOff :size="15" />
        <span>沉浸阅读中</span>
        <kbd>Esc</kbd>
        <span class="focus-mode-peek__exit">退出</span>
      </button>
    </Transition>

    <!-- 移动端浮动操作按钮组 -->
    <div class="mobile-actions surface-sheen">
      <button v-if="props.showBack" type="button" class="mobile-actions__btn" aria-label="返回" @click="emit('back')">
        <ArrowLeft :size="22" />
      </button>
      <button type="button" class="mobile-actions__btn" aria-label="首页" @click="navigateTo('/')">
        <Home :size="22" />
      </button>
      <FocusModeToggle compact />
      <button type="button" class="mobile-actions__btn" aria-label="切换主题" @click="toggleTheme">
        <Sun v-if="isDark" :size="22" />
        <Moon v-else :size="22" />
      </button>
      <button
        type="button"
        class="mobile-actions__btn"
        :class="{ 'mobile-actions__btn--active': isMobileMenuOpen }"
        :aria-label="isMobileMenuOpen ? '关闭菜单' : '打开菜单'"
        @click="isMobileMenuOpen = !isMobileMenuOpen"
      >
        <Menu v-if="!isMobileMenuOpen" :size="22" />
        <X v-else :size="22" />
      </button>
    </div>

    <!-- 移动端导航抽屉 -->
    <Transition name="slide-up">
      <nav v-if="isMobileMenuOpen" class="mobile-nav-drawer" aria-label="移动端导航">
        <a
          href="/blog"
          class="mobile-nav-item"
          :class="{ 'mobile-nav-item--active': activeRoute === 'blog' }"
          @click.prevent="navigateTo('/blog')"
        >博客</a>
        <a
          href="/timeline"
          class="mobile-nav-item"
          :class="{ 'mobile-nav-item--active': activeRoute === 'timeline' }"
          @click.prevent="navigateTo('/timeline')"
        >编年史</a>
        <button type="button" class="mobile-nav-item" @click="toggleMute">
          {{ isMuted ? '开启音效' : '静音' }}
        </button>
      </nav>
    </Transition>
  </header>
</template>

<style scoped>
.site-topbar {
  position: relative;
  z-index: var(--z-fixed);
  --topbar-surface: color-mix(in srgb, var(--bg-glass-strong) 82%, transparent);
  --topbar-surface-scrolled: color-mix(in srgb, var(--bg-glass-strong) 92%, transparent);
  --topbar-sheen: linear-gradient(
    108deg,
    transparent 39%,
    var(--surface-sheen-warm) 47%,
    var(--surface-sheen-color) 51%,
    transparent 61%
  );
  --topbar-blur: 20px;
  --topbar-saturation: 145%;
}

.site-topbar-wrapper {
  position: fixed;
  top: 20px;
  left: 0;
  width: 100%;
  display: flex;
  justify-content: center;
  z-index: var(--z-fixed);
  pointer-events: none;
  opacity: 1;
  visibility: visible;
  transform: translateY(0) scale(1);
  transition:
    top 0.4s var(--ease-out-expo),
    opacity 0.34s var(--ease-standard),
    transform 0.4s var(--ease-out-expo),
    visibility 0s;
}

/* 滚动后：带回差阈值的磁吸停靠，避免边界抖动。 */
.site-topbar-wrapper--scrolled {
  top: 8px;
}

/* 核心：毛玻璃灵动胶囊 */
.glass-pill-nav {
  pointer-events: auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 24px;
  padding: 10px 24px;
  max-width: 1200px;
  width: 100%;

  /* 稳定的光学模糊：保留景深，不再对文字层叠加 SVG 折射。 */
  -webkit-backdrop-filter: blur(var(--topbar-blur)) saturate(var(--topbar-saturation));
  backdrop-filter: blur(var(--topbar-blur)) saturate(var(--topbar-saturation));

  /* 核心魔法：利用背景裁剪实现液态渐变边框 */
  border: 1px solid transparent;
  background-image:
    linear-gradient(var(--topbar-surface), var(--topbar-surface)),
    var(--topbar-sheen),
    var(--liquid-border);
  background-size: 100% 100%, 260% 100%, 100% 100%;
  background-position: 0 0, 140% 0, 0 0;
  background-repeat: no-repeat;
  background-origin: border-box;
  background-clip: padding-box, padding-box, border-box;
  border-radius: 100px;
  box-shadow: var(--liquid-shadow), inset 0 0 0 1px rgba(255, 180, 50, 0.05);
  animation: topbar-sheen-flow 17s var(--ease-standard) infinite;

  transition:
    padding 0.5s var(--ease-jelly),
    max-width 0.5s var(--ease-jelly),
    border-radius 0.5s var(--ease-jelly),
    box-shadow 0.5s var(--ease-jelly),
    background-color 0.35s ease;
}

/* 滚动密集页面降低模糊与微光频率，保留稳定表面。 */
.site-topbar--reduced-effects {
  --topbar-sheen: linear-gradient(
    108deg,
    transparent 39%,
    color-mix(in srgb, var(--surface-sheen-warm) 68%, transparent) 47%,
    color-mix(in srgb, var(--surface-sheen-color) 68%, transparent) 51%,
    transparent 61%
  );
}

.site-topbar--reduced-effects .glass-pill-nav {
  -webkit-backdrop-filter: blur(14px) saturate(125%);
  backdrop-filter: blur(14px) saturate(125%);
  background-image:
    linear-gradient(var(--topbar-surface), var(--topbar-surface)),
    var(--topbar-sheen),
    var(--liquid-border);
  background-size: 100% 100%, 260% 100%, 100% 100%;
  background-position: 0 0, 140% 0, 0 0;
  background-clip: padding-box, padding-box, border-box;
  animation-duration: 21s;
  transition:
    padding 0.3s var(--ease-jelly),
    max-width 0.38s var(--ease-out-expo),
    border-radius 0.3s var(--ease-jelly),
    box-shadow 0.3s ease;
}

.site-topbar--focused .site-topbar-wrapper {
  opacity: 0;
  visibility: hidden;
  transform: translateY(-14px) scale(0.985);
  pointer-events: none;
  transition:
    top 0.4s var(--ease-out-expo),
    opacity 0.28s var(--ease-standard),
    transform 0.34s var(--ease-out-expo),
    visibility 0s 0.34s;
}

/* 滚动后：靠近视口边缘但保留一圈呼吸空间，形成吸附而非硬贴边。 */
.glass-pill-nav.is-scrolled {
  padding: 8px 20px;
  max-width: calc(100% - 24px);
  border-radius: 18px;
  border: 1px solid transparent;
  background-image:
    linear-gradient(var(--topbar-surface-scrolled), var(--topbar-surface-scrolled)),
    var(--topbar-sheen),
    var(--liquid-border);
  background-origin: border-box;
  background-clip: padding-box, padding-box, border-box;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    0 10px 34px rgba(0, 0, 0, 0.14),
    0 2px 8px rgba(0, 0, 0, 0.08);
}

@keyframes topbar-sheen-flow {
  0%,
  60% {
    background-position: 0 0, 140% 0, 0 0;
  }

  82%,
  100% {
    background-position: 0 0, -140% 0, 0 0;
  }
}

.nav-leading,
.nav-trailing,
.nav-tool-group {
  display: flex;
  align-items: center;
}

.nav-leading {
  justify-self: start;
  min-width: 0;
  gap: 12px;
}

.nav-trailing {
  justify-self: end;
  min-width: 0;
  gap: 12px;
}

.nav-tool-group {
  gap: 6px;
  padding: 4px;
  border: 1px solid var(--border-glass);
  border-radius: var(--radius-full, 9999px);
  background: color-mix(in srgb, var(--bg-glass-strong) 72%, transparent);
}

/* 返回按钮 */
.nav-back {
  display: flex;
  align-items: center;
  gap: 6px;
  background: none;
  border: 1px solid var(--border-glass);
  border-radius: var(--radius-full, 9999px);
  padding: 4px 14px 4px 10px;
  color: var(--text-muted);
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.3s var(--ease-jelly);
  flex-shrink: 0;
}

.nav-back:hover {
  color: #ffc44d;
  border-color: rgba(255, 180, 50, 0.3);
  background: rgba(255, 180, 50, 0.08);
}

.nav-back__label {
  white-space: nowrap;
}

/* 品牌 */
.nav-brand {
  cursor: pointer;
  display: flex;
  align-items: center;
  padding: 4px 2px;
  border: 0;
  background: transparent;
}

.brand-text {
  font-family: 'JetBrains Mono', 'Fira Code', 'SF Mono', monospace;
  font-weight: 700;
  font-size: 1.1rem;
  color: var(--text-main);
  letter-spacing: -0.3px;
  transition: color 0.3s ease;
}

.nav-brand:hover .brand-text {
  color: #ffc44d;
}

/* 导航链接 */
.nav-links {
  display: flex;
  gap: 24px;
}

.nav-item {
  cursor: pointer;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--text-muted);
  transition: all 0.3s var(--ease-jelly);
  text-decoration: none;
  position: relative;
  padding: 4px 0;
}

.nav-item::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  width: 0;
  height: 2px;
  background: #ffc44d;
  transition: width 0.3s var(--ease-jelly);
}

.nav-item:hover {
  color: #ffc44d;
}

.nav-item:hover::after {
  width: 100%;
}

/* 当前路由高亮 */
.nav-item--active {
  color: #ffc44d;
}

.nav-item--active::after {
  width: 100%;
}

/* Steam 胶囊：顶栏紧凑模式 */
.topbar-steam {
  position: relative;
  max-width: 220px;
  overflow: visible;
}

/* 胶囊模式：隐藏元数据行，仅显示状态+游戏名 */
.topbar-steam :deep(.terminal-row--meta) {
  display: none;
}

.topbar-steam :deep(.steam-terminal) {
  width: auto !important;
  max-width: 220px;
  border-radius: 12px;
}

/* 展开时详情面板作为下拉浮层 */
.topbar-steam :deep(.steam-terminal) {
  overflow: visible;
}

.topbar-steam :deep(.terminal-detail-panel) {
  position: absolute !important;
  top: calc(100% + 8px);
  right: 0;
  width: 340px !important;
  z-index: 200;
  border-radius: 16px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.3);
}

/* 移动端隐藏顶栏 Steam 胶囊（空间不足） */
@media (max-width: 768px) {
  .topbar-steam {
    display: none;
  }
}

/* 音效开关 */
.sound-toggle {
  background: none;
  border: none;
  color: inherit;
  cursor: pointer;
  padding: 4px;
  opacity: 0.7;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
}

.sound-toggle:hover {
  opacity: 1;
  background: var(--border-glass);
}

.sound-toggle--muted {
  opacity: 0.4;
  color: rgba(255, 95, 87, 0.8);
}

.sound-toggle--muted:hover {
  opacity: 0.7;
  background: rgba(255, 95, 87, 0.1);
}

/* 主题切换包裹层 */
.theme-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

/* Mermaid 深色模式提示框（仅 PC + 深色 + 博客详情页） */
.mermaid-hint {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  white-space: nowrap;
  padding: 7px 12px;
  background: var(--bg-glass-strong, rgba(255, 255, 255, 0.92));
  border: 1px solid var(--border-glass);
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
  font-size: 0.75rem;
  font-family: var(--font-family-mono);
  color: var(--text-muted);
  z-index: var(--z-popover);
  pointer-events: none;
  opacity: 0;
  visibility: hidden;
  transform: translateY(-5px) scale(0.97);
  transform-origin: top right;
  transition:
    opacity 0.2s ease,
    transform 0.25s var(--ease-out-expo),
    visibility 0s 0.25s;
}

.mermaid-hint::before {
  content: '';
  position: absolute;
  top: -5px;
  right: 20px;
  width: 8px;
  height: 8px;
  background: var(--bg-glass-strong, rgba(255, 255, 255, 0.92));
  border-left: 1px solid var(--border-glass);
  border-top: 1px solid var(--border-glass);
  transform: rotate(45deg);
}

.theme-wrap:hover .mermaid-hint,
.theme-wrap:focus-within .mermaid-hint {
  opacity: 1;
  visibility: visible;
  transform: translateY(0) scale(1);
  transition-delay: 0.15s, 0.15s, 0s;
}

.focus-mode-peek {
  position: fixed;
  top: 12px;
  left: 50%;
  z-index: calc(var(--z-fixed) + 2);
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 36px;
  padding: 7px 9px 7px 11px;
  border: 1px solid rgba(255, 196, 77, 0.3);
  border-radius: var(--radius-full, 9999px);
  background: color-mix(in srgb, var(--bg-glass-strong) 94%, #ffc44d 6%);
  color: var(--text-main);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.16);
  font: 600 0.74rem/1 var(--font-family-mono);
  transform: translateX(-50%);
  cursor: pointer;
}

.focus-mode-peek:hover,
.focus-mode-peek:focus-visible {
  border-color: rgba(255, 196, 77, 0.6);
  box-shadow: 0 12px 34px rgba(0, 0, 0, 0.2), 0 0 0 3px rgba(255, 196, 77, 0.12);
}

.focus-mode-peek__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #ffc44d;
  box-shadow: 0 0 0 4px rgba(255, 196, 77, 0.13);
}

.focus-mode-peek kbd {
  padding: 3px 5px;
  border: 1px solid var(--border-glass);
  border-radius: 5px;
  background: var(--bg-glass);
  color: var(--text-muted);
  font: inherit;
  font-size: 0.66rem;
}

.focus-mode-peek__exit {
  color: #d48a00;
}

.focus-peek-enter-active,
.focus-peek-leave-active {
  transition: opacity 0.25s ease, transform 0.34s var(--ease-out-expo);
}

.focus-peek-enter-from,
.focus-peek-leave-to {
  opacity: 0;
  transform: translate(-50%, -10px) scale(0.94);
}

@media (max-width: 1080px) {
  .glass-pill-nav {
    gap: 16px;
    padding-inline: 18px;
  }

  .topbar-steam {
    display: none;
  }
}

/* 移动端适配 */
@media (max-width: 768px) {
  .site-topbar-wrapper {
    display: none;
  }

  .nav-links {
    display: none;
  }
}

/* ============ 移动端浮动操作按钮组 ============ */
.mobile-actions {
  display: none;
}

@media (max-width: 768px) {
  .mobile-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    position: fixed;
    top: 16px;
    right: 16px;
    z-index: var(--z-fixed);
    padding: 4px;
    background: var(--bg-glass);
    -webkit-backdrop-filter: blur(20px) saturate(160%);
    backdrop-filter: blur(20px) saturate(160%);
    border: 1px solid var(--border-glass);
    border-radius: var(--radius-full, 9999px);
    box-shadow: var(--shadow-glass);
    --surface-sheen-duration: 18s;
    --surface-sheen-opacity: 0.3;
    opacity: 1;
    visibility: visible;
    transform: translateY(0);
    transition:
      opacity 0.28s var(--ease-standard),
      transform 0.34s var(--ease-out-expo),
      visibility 0s;
  }

  .site-topbar--focused .mobile-actions {
    opacity: 0;
    visibility: hidden;
    transform: translateY(-10px);
    pointer-events: none;
    transition:
      opacity 0.24s var(--ease-standard),
      transform 0.3s var(--ease-out-expo),
      visibility 0s 0.3s;
  }

  .mobile-actions__btn {
    width: 44px;
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: none;
    border-radius: var(--radius-full, 9999px);
    background: none;
    color: var(--text-main);
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .mobile-actions__btn:active {
    transform: scale(0.9);
    background: var(--accent-glow);
  }

  .mobile-actions__btn--muted {
    color: rgba(255, 95, 87, 0.8);
    opacity: 0.6;
  }

  .mobile-actions__btn--active {
    color: #ffc44d;
    background: rgba(255, 196, 77, 0.12);
  }
}

/* ============ 移动端导航抽屉 ============ */
.mobile-nav-drawer {
  display: none;
}

@media (max-width: 768px) {
  .mobile-nav-drawer {
    display: flex;
    flex-direction: column;
    gap: 4px;
    position: fixed;
    bottom: 80px;
    right: 16px;
    background: var(--bg-glass-strong);
    -webkit-backdrop-filter: blur(20px);
    backdrop-filter: blur(20px);
    border: 1px solid var(--border-glass);
    border-radius: var(--radius-lg);
    padding: 8px;
    z-index: var(--z-dropdown);
    box-shadow: var(--shadow-glass);
  }

  .mobile-nav-item {
    display: block;
    width: 100%;
    padding: 12px 24px;
    border: 0;
    background: transparent;
    font-family: var(--font-family-mono);
    font-size: 0.9rem;
    text-decoration: none;
    color: var(--text-main);
    text-align: center;
    border-radius: var(--radius-md);
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .mobile-nav-item:active {
    background: var(--accent-glow);
    transform: scale(0.96);
  }

  .mobile-nav-item--active {
    color: #ffc44d;
    background: rgba(255, 196, 77, 0.1);
  }

  .focus-mode-peek {
    top: 10px;
    min-height: 34px;
    max-width: calc(100vw - 24px);
  }

  .focus-mode-peek kbd {
    display: none;
  }
}

/* 移动端液态玻璃降级：关闭 SVG 折射 + 实色替代 */
@media (max-width: 768px) {
  .glass-pill-nav {
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
    background-image: none;
    background: var(--bg-glass-strong);
    border: 1px solid var(--border-glass);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
    animation: none;
  }
}
</style>
