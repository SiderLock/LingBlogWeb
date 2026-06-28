<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { ArrowLeft, Home, Sun, Moon, Volume2, VolumeX } from 'lucide-vue-next';
import ThemeToggle from '../common/ThemeToggle.vue';
import AppIcon from '../common/AppIcon.vue';
import { useAppStore } from '../../stores/app';
import { useSound } from '../../composables/useSound';
import { useThemeStore } from '../../stores/theme';

const props = defineProps<{
  showBack?: boolean;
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

const isDark = computed(() => themeStore.isDark);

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

const handleScroll = () => {
  isScrolled.value = window.scrollY > 50;
};

onMounted(() => window.addEventListener('scroll', handleScroll));
onUnmounted(() => window.removeEventListener('scroll', handleScroll));
</script>

<template>
  <div class="site-topbar-wrapper">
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
        <button 
          @click="toggleMute" 
          class="sound-toggle" 
          :class="{ 'sound-toggle--muted': isMuted }"
          :title="isMuted ? '开启音效' : '静音'"
        >
          <AppIcon :name="isMuted ? 'volume-x' : 'volume-2'" :size="18" />
        </button>
        <ThemeToggle />
      </div>

    </nav>
  </div>

  <!-- 移动端浮动操作按钮组 -->
  <div class="mobile-actions">
    <button v-if="props.showBack" class="mobile-actions__btn" aria-label="返回" @click="emit('back')">
      <ArrowLeft :size="20" />
    </button>
    <button class="mobile-actions__btn" aria-label="首页" @click="router.push('/')">
      <Home :size="20" />
    </button>
    <button class="mobile-actions__btn" aria-label="切换主题" @click="toggleTheme">
      <Sun v-if="isDark" :size="20" />
      <Moon v-else :size="20" />
    </button>
    <button
      class="mobile-actions__btn"
      :class="{ 'mobile-actions__btn--muted': isMuted }"
      :aria-label="isMuted ? '开启音效' : '静音'"
      @click="toggleMute"
    >
      <VolumeX v-if="isMuted" :size="20" />
      <Volume2 v-else :size="20" />
    </button>
  </div>
</template>

<style scoped>
.site-topbar-wrapper {
  position: fixed;
  top: 24px;
  left: 0;
  width: 100%;
  display: flex;
  justify-content: center;
  z-index: 999;
  pointer-events: none;
  transition: top 0.4s var(--ease-out-expo, cubic-bezier(0.16, 1, 0.3, 1));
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

  /* 极致毛玻璃质感 */
  background: var(--bg-glass);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);

  /* 1px 物理反光边框与圆角 */
  border: 1px solid var(--border-glass);
  border-radius: 100px;
  box-shadow: var(--shadow-glass), inset 0 0 0 1px rgba(255, 180, 50, 0.05);

  /* 果冻过渡曲线 */
  transition: all 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
}

/* 滚动后：全宽吸附 bar */
.glass-pill-nav.is-scrolled {
  padding: 8px 24px;
  max-width: 100%;
  border-radius: 0;
  border-left: none;
  border-right: none;
  border-top: none;
  border-bottom: 1px solid var(--border-glass);
  background: var(--bg-glass-strong, rgba(255, 255, 255, 0.85));
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.06);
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
  transition: all 0.3s var(--ease-jelly, cubic-bezier(0.34, 1.56, 0.64, 1));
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
    z-index: 999;
    padding: 6px;
    background: var(--bg-glass);
    backdrop-filter: blur(20px) saturate(160%);
    -webkit-backdrop-filter: blur(20px) saturate(160%);
    border: 1px solid var(--border-glass);
    border-radius: var(--radius-full, 9999px);
    box-shadow: var(--shadow-glass);
  }

  .mobile-actions__btn {
    width: 36px;
    height: 36px;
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
}
</style>
