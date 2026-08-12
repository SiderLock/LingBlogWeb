<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import ArrowLeft from 'lucide-vue-next/dist/esm/icons/arrow-left.js';
import Home from 'lucide-vue-next/dist/esm/icons/house.js';
import Sun from 'lucide-vue-next/dist/esm/icons/sun.js';
import Moon from 'lucide-vue-next/dist/esm/icons/moon.js';
import Menu from 'lucide-vue-next/dist/esm/icons/menu.js';
import X from 'lucide-vue-next/dist/esm/icons/x.js';
import Volume2 from 'lucide-vue-next/dist/esm/icons/volume-2.js';
import VolumeX from 'lucide-vue-next/dist/esm/icons/volume-x.js';
import ThemeToggle from '../common/ThemeToggle.vue';
import FocusModeToggle from '../common/FocusModeToggle.vue';
import SteamBento from '../home/SteamBento.vue';
import { useAppStore } from '../../stores/app';
import { useSound } from '../../composables/useSound';
import { useThemeStore } from '../../stores/theme';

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
const { isMuted, toggleMute } = useSound();
const isScrolled = ref(false);
const hoveredItem = ref<string | null>(null);
const isMobileMenuOpen = ref(false);

const isDark = computed(() => themeStore.isDark);

// 博客详情页 + 深色模式时显示 mermaid 提示
const isBlogDetail = computed(() => {
  return isDark.value && route.name === 'BlogDetail';
});

function toggleTheme() {
  themeStore.toggleTheme();
}

// 当前路由高亮
const activeRoute = computed(() => {
  if (route.path === '/') return 'home';
  if (route.path === '/blog') return 'blog';
  if (route.path === '/timeline') return 'timeline';
  return '';
});

let ticking = false;
const handleScroll = () => {
  if (!ticking) {
    requestAnimationFrame(() => {
      isScrolled.value = window.scrollY > 50;
      ticking = false;
    });
    ticking = true;
  }
};

onMounted(() => window.addEventListener('scroll', handleScroll, { passive: true }));
onUnmounted(() => window.removeEventListener('scroll', handleScroll));
</script>

<template>
  <div
    class="site-topbar-wrapper"
    :class="{ 'site-topbar-wrapper--reduced-effects': props.reducedEffects }"
  >
    <nav class="glass-pill-nav" :class="{ 'is-scrolled': isScrolled }">

      <button
        v-if="props.showBack"
        class="nav-back"
        aria-label="返回"
        @click="emit('back')"
      >
        <ArrowLeft :size="18" />
        <span class="nav-back__label">返回</span>
      </button>

      <div class="nav-brand" @click="router.push('/')">
        <span class="brand-text">{{ store.config?.siteTitle ?? '翎巡' }}</span>
      </div>

      <div class="nav-links">
        <a
          @click.prevent="router.push('/')"
          class="nav-item"
          :class="{ 'nav-item--active': activeRoute === 'home' }"
          @mouseenter="hoveredItem = 'home'"
          @mouseleave="hoveredItem = null"
        >首页</a>
        <a
          @click.prevent="router.push('/blog')"
          class="nav-item"
          :class="{ 'nav-item--active': activeRoute === 'blog' }"
          @mouseenter="hoveredItem = 'blog'"
          @mouseleave="hoveredItem = null"
        >博客</a>
        <a
          @click.prevent="router.push('/timeline')"
          class="nav-item"
          :class="{ 'nav-item--active': activeRoute === 'timeline' }"
          @mouseenter="hoveredItem = 'timeline'"
          @mouseleave="hoveredItem = null"
        >编年史</a>
      </div>

      <div class="nav-actions">
        <div class="topbar-steam">
          <SteamBento />
        </div>
        <FocusModeToggle />
        <button 
          @click="toggleMute" 
          class="sound-toggle" 
          :class="{ 'sound-toggle--muted': isMuted }"
          :title="isMuted ? '开启音效' : '静音'"
        >
          <VolumeX v-if="isMuted" :size="18" />
          <Volume2 v-else :size="18" />
        </button>
        <div class="theme-wrap">
          <ThemeToggle />
          <Transition name="mermaid-hint">
            <div v-if="isDark && isBlogDetail" class="mermaid-hint">
              Mermaid 渲染建议使用浅色模式查看
            </div>
          </Transition>
        </div>
      </div>

    </nav>
  </div>

  <!-- 移动端浮动操作按钮组 -->
  <div class="mobile-actions">
    <button v-if="props.showBack" class="mobile-actions__btn" aria-label="返回" @click="emit('back')">
      <ArrowLeft :size="22" />
    </button>
    <button class="mobile-actions__btn" aria-label="首页" @click="router.push('/')">
      <Home :size="22" />
    </button>
    <button class="mobile-actions__btn" aria-label="切换主题" @click="toggleTheme">
      <Sun v-if="isDark" :size="22" />
      <Moon v-else :size="22" />
    </button>
    <button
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
    <div v-if="isMobileMenuOpen" class="mobile-nav-drawer">
      <a
        class="mobile-nav-item"
        :class="{ 'mobile-nav-item--active': activeRoute === 'blog' }"
        @click="router.push('/blog'); isMobileMenuOpen = false"
      >博客</a>
      <a
        class="mobile-nav-item"
        :class="{ 'mobile-nav-item--active': activeRoute === 'timeline' }"
        @click="router.push('/timeline'); isMobileMenuOpen = false"
      >编年史</a>
      <a
        class="mobile-nav-item"
        @click="toggleMute"
      >{{ isMuted ? '开启音效' : '静音' }}</a>
    </div>
  </Transition>
