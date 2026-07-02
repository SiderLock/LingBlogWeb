<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted } from 'vue';
import Button from 'primevue/button';
import AppIcon from '../common/AppIcon.vue';
import { useReadingStore, type FontSize, type LineHeight } from '../../stores/reading';

const readingStore = useReadingStore();

// 呼吸式显隐：向下滚动隐藏，向上滚动/悬停显示
const isVisible = ref(true);
const isHovering = ref(false);
let lastScrollY = 0;
let scrollRafId: number | undefined;

function handleScroll() {
  if (scrollRafId !== undefined) return;
  scrollRafId = requestAnimationFrame(() => {
    scrollRafId = undefined;
    const currentY = window.scrollY;
    const delta = currentY - lastScrollY;

    // 向下滚动超过 5px 隐藏，向上滚动超过 5px 显示
    if (delta > 5 && !isHovering.value) {
      isVisible.value = false;
    } else if (delta < -5) {
      isVisible.value = true;
    }

    lastScrollY = currentY;
  });
}

function onMouseEnter() {
  isHovering.value = true;
  isVisible.value = true;
}

function onMouseLeave() {
  isHovering.value = false;
}

onMounted(() => {
  lastScrollY = window.scrollY;
  window.addEventListener('scroll', handleScroll, { passive: true });
});

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll);
  if (scrollRafId !== undefined) cancelAnimationFrame(scrollRafId);
});

const fontSizeOptions: { label: string; value: FontSize }[] = [
  { label: '小', value: 'small' },
  { label: '中', value: 'medium' },
  { label: '大', value: 'large' },
  { label: '特大', value: 'xlarge' },
];

const lineHeightOptions: { label: string; value: LineHeight }[] = [
  { label: '紧凑', value: 'compact' },
  { label: '正常', value: 'normal' },
  { label: '舒适', value: 'relaxed' },
  { label: '宽松', value: 'loose' },
];

const readingModeIcon = computed(() => 
  readingStore.isReadingMode ? 'eye-off' : 'eye'
);
</script>

<template>
  <div
    class="reading-toolbar card"
    :class="{ 'reading-toolbar--hidden': !isVisible }"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <div class="reading-toolbar__section">
      <span class="section-label">
        <AppIcon name="type" :size="16" />
        字体大小
      </span>
      <div class="button-group">
        <Button
          v-for="option in fontSizeOptions"
          :key="option.value"
          :label="option.label"
          size="small"
          :outlined="readingStore.fontSize !== option.value"
          :severity="readingStore.fontSize === option.value ? 'primary' : undefined"
          @click="readingStore.setFontSize(option.value)"
        />
      </div>
    </div>

    <div class="reading-toolbar__section">
      <span class="section-label">
        <AppIcon name="align-justify" :size="16" />
        行间距
      </span>
      <div class="button-group">
        <Button
          v-for="option in lineHeightOptions"
          :key="option.value"
          :label="option.label"
          size="small"
          :outlined="readingStore.lineHeight !== option.value"
          :severity="readingStore.lineHeight === option.value ? 'primary' : undefined"
          @click="readingStore.setLineHeight(option.value)"
        />
      </div>
    </div>

    <div class="reading-toolbar__section">
      <Button
        :label="readingStore.isReadingMode ? '退出阅读模式' : '进入阅读模式'"
        :severity="readingStore.isReadingMode ? 'secondary' : 'primary'"
        size="small"
        @click="readingStore.toggleReadingMode"
      >
        <template #icon>
          <AppIcon :name="readingModeIcon" :size="16" />
        </template>
      </Button>
    </div>
  </div>
</template>

<style scoped>
.reading-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-lg);
  padding: var(--spacing-lg);
  margin-bottom: var(--spacing-xl);
  background: var(--bg-glass);
  border: 1px solid var(--border-glass);
  border-radius: var(--radius-lg);
  backdrop-filter: blur(12px);
  animation: toolbar-slide-in 0.4s ease-out;
  /* 呼吸式显隐过渡 */
  transition: opacity 0.3s var(--ease-standard), transform 0.3s var(--ease-standard);
}

.reading-toolbar--hidden {
  opacity: 0;
  transform: translateY(-10px);
  pointer-events: none;
}

@keyframes toolbar-slide-in {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.reading-toolbar__section {
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
}

.section-label {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--text-muted);
}

.section-label i {
  font-size: 1rem;
  color: var(--accent);
}

.button-group {
  display: flex;
  gap: var(--spacing-xs);
}

/* 移动端优化 */
@media (max-width: 768px) {
  .reading-toolbar {
    flex-direction: column;
    gap: var(--spacing-md);
    padding: var(--spacing-md);
  }

  .reading-toolbar__section {
    width: 100%;
    flex-direction: column;
    align-items: flex-start;
  }

  .button-group {
    width: 100%;
    flex-wrap: wrap;
    justify-content: flex-start;
  }

  .button-group :deep(.p-button) {
    min-height: 36px;
  }
}
</style>
