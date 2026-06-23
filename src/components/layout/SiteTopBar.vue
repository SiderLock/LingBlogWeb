<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { fetchBeijingTime } from '../../services/time';
import { useAppStore } from '../../stores/app';
import { useThemeStore } from '../../stores/theme';
import ThemeToggle from '../common/ThemeToggle.vue';
import AppIcon from '../common/AppIcon.vue';
import FeatherLogo from '../common/FeatherLogo.vue';
import dayjs from 'dayjs';

const appStore = useAppStore();
const themeStore = useThemeStore();

const beijingTime = ref('加载中…');
const lastSyncTime = ref<string>('');
const clockTicker = ref<number>();
const remoteSyncTicker = ref<number>();
let lastMinute = -1; // 追踪上次提交的分钟数

async function syncRemoteTime() {
  const clock = await fetchBeijingTime();
  lastSyncTime.value = clock.iso;
  beijingTime.value = clock.time;
  // 仅在远程同步时提交一次
  themeStore.setBeijingTime(clock.iso);
  lastMinute = dayjs(clock.iso).minute();
}

function seedLocalClock() {
  const fallback = dayjs().utcOffset(8);
  const iso = fallback.format('YYYY-MM-DDTHH:mm:ss.SSSZ');
  lastSyncTime.value = iso;
  beijingTime.value = fallback.format('HH:mm:ss');
  themeStore.setBeijingTime(iso);
  lastMinute = fallback.minute();
}

function updateLocalClock() {
  if (!lastSyncTime.value) return;
  const elapsed = Date.now() - new Date(lastSyncTime.value).getTime();
  const currentTime = dayjs(lastSyncTime.value).add(elapsed, 'millisecond');
  beijingTime.value = currentTime.format('HH:mm:ss');

  // 仅在跨分钟时向 themeStore 提交（避免每秒级联更新）
  const currentMinute = currentTime.minute();
  if (currentMinute !== lastMinute) {
    lastMinute = currentMinute;
    themeStore.setBeijingTime(currentTime.toISOString());
  }
}

function startTickers() {
  seedLocalClock();
  void syncRemoteTime();
  clockTicker.value = window.setInterval(updateLocalClock, 1000);
  remoteSyncTicker.value = window.setInterval(() => { void syncRemoteTime(); }, 5 * 60 * 1000);
}

function stopTickers() {
  if (clockTicker.value) clearInterval(clockTicker.value);
  if (remoteSyncTicker.value) clearInterval(remoteSyncTicker.value);
}

onMounted(() => {
  if (!appStore.config) void appStore.bootstrap();
  startTickers();
});

onUnmounted(() => { stopTickers(); });
</script>

<template>
  <header class="site-top-bar card">
    <div class="site-top-bar__left">
      <FeatherLogo :size="32" :animated="false" class="site-logo" />
      <span class="site-title">{{ appStore.config?.siteTitle ?? '' }}</span>
    </div>

    <div class="site-top-bar__right">
      <span class="site-clock">
        <AppIcon name="clock" :size="14" />
        <span class="clock-time">{{ beijingTime }}</span>
      </span>
      <ThemeToggle />
    </div>
  </header>
</template>

<style scoped>
.site-top-bar {
  --site-nav-color: var(--color-text-secondary);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--spacing-lg);
  padding: var(--spacing-md) var(--spacing-2xl);
  margin: var(--spacing-lg) auto 0;
  max-width: 900px;
  transition: box-shadow var(--transition-base), border-color var(--transition-base), background-color var(--transition-base);
  position: relative;
  z-index: 1000;
  backdrop-filter: blur(calc(var(--glass-blur) + 2px)) saturate(var(--glass-saturation)) brightness(var(--glass-brightness));
  -webkit-backdrop-filter: blur(calc(var(--glass-blur) + 2px)) saturate(var(--glass-saturation)) brightness(var(--glass-brightness));
}

.site-top-bar::before {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  width: 0;
  height: 2px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-secondary));
  transition: width 0.8s cubic-bezier(0.4, 0, 0.2, 1);
}

.site-top-bar:hover::before {
  width: 100%;
}

.site-top-bar__left {
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
  min-width: 0;
}

.site-top-bar__right {
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
  flex-shrink: 0;
}

.site-logo {
  flex-shrink: 0;
}

.site-title {
  font-family: var(--font-family-subtitle);
  font-size: var(--font-size-lg);
  font-weight: 700;
  letter-spacing: var(--letter-spacing-tight);
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  background-clip: text;
  -webkit-background-clip: text;
  color: transparent;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.site-clock {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  color: var(--color-text-secondary);
  padding: var(--spacing-xs) var(--spacing-md);
  border-radius: var(--radius-lg);
  background: rgba(var(--color-primary-rgb), 0.06);
  font-family: 'SF Mono', 'Monaco', 'Cascadia Code', monospace;
  font-size: var(--font-size-sm);
  border: 1px solid rgba(var(--color-primary-rgb), 0.1);
  white-space: nowrap;
}

.clock-time {
  font-weight: 600;
  letter-spacing: 0.05em;
}

/* 深色模式 */
:global([data-theme="dark"]) .site-top-bar {
  background: rgba(26, 22, 18, 0.82);
  backdrop-filter: blur(24px) saturate(135%) brightness(0.92);
  -webkit-backdrop-filter: blur(24px) saturate(135%) brightness(0.92);
  border-color: rgba(var(--color-primary-rgb), 0.15);
}

:global([data-theme="dark"]) .site-title {
  background: linear-gradient(135deg, var(--color-primary-light), var(--color-secondary-light));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

:global([data-theme="dark"]) .site-clock {
  background: rgba(var(--color-primary-rgb), 0.12);
  border-color: rgba(var(--color-primary-rgb), 0.2);
  color: var(--color-text-primary);
}

/* 移动端 */
@media (max-width: 768px) {
  .site-top-bar {
    gap: var(--spacing-sm);
    padding: var(--spacing-sm) var(--spacing-lg);
    margin-top: var(--spacing-md);
  }

  .site-top-bar__left {
    gap: var(--spacing-xs);
    flex: 1;
    min-width: 0;
  }

  .site-title {
    font-size: var(--font-size-base);
    max-width: 45%;
  }

  .site-clock {
    padding: var(--spacing-2xs) var(--spacing-sm);
    font-size: var(--font-size-xs);
  }
}
</style>
