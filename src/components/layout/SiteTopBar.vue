<script setup lang="ts">
import { onMounted, onUnmounted, ref, nextTick, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import Button from 'primevue/button';
import { fetchBeijingTime } from '../../services/time';
import { useAppStore } from '../../stores/app';
import { useThemeStore } from '../../stores/theme';
import ThemeToggle from '../common/ThemeToggle.vue';
import AppIcon from '../common/AppIcon.vue';
import FeatherLogo from '../common/FeatherLogo.vue';
import dayjs from 'dayjs';

const router = useRouter();
const route = useRoute();
const appStore = useAppStore();
const themeStore = useThemeStore();

const beijingTime = ref('加载中…');
const lastSyncTime = ref<string>('');
const clockTicker = ref<number>();
const remoteSyncTicker = ref<number>();
const mobileMenuOpen = ref(false);

// 选中框位置状态
const indicatorStyle = ref({
  left: '0px',
  width: '0px',
  opacity: 0,
});
const isHovering = ref(false);

async function syncRemoteTime() {
  const clock = await fetchBeijingTime();
  lastSyncTime.value = clock.iso;
  beijingTime.value = clock.time;
  
  // 同步北京时间到主题 store
  themeStore.setBeijingTime(clock.iso);
}

function seedLocalClock() {
  const fallback = dayjs().utcOffset(8);
  const iso = fallback.format('YYYY-MM-DDTHH:mm:ss.SSSZ');
  lastSyncTime.value = iso;
  beijingTime.value = fallback.format('HH:mm:ss');
  themeStore.setBeijingTime(iso);
}

function updateLocalClock() {
  if (lastSyncTime.value) {
    // 基于上次同步时间,本地递增
    const elapsed = Date.now() - new Date(lastSyncTime.value).getTime();
    const currentTime = dayjs(lastSyncTime.value).add(elapsed, 'millisecond');
    const newTimeStr = currentTime.format('HH:mm:ss');
    beijingTime.value = newTimeStr;
    
    // 每分钟同步一次北京时间到主题store（用于auto模式判断）
    const currentIso = currentTime.toISOString();
    themeStore.setBeijingTime(currentIso);
  }
}

function startTickers() {
  seedLocalClock();
  void syncRemoteTime();
  
  // 每秒更新本地时钟显示
  clockTicker.value = window.setInterval(updateLocalClock, 1000);
  
  // 每5分钟同步一次远程时间
  remoteSyncTicker.value = window.setInterval(() => {
    void syncRemoteTime();
  }, 5 * 60 * 1000);
}

function stopTickers() {
  if (clockTicker.value) clearInterval(clockTicker.value);
  if (remoteSyncTicker.value) clearInterval(remoteSyncTicker.value);
}

function navigate(path: string) {
  if (route.path !== path) {
    router.push(path);
    mobileMenuOpen.value = false; // 导航后关闭移动菜单
  }
}

function toggleMobileMenu() {
  mobileMenuOpen.value = !mobileMenuOpen.value;
}

const navItems = [
  { label: '首页', path: '/' },
  { label: '博客', path: '/blog' },
  { label: '时间线', path: '/timeline' },
];

// 更新选中框位置
function updateIndicator(target?: HTMLElement) {
  if (!target) return;
  
  const rect = target.getBoundingClientRect();
  const nav = target.closest('.site-top-bar__nav');
  if (!nav) return;
  
  const navRect = nav.getBoundingClientRect();
  
  indicatorStyle.value = {
    left: `${rect.left - navRect.left}px`,
    width: `${rect.width}px`,
    opacity: 1,
  };
}

// 鼠标悬停处理
function handleMouseEnter(event: MouseEvent) {
  isHovering.value = true;
  const target = event.currentTarget as HTMLElement;
  updateIndicator(target);
}

// 鼠标悬停主题切换按钮
function handleThemeHover() {
  isHovering.value = false;
  // 回到当前激活的按钮位置
  nextTick(() => {
    const activeButton = document.querySelector('.site-top-bar__nav .nav-button--active') as HTMLElement;
    if (activeButton) {
      updateIndicator(activeButton);
    }
  });
}

// 鼠标离开导航栏
function handleMouseLeave() {
  isHovering.value = false;
  // 回到当前激活的按钮位置
  nextTick(() => {
    const activeButton = document.querySelector('.site-top-bar__nav .nav-button--active') as HTMLElement;
    if (activeButton) {
      updateIndicator(activeButton);
    }
  });
}

// 检查路径是否匹配
function isActive(path: string): boolean {
  if (path === '/') {
    return route.path === '/';
  }
  return route.path.startsWith(path);
}

onMounted(() => {
  if (!appStore.config) {
    void appStore.bootstrap();
  }

  startTickers();
  
  // 初始化选中框位置
  nextTick(() => {
    const activeButton = document.querySelector('.site-top-bar__nav .nav-button--active') as HTMLElement;
    if (activeButton) {
      updateIndicator(activeButton);
    }
  });
});

onUnmounted(() => {
  stopTickers();
  document.body.style.overflow = '';
});

watch(
  () => route.path,
  async () => {
    await nextTick();
    const activeButton = document.querySelector('.site-top-bar__nav .nav-button--active') as HTMLElement;
    if (activeButton) {
      updateIndicator(activeButton);
    }
  }
);

watch(mobileMenuOpen, (open) => {
  document.body.style.overflow = open ? 'hidden' : '';
});
</script>

<template>
  <header class="site-top-bar card">
    <div class="site-top-bar__left">
      <FeatherLogo :size="32" :animated="false" class="site-logo" />
      <span class="site-title">{{ appStore.config?.siteTitle ?? '' }}</span>
      <span class="site-clock">
        <AppIcon name="clock" :size="14" />
        <span class="clock-time">{{ beijingTime }}</span>
      </span>
    </div>
    
    <!-- 桌面端导航 -->
    <nav class="site-top-bar__nav desktop-nav" @mouseleave="handleMouseLeave">
      <!-- 选中指示器 -->
      <div 
        class="nav-indicator"
        :style="{
          left: indicatorStyle.left,
          width: indicatorStyle.width,
          opacity: indicatorStyle.opacity,
        }"
      ></div>
      
      <Button
        v-for="item in navItems"
        :key="item.path"
        :label="item.label"
        :aria-label="item.label"
        text
        :class="['nav-button', { 'nav-button--active': isActive(item.path) }]"
        @click="navigate(item.path)"
        @mouseenter="handleMouseEnter"
      />
      <div @mouseenter="handleThemeHover">
        <ThemeToggle />
      </div>
    </nav>

    <Button 
      class="mobile-menu-toggle"
      text
      @click="toggleMobileMenu"
      :aria-label="mobileMenuOpen ? '关闭导航菜单' : '打开导航菜单'"
      :aria-expanded="mobileMenuOpen"
      aria-controls="mobile-site-nav"
    >
      <template #icon>
        <AppIcon :name="mobileMenuOpen ? 'x' : 'menu'" :size="20" />
      </template>
    </Button>
  </header>
  
  <Teleport to="body">
    <!-- 移动端滑出导航 -->
    <Transition name="mobile-nav-slide">
      <nav
        v-if="mobileMenuOpen"
        id="mobile-site-nav"
        class="mobile-nav"
        aria-label="移动端导航"
      >
        <div class="mobile-nav__header">
          <span>导航</span>
          <Button text rounded aria-label="关闭导航菜单" @click="toggleMobileMenu">
            <template #icon>
              <AppIcon name="x" :size="18" />
            </template>
          </Button>
        </div>
        <Button
          v-for="item in navItems"
          :key="'mobile-' + item.path"
          :label="item.label"
          :aria-label="item.label"
          text
          :class="['nav-button', { 'nav-button--active': isActive(item.path) }]"
          @click="navigate(item.path)"
        />
        <div class="mobile-theme-toggle">
          <ThemeToggle />
        </div>
      </nav>
    </Transition>

    <!-- 移动端遮罩层 -->
    <div
      v-if="mobileMenuOpen"
      class="mobile-menu-overlay"
      @click="toggleMobileMenu"
    ></div>
  </Teleport>
