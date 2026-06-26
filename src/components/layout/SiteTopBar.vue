<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import ThemeToggle from '../common/ThemeToggle.vue';
import AppIcon from '../common/AppIcon.vue';
import { useAppStore } from '../../stores/app';
import { useSound } from '../../composables/useSound';

const router = useRouter();
const route = useRoute();
const store = useAppStore();
const { isMuted, toggleMute } = useSound();
const isScrolled = ref(false);
const hoveredItem = ref<string | null>(null);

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
}

/* 核心：毛玻璃灵动胶囊 */
.glass-pill-nav {
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 32px;
  padding: 10px 24px;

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

/* 滚动后的形态变化 */
.glass-pill-nav.is-scrolled {
  padding: 6px 20px;
  background: var(--bg-glass);
  border-color: rgba(255, 180, 50, 0.15);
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
  .nav-links {
    display: none;
  }

  .glass-pill-nav {
    gap: 16px;
    width: 90%;
  }
}
</style>
