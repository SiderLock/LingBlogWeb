<script setup lang="ts">
import { ref, computed } from 'vue';

interface TocItem {
  id: string;
  text: string;
  level: number;
}

const props = defineProps<{
  progress: number;
  tocItems: TocItem[];
  activeId?: string;
}>();

const showToc = ref(false);

const circumference = 2 * Math.PI * 20;
const dashOffset = computed(() => circumference * (1 - Math.max(0, Math.min(1, props.progress))));

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function scrollToHeading(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const offset = 80;
  const top = el.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({ top, behavior: 'smooth' });
  showToc.value = false;
}
</script>

<template>
  <div class="reading-pod">
    <!-- 环形进度 + 返回顶部 -->
    <button
      class="reading-pod__btn"
      :title="`阅读进度 ${Math.round(progress * 100)}%`"
      @click="scrollToTop"
    >
      <svg viewBox="0 0 48 48" class="reading-pod__svg">
        <circle
          class="reading-pod__track"
          cx="24" cy="24" r="20"
          fill="none" stroke-width="3"
        />
        <circle
          class="reading-pod__bar"
          cx="24" cy="24" r="20"
          fill="none" stroke-width="3" stroke-linecap="round"
          :stroke-dasharray="circumference"
          :stroke-dashoffset="dashOffset"
        />
      </svg>
      <span class="reading-pod__percent">{{ Math.round(progress * 100) }}</span>
    </button>

    <!-- TOC 弹出按钮 -->
    <button
      v-if="tocItems.length"
      class="reading-pod__btn"
      :class="{ 'reading-pod__btn--active': showToc }"
      title="目录"
      @click="showToc = !showToc"
    >
      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24"
        fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <line x1="8" y1="6" x2="21" y2="6" />
        <line x1="8" y1="12" x2="21" y2="12" />
        <line x1="8" y1="18" x2="21" y2="18" />
        <line x1="3" y1="6" x2="3.01" y2="6" />
        <line x1="3" y1="12" x2="3.01" y2="12" />
        <line x1="3" y1="18" x2="3.01" y2="18" />
      </svg>
    </button>

    <!-- TOC 弹出面板 -->
    <Transition name="toc-pop">
      <nav v-if="showToc && tocItems.length" class="reading-pod__toc-panel" aria-label="文章目录">
        <button
          v-for="item in tocItems"
          :key="item.id"
          class="reading-pod__toc-item"
          :class="[
            `reading-pod__toc-item--level-${item.level}`,
            { 'reading-pod__toc-item--active': item.id === activeId }
          ]"
          @click="scrollToHeading(item.id)"
        >
          {{ item.text }}
        </button>
      </nav>
    </Transition>
  </div>
</template>

<style scoped>
.reading-pod {
  position: fixed;
  right: clamp(16px, 3vw, 32px);
  bottom: clamp(16px, 3vw, 32px);
  z-index: var(--z-sticky, 1020);
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: flex-end;
}

.reading-pod__btn {
  width: 48px;
  height: 48px;
  border-radius: var(--radius-full, 9999px);
  background: var(--bg-glass);
  border: 1px solid var(--border-glass);
  box-shadow: var(--shadow-glass);
  backdrop-filter: blur(16px) saturate(160%);
  -webkit-backdrop-filter: blur(16px) saturate(160%);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: var(--text-main);
  transition: all var(--transition-normal, 0.3s ease-out);
  position: relative;
}

.reading-pod__btn:hover {
  border-color: var(--accent);
  box-shadow: var(--shadow-glass), 0 0 16px var(--accent-glow);
  transform: translateY(-2px);
}

.reading-pod__btn--active {
  border-color: var(--accent);
  color: var(--accent);
}

.reading-pod__svg {
  width: 48px;
  height: 48px;
  transform: rotate(-90deg);
}

.reading-pod__track {
  stroke: var(--border-glass);
}

.reading-pod__bar {
  stroke: var(--accent);
  transition: stroke-dashoffset 0.2s linear;
}

.reading-pod__percent {
  position: absolute;
  font-size: 11px;
  font-weight: var(--font-weight-semibold, 600);
  color: var(--text-main);
  font-family: var(--font-family-mono, monospace);
}

/* TOC 面板 */
.reading-pod__toc-panel {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: var(--spacing-md, 1rem);
  background: var(--bg-glass-strong, rgba(255, 255, 255, 0.75));
  border: 1px solid var(--border-glass);
  border-radius: var(--radius-lg, 16px);
  box-shadow: var(--shadow-glass);
  backdrop-filter: blur(20px) saturate(160%);
  -webkit-backdrop-filter: blur(20px) saturate(160%);
  max-width: 260px;
  max-height: 320px;
  overflow-y: auto;
}

.reading-pod__toc-item {
  background: none;
  border: none;
  text-align: left;
  cursor: pointer;
  color: var(--text-muted);
  font-size: var(--font-size-sm, 0.875rem);
  line-height: 1.5;
  padding: 4px 8px;
  border-radius: var(--radius-sm, 8px);
  border-left: 2px solid transparent;
  transition: all var(--transition-fast, 0.15s ease);
}

.reading-pod__toc-item:hover {
  color: var(--accent);
  background: var(--accent-glow);
}

.reading-pod__toc-item--active {
  color: var(--accent);
  border-left-color: var(--accent);
  font-weight: var(--font-weight-semibold, 600);
}

.reading-pod__toc-item--level-3 {
  padding-left: 20px;
  font-size: var(--font-size-xs, 0.75rem);
}

.toc-pop-enter-active,
.toc-pop-leave-active {
  transition: all 0.25s var(--ease-out-expo, cubic-bezier(0.16, 1, 0.3, 1));
}

.toc-pop-enter-from,
.toc-pop-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.95);
}

@media (max-width: 768px) {
  .reading-pod {
    right: 12px;
    bottom: calc(80px + env(safe-area-inset-bottom));
  }

  .reading-pod__btn {
    width: 42px;
    height: 42px;
  }

  .reading-pod__svg {
    width: 42px;
    height: 42px;
  }
}
</style>
