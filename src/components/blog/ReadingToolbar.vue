<script setup lang="ts">
import { computed } from 'vue';
import Button from 'primevue/button';
import AppIcon from '../common/AppIcon.vue';
import { useReadingStore, type FontSize, type LineHeight } from '../../stores/reading';

const readingStore = useReadingStore();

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
  <div class="reading-toolbar card">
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
  background: var(--color-bg-secondary);
  border: 1px solid var(--color-border-light);
  animation: toolbar-slide-in 0.4s ease-out;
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
  color: var(--color-text-secondary);
}

.section-label i {
  font-size: 1rem;
  color: var(--color-primary);
}

.button-group {
  display: flex;
  gap: var(--spacing-xs);
}

/* 深色主题适配 */
:global([data-theme="dark"]) .reading-toolbar,
:global(.dark-theme) .reading-toolbar {
  background: linear-gradient(135deg, rgba(36, 31, 26, 0.72), rgba(46, 40, 34, 0.68)) !important;
  border-color: rgba(var(--color-primary-rgb), 0.18) !important;
}

:global([data-theme="dark"]) .section-label,
:global(.dark-theme) .section-label {
  color: var(--color-text-secondary);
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