</template>

<style scoped>
.site-top-bar {
  --site-nav-color: #6b5447;
  --site-nav-active: var(--color-primary-dark);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--spacing-2xl);
  padding: var(--spacing-lg) var(--spacing-2xl);
  margin: var(--spacing-xl) auto 0;
  max-width: 1200px;
  transition: box-shadow var(--transition-base), border-color var(--transition-base), background-color var(--transition-base);
  position: relative;
  z-index: 1000;
  backdrop-filter: blur(calc(var(--glass-blur) + 2px)) saturate(var(--glass-saturation)) brightness(var(--glass-brightness));
  -webkit-backdrop-filter: blur(calc(var(--glass-blur) + 2px)) saturate(var(--glass-saturation)) brightness(var(--glass-brightness));
  flex-wrap: nowrap; /* 防止换行 */
}

.site-top-bar::before {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  width: 0;
  height: 3px;
  background: linear-gradient(90deg, #f59e42, #ff8a80, #ce93d8);
  transition: width 0.8s cubic-bezier(0.4, 0, 0.2, 1);
  box-shadow: 0 0 10px rgba(245, 158, 66, 0.5);
}

.site-top-bar:hover::before {
  width: 100%;
}

.site-top-bar:hover {
  box-shadow: var(--shadow-lg), 0 0 0 1px rgba(245, 158, 66, 0.15);
}

.site-top-bar__left {
  display: flex;
  align-items: center;
  gap: var(--spacing-lg);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  flex-wrap: nowrap; /* 防止换行 */
}

.site-logo {
  flex-shrink: 0;
  margin-right: var(--spacing-xs);
}

.site-title {
  font-family: var(--font-family-subtitle);
  font-size: var(--font-size-2xl);
  font-weight: 700;
  letter-spacing: var(--letter-spacing-tight);
  background: linear-gradient(135deg, #f59e42, #ff8a80);
  background-clip: text;
  -webkit-background-clip: text;
  color: transparent;
  transition: color var(--transition-base);
  cursor: default;
  position: relative;
  display: inline-block;
  white-space: nowrap; /* 防止换行 */
}

.site-title::after {
  content: '';
  position: absolute;
  width: 100%;
  height: 3px;
  bottom: -6px;
  left: 0;
  background: linear-gradient(90deg, #f59e42, #ff8a80);
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 0.5s cubic-bezier(0.4, 0, 0.2, 1);
  border-radius: 2px;
}

.site-title:hover::after {
  transform: scaleX(1);
}

.site-clock {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  color: var(--color-text-secondary);
  transition: background-color var(--transition-base), border-color var(--transition-base), box-shadow var(--transition-base);
  padding: var(--spacing-sm) var(--spacing-lg);
  border-radius: var(--radius-lg);
  background: rgba(var(--color-primary-rgb), 0.06);
  font-family: 'SF Mono', 'Monaco', 'Cascadia Code', monospace;
  font-size: 0.9rem;
  border: 1px solid rgba(var(--color-primary-rgb), 0.1);
  position: relative;
  z-index: 1001;
}

.site-clock:hover {
  background: rgba(var(--color-primary-rgb), 0.12);
  box-shadow: 0 4px 12px rgba(var(--color-primary-rgb), 0.15);
  border-color: rgba(var(--color-primary-rgb), 0.2);
}

.site-clock i {
  font-size: 1rem;
  color: var(--color-primary);
}

.clock-time {
  font-weight: 600;
  letter-spacing: 0.05em;
}

.site-top-bar__nav {
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
  position: relative;
  flex-wrap: nowrap; /* 防止换行 */
}

.nav-indicator {
  position: absolute;
  bottom: -12px;
  height: 3px;
  background: linear-gradient(90deg, #f59e42, #ff8a80);
  border-radius: 2px;
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
  pointer-events: none;
  box-shadow: 0 0 12px rgba(245, 158, 66, 0.6),
              0 0 24px rgba(245, 158, 66, 0.4);
}

.nav-button {
  color: var(--site-nav-color) !important;
  -webkit-text-fill-color: currentColor !important;
  transition: background-color var(--transition-base), color var(--transition-base), box-shadow var(--transition-base);
  position: relative;
  overflow: visible;
  padding: var(--spacing-sm) var(--spacing-lg);
  font-weight: var(--font-weight-semibold);
  letter-spacing: var(--letter-spacing-wide);
  border-radius: var(--radius-lg);
  z-index: 1001;
  white-space: nowrap; /* 防止按钮文字换行 */
}

.nav-button--active {
  color: var(--site-nav-active) !important;
  -webkit-text-fill-color: currentColor !important;
  font-weight: var(--font-weight-bold);
}

.nav-button :deep(.p-button-label) {
  position: relative;
  z-index: 1;
  color: inherit !important;
  -webkit-text-fill-color: currentColor !important;
}

.nav-button :deep(.app-icon),
.nav-button :deep(svg) {
  color: inherit !important;
  stroke: currentColor;
}

.site-top-bar__nav :deep(.p-button::before) {
  display: none;
}

.site-top-bar__nav :deep(.p-button:hover) {
  box-shadow: var(--shadow-md);
}

@media (max-width: 768px) {
  .site-top-bar {
    gap: var(--spacing-sm);
    padding: var(--spacing-md) var(--spacing-lg);
    /* 移动端增强毛玻璃效果 */
    background: rgba(255, 255, 255, 0.75) !important;
    backdrop-filter: blur(16px) saturate(140%) brightness(1.05) !important;
    -webkit-backdrop-filter: blur(16px) saturate(140%) brightness(1.05) !important;
    border: 1px solid rgba(255, 255, 255, 0.3) !important;
  }
  
  .site-top-bar__left {
    gap: var(--spacing-xs);
    flex: 1;
    min-width: 0;
  }

  .site-title {
    font-size: 0.95rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 48%;
  }
  
  .site-clock {
    padding: var(--spacing-xs) var(--spacing-sm);
    font-size: 0.68rem;
    flex-shrink: 0;
    white-space: nowrap;
    /* 移动端时钟毛玻璃效果 */
    background: rgba(245, 158, 66, 0.15) !important;
    backdrop-filter: blur(8px) !important;
    -webkit-backdrop-filter: blur(8px) !important;
  }
  
  /* 移动端隐藏桌面导航 */
  .desktop-nav {
    display: none !important;
  }
}

/* 移动端菜单按钮 */
.mobile-menu-toggle {
  display: none;
  width: 44px;
  height: 44px;
  min-width: 44px;
  min-height: 44px;
  padding: 0 !important;
  border-radius: var(--radius-full);
  background: rgba(var(--color-primary-rgb), 0.11) !important;
  border: 1px solid rgba(var(--color-primary-rgb), 0.18);
  box-shadow: none;
  color: var(--color-primary) !important;
  transition: background-color var(--transition-base), color var(--transition-base), border-color var(--transition-base);
}

.mobile-menu-toggle:hover {
  background: rgba(var(--color-primary-rgb), 0.18) !important;
  border-color: rgba(var(--color-primary-rgb), 0.28);
}

@media (max-width: 768px) {
  .mobile-menu-toggle {
    display: flex !important;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
}

/* 移动端滑出导航 */
.mobile-nav {
  position: fixed;
  top: 0;
  right: 0;
  width: 280px;
  height: 100vh;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--spacing-md);
  padding: var(--spacing-3xl) var(--spacing-xl) var(--spacing-2xl);
  padding-bottom: calc(var(--spacing-2xl) + env(safe-area-inset-bottom));
  /* 增强毛玻璃效果 */
  background: rgba(255, 255, 255, 0.7) !important;
  backdrop-filter: blur(28px) saturate(170%) brightness(1.08) !important;
  -webkit-backdrop-filter: blur(28px) saturate(170%) brightness(1.08) !important;
  box-shadow: -4px 0 40px rgba(0, 0, 0, 0.25), inset 1px 0 0 rgba(255, 255, 255, 0.6);
  border-left: 1px solid rgba(255, 255, 255, 0.4);
  z-index: 1050;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
}

@media (max-width: 768px) {
  .mobile-nav__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--spacing-md);
    padding-bottom: var(--spacing-md);
    margin-bottom: var(--spacing-sm);
    border-bottom: 1px solid rgba(0, 0, 0, 0.08);
    color: var(--color-text-primary);
    -webkit-text-fill-color: currentColor;
    font-size: var(--font-size-lg);
    font-weight: var(--font-weight-bold);
  }

  .mobile-nav .nav-button {
    width: 100%;
    justify-content: flex-start;
    padding: var(--spacing-lg) var(--spacing-md);
    font-size: 1rem;
    border-radius: var(--radius-lg);
    background: rgba(var(--color-primary-rgb), 0.1);
    margin-bottom: var(--spacing-xs);
    min-height: 48px;
    transition: all 0.3s ease;
    -webkit-text-fill-color: currentColor !important;
  }
  
  .mobile-nav .nav-button--active {
    background: rgba(var(--color-primary-rgb), 0.2);
    border-left: 4px solid var(--color-primary);
    font-weight: 600;
  }
  
  .mobile-theme-toggle {
    margin-top: var(--spacing-lg);
    padding-top: var(--spacing-lg);
    border-top: 1px solid rgba(0, 0, 0, 0.08);
  }
}

/* 移动端遮罩层 */
.mobile-menu-overlay {
  display: none;
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  z-index: 1040;
  animation: fadeIn 0.3s ease;
}

@media (max-width: 768px) {
  .mobile-menu-overlay {
    display: block;
  }
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

/* 深色主题移动端优化 */
@media (max-width: 768px) {
  :global([data-theme="dark"] .site-top-bar){
    background: rgba(26, 22, 18, 0.85) !important;
    backdrop-filter: blur(20px) saturate(140%) brightness(0.95) !important;
    -webkit-backdrop-filter: blur(20px) saturate(140%) brightness(0.95) !important;
    border: 1px solid rgba(255, 179, 105, 0.2) !important;
  }
  
  :global([data-theme="dark"] .mobile-menu-toggle){
    background: rgba(255, 179, 105, 0.14) !important;
    border-color: rgba(255, 179, 105, 0.24) !important;
    color: #fff8f0 !important;
  }
  
  :global([data-theme="dark"] .mobile-nav){
    background: rgba(26, 22, 18, 0.8) !important;
    backdrop-filter: blur(32px) saturate(160%) brightness(0.9) !important;
    -webkit-backdrop-filter: blur(32px) saturate(160%) brightness(0.9) !important;
    box-shadow: -4px 0 40px rgba(0, 0, 0, 0.6), inset 1px 0 0 rgba(255, 255, 255, 0.1) !important;
    border-left: 1px solid rgba(255, 179, 105, 0.15) !important;
  }
  
  :global([data-theme="dark"] .mobile-nav .nav-button){
    background: rgba(255, 255, 255, 0.05) !important;
  }
  
  :global([data-theme="dark"] .mobile-nav .nav-button--active){
    background: rgba(255, 179, 105, 0.25) !important;
  }
  
  :global([data-theme="dark"] .site-clock){
    background: rgba(255, 179, 105, 0.15) !important;
    backdrop-filter: blur(10px) !important;
    -webkit-backdrop-filter: blur(10px) !important;
  }
}

/* 桌面端隐藏移动端元素 */
@media (min-width: 769px) {
  .mobile-menu-toggle {
    display: none !important;
  }
  
  .mobile-nav {
    display: none !important;
  }
  
  .mobile-menu-overlay {
    display: none !important;
  }
  .mobile-menu-overlay {
    display: none !important;
  }
}

/* ============ 深色模式优化 (data-theme) ============ */
:global([data-theme="dark"] .site-top-bar){
  --site-nav-color: #f4eadf;
  --site-nav-active: #ffd0a3;
  background: rgba(26, 22, 18, 0.82);
  backdrop-filter: blur(24px) saturate(135%) brightness(0.92);
  -webkit-backdrop-filter: blur(24px) saturate(135%) brightness(0.92);
  border-bottom: 1px solid rgba(255, 179, 105, 0.15);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.25);
}

:global([data-theme="dark"] .site-logo__text){
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

:global([data-theme="dark"] .site-title){
  background: linear-gradient(135deg, #ffd0a3, #ff9f7e);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

:global([data-theme="dark"] .nav-button){
  color: #f4eadf !important;
  -webkit-text-fill-color: #f4eadf !important;
  background-image: none !important;
  text-shadow: none;
}

:global([data-theme="dark"] .nav-button:hover){
  background: rgba(255, 179, 105, 0.12);
  color: #ffd0a3 !important;
  -webkit-text-fill-color: #ffd0a3 !important;
  text-shadow: none;
}

:global([data-theme="dark"] .nav-button--active){
  background: rgba(255, 179, 105, 0.16);
  color: #ffd0a3 !important;
  -webkit-text-fill-color: #ffd0a3 !important;
  text-shadow: none;
}

:global([data-theme="dark"] .site-clock){
  background: rgba(255, 179, 105, 0.15);
  border-color: rgba(255, 179, 105, 0.25);
  color: #ffffff !important;
  text-shadow: 0 1px 2px rgba(0,0,0,0.5);
}

/* 深色模式移动端优化 */
@media (max-width: 768px) {
  :global([data-theme="dark"] .site-top-bar){
    background: rgba(26, 22, 18, 0.85) !important;
  }
  
  :global([data-theme="dark"] .mobile-menu-toggle){
    background: rgba(255, 179, 105, 0.14) !important;
    border-color: rgba(255, 179, 105, 0.24) !important;
  }
  
  :global([data-theme="dark"] .mobile-nav){
    background: rgba(26, 22, 18, 0.92) !important;
    backdrop-filter: blur(32px) saturate(140%) !important;
    -webkit-backdrop-filter: blur(32px) saturate(140%) !important;
    box-shadow: -4px 0 40px rgba(0, 0, 0, 0.5), inset 1px 0 0 rgba(255, 255, 255, 0.05) !important;
    border-left: 1px solid rgba(255, 179, 105, 0.2) !important;
  }
  
  :global([data-theme="dark"] .mobile-nav .nav-button){
    background: rgba(255, 255, 255, 0.03) !important;
    color: var(--color-text-primary) !important;
  }
  
  :global([data-theme="dark"] .mobile-nav .nav-button--active){
    background: rgba(255, 179, 105, 0.18) !important;
    color: var(--color-primary) !important;
  }

  :global([data-theme="dark"] .mobile-nav__header){
    border-bottom-color: rgba(255, 179, 105, 0.18);
    color: #fff8f0;
  }
}

.mobile-nav-slide-enter-active,
.mobile-nav-slide-leave-active {
  transition: transform 0.28s var(--ease-out), opacity 0.2s ease;
}

.mobile-nav-slide-enter-from,
.mobile-nav-slide-leave-to {
  opacity: 0;
  transform: translateX(100%);
}

:global([data-theme="dark"] .site-top-bar .nav-button) {
  color: #f4eadf !important;
  -webkit-text-fill-color: #f4eadf !important;
  background-image: none !important;
  text-shadow: none !important;
}

:global([data-theme="dark"] .site-top-bar .nav-button--active),
:global([data-theme="dark"] .site-top-bar .nav-button:hover) {
  color: #ffd0a3 !important;
  -webkit-text-fill-color: #ffd0a3 !important;
}

:global([data-theme="dark"] .site-top-bar .nav-button .p-button-label),
:global([data-theme="dark"] .mobile-nav .nav-button .p-button-label) {
  color: inherit !important;
  -webkit-text-fill-color: inherit !important;
  background-image: none !important;
  background: none !important;
}

:global([data-theme="dark"] .site-top-bar .nav-button:hover),
:global([data-theme="dark"] .site-top-bar .nav-button--active) {
  background: rgba(255, 179, 105, 0.14) !important;
  color: #ffd0a3 !important;
  text-shadow: none !important;
}

:global([data-theme="dark"] .mobile-menu-toggle),
:global(.dark-theme .mobile-menu-toggle) {
  background: rgba(26, 22, 18, 0.9) !important;
  border: 1px solid rgba(255, 179, 105, 0.22) !important;
  color: #fff8f0 !important;
}

:global([data-theme="dark"] .mobile-nav),
:global(.dark-theme .mobile-nav) {
  background: rgba(26, 22, 18, 0.94) !important;
  border-left: 1px solid rgba(255, 179, 105, 0.22) !important;
  box-shadow: -4px 0 40px rgba(0, 0, 0, 0.62), inset 1px 0 0 rgba(255, 255, 255, 0.06) !important;
  color: #fff8f0 !important;
}

:global([data-theme="dark"] .mobile-nav .nav-button),
:global(.dark-theme .mobile-nav .nav-button) {
  background: rgba(255, 255, 255, 0.05) !important;
  color: #fff8f0 !important;
}

:global([data-theme="dark"] .mobile-nav .nav-button--active),
:global(.dark-theme .mobile-nav .nav-button--active) {
  background: rgba(255, 179, 105, 0.18) !important;
  color: var(--color-primary) !important;
}

</style>
