<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted } from 'vue';
import AppIcon from '../common/AppIcon.vue';

interface Props {
  activeTab: string;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  'update:activeTab': [value: string];
}>();

const tabs = [
  { id: 'home', label: '首页', icon: 'home' },
  { id: 'blog', label: '博客', icon: 'file-text' },
  { id: 'timeline', label: '时间线', icon: 'clock' },
] as const;

const indicatorStyle = ref({ left: '0px', width: '0px', opacity: 0 });
const tabBarRef = ref<HTMLElement>();

function switchTab(tabId: string) {
  emit('update:activeTab', tabId);
}

function updateIndicator() {
  if (!tabBarRef.value) return;
  const activeEl = tabBarRef.value.querySelector('.tab-btn--active') as HTMLElement | null;
  if (!activeEl) {
    indicatorStyle.value = { left: '0px', width: '0px', opacity: 0 };
    return;
  }
  const parentRect = tabBarRef.value.getBoundingClientRect();
  const elRect = activeEl.getBoundingClientRect();
  indicatorStyle.value = {
    left: `${elRect.left - parentRect.left}px`,
    width: `${elRect.width}px`,
    opacity: 1,
  };
}

onMounted(() => {
  nextTick(updateIndicator);
});

watch(() => props.activeTab, () => {
  nextTick(updateIndicator);
});
</script>

<template>
  <nav ref="tabBarRef" class="tab-bar" role="tablist" aria-label="底部导航">
    <div class="tab-bar__shimmer" />

    <button
      v-for="tab in tabs"
      :key="tab.id"
      role="tab"
      :aria-selected="activeTab === tab.id"
      :class="['tab-btn', { 'tab-btn--active': activeTab === tab.id }]"
      @click="switchTab(tab.id)"
    >
      <AppIcon
        :name="tab.icon"
        :size="22"
        :stroke-width="activeTab === tab.id ? 2.2 : 1.8"
      />
      <span class="tab-btn__label">{{ tab.label }}</span>
    </button>

    <div
      class="tab-bar__indicator"
      :style="{
        left: indicatorStyle.left,
        width: indicatorStyle.width,
        opacity: indicatorStyle.opacity,
      }"
    />
  </nav>
</template>

<style scoped>
.tab-bar {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: space-around;
  height: 64px;
  padding-bottom: env(safe-area-inset-bottom, 0px);

  /* Liquid glass */
  background: var(--glass-liquid-bg);
  backdrop-filter: blur(var(--glass-liquid-blur)) saturate(var(--glass-liquid-saturate));
  -webkit-backdrop-filter: blur(var(--glass-liquid-blur)) saturate(var(--glass-liquid-saturate));
  box-shadow: var(--glass-liquid-shadow);

  /* Top edge highlight */
  border-top: 1px solid var(--glass-liquid-border);
}

/* Gradient shimmer overlay */
.tab-bar__shimmer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(
    105deg,
    transparent 30%,
    var(--glass-liquid-highlight) 45%,
    transparent 55%
  );
  background-size: 300% 100%;
  animation: shimmer 6s ease-in-out infinite;
}

@keyframes shimmer {
  0%,
  100% {
    background-position: 200% 0;
  }
  50% {
    background-position: -100% 0;
  }
}

/* Tab buttons */
.tab-btn {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 8px 20px;
  border: none;
  background: transparent;
  cursor: pointer;
  color: var(--color-text-tertiary);
  transition: color 0.3s ease, transform 0.2s ease;
  -webkit-tap-highlight-color: transparent;
}

.tab-btn:active {
  transform: scale(0.92);
}

.tab-btn--active {
  color: var(--color-primary);
}

.tab-btn__label {
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.02em;
  line-height: 1;
}

/* Sliding indicator */
.tab-bar__indicator {
  position: absolute;
  bottom: calc(4px + env(safe-area-inset-bottom, 0px));
  height: 3px;
  border-radius: 2px;
  background: linear-gradient(
    90deg,
    rgba(var(--color-primary-rgb), 1),
    rgba(var(--color-secondary-rgb), 0.8)
  );
  box-shadow:
    0 0 8px rgba(var(--color-primary-rgb), 0.5),
    0 0 20px rgba(var(--color-primary-rgb), 0.2);
  transition: left 0.45s cubic-bezier(0.34, 1.56, 0.64, 1),
              width 0.45s cubic-bezier(0.34, 1.56, 0.64, 1),
              opacity 0.25s ease;
  pointer-events: none;
}

/* Dark theme overrides */
:global([data-theme="dark"] .tab-bar) {
  background: var(--glass-liquid-bg);
  border-top-color: var(--glass-liquid-border);
  box-shadow: var(--glass-liquid-shadow);
}

:global([data-theme="dark"] .tab-btn) {
  color: var(--color-text-tertiary);
}

:global([data-theme="dark"] .tab-btn--active) {
  color: var(--color-primary-light);
}
</style>