</template>

<style scoped>
.site-topbar-wrapper {
  position: fixed;
  top: 24px;
  left: 0;
  width: 100%;
  display: flex;
  justify-content: center;
  z-index: var(--z-fixed);
  pointer-events: none;
  transition: top 0.4s var(--ease-out-expo);
}

/* 滚动后：吸附到屏幕顶部 */
.site-topbar-wrapper:has(.glass-pill-nav.is-scrolled) {
  top: 0;
}

/* 核心：毛玻璃灵动胶囊 */
.glass-pill-nav {
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 32px;
  padding: 10px 24px;
  max-width: 1200px;
  width: 100%;

  /* 液态玻璃质感 */
  backdrop-filter: var(--liquid-filter);
  -webkit-backdrop-filter: var(--liquid-filter);

  /* 核心魔法：利用背景裁剪实现液态渐变边框 */
  border: 1px solid transparent;
  background-image: var(--liquid-bg), var(--liquid-border);
  background-origin: border-box;
  background-clip: padding-box, border-box;
  border-radius: 100px;
  box-shadow: var(--liquid-shadow), inset 0 0 0 1px rgba(255, 180, 50, 0.05);

  /* 果冻过渡曲线 */
  transition: all 0.5s var(--ease-jelly);
}

/* 滚动密集页面使用稳定表面，避免背景每帧穿过液态折射滤镜。 */
.site-topbar-wrapper--reduced-effects .glass-pill-nav {
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  background-image:
    linear-gradient(var(--bg-glass-strong), var(--bg-glass-strong)),
    var(--liquid-border);
  transition:
    padding 0.3s var(--ease-jelly),
    border-radius 0.3s var(--ease-jelly),
    box-shadow 0.3s ease;
}

.site-topbar-wrapper--reduced-effects {
  transition: none;
}

/* 滚动后：全宽吸附 bar（水滴脱落感 - 阴影下沉体现脱离） */
.glass-pill-nav.is-scrolled {
  padding: 8px 24px;
  max-width: 100%;
  border-radius: 0;
  border-left: none;
  border-right: none;
  border-top: none;
  border-bottom: 1px solid var(--border-glass);
  background: var(--bg-glass-strong, rgba(255, 255, 255, 0.85));
  box-shadow:
    inset 0 1px 2px rgba(255, 255, 255, 0.5),
    0 12px 40px rgba(0, 0, 0, 0.12);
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

/* 操作按钮 */
.nav-actions {
  display: flex;
  gap: 12px;
  align-items: center;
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
  padding: 8px 14px;
  background: var(--bg-glass-strong, rgba(255, 255, 255, 0.92));
  backdrop-filter: blur(16px) saturate(160%);
  -webkit-backdrop-filter: blur(16px) saturate(160%);
  border: 1px solid var(--border-glass);
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
  font-size: 0.75rem;
  font-family: var(--font-family-mono);
  color: var(--text-main);
  z-index: var(--z-popover);
  pointer-events: none;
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

/* 提示框过渡 */
.mermaid-hint-enter-active {
  transition: opacity 0.25s ease, transform 0.25s var(--ease-jelly);
}

.mermaid-hint-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.mermaid-hint-enter-from {
  opacity: 0;
  transform: translateY(-6px) scale(0.92);
}

.mermaid-hint-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.95);
}

/* 主题切换包裹 + mermaid 提示 */
.theme-wrap {
  position: relative;
}

.mermaid-hint {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  white-space: nowrap;
  padding: 6px 12px;
  background: var(--bg-glass-strong, rgba(255, 255, 255, 0.92));
  backdrop-filter: blur(16px) saturate(160%);
  -webkit-backdrop-filter: blur(16px) saturate(160%);
  border: 1px solid var(--border-glass);
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
  font-size: 0.75rem;
  color: var(--text-muted);
  font-family: var(--font-family-mono);
  z-index: var(--z-popover);
  pointer-events: none;
}

/* 提示框小箭头 */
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

/* 过渡动画 */
.mermaid-hint-enter-active,
.mermaid-hint-leave-active {
  transition: all 0.3s var(--ease-out-expo);
}

.mermaid-hint-enter-from,
.mermaid-hint-leave-to {
  opacity: 0;
  transform: translateY(-4px);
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
    backdrop-filter: blur(20px) saturate(160%);
    -webkit-backdrop-filter: blur(20px) saturate(160%);
    border: 1px solid var(--border-glass);
    border-radius: var(--radius-full, 9999px);
    box-shadow: var(--shadow-glass);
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
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    border: 1px solid var(--border-glass);
    border-radius: var(--radius-lg);
    padding: 8px;
    z-index: var(--z-dropdown);
    box-shadow: var(--shadow-glass);
  }

  .mobile-nav-item {
    padding: 12px 24px;
    font-family: var(--font-family-mono);
    font-size: 0.9rem;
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
}

/* 移动端液态玻璃降级：关闭 SVG 折射 + 实色替代 */
@media (max-width: 768px) {
  .glass-pill-nav {
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    background-image: none;
    background: var(--bg-glass-strong);
    border: 1px solid var(--border-glass);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
  }
}
</style>
