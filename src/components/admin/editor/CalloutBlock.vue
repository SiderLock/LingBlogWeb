<template>
  <node-view-wrapper class="callout-block" :class="`callout-block--${variant}`">
    <div class="callout-block__icon">
      <AppIcon :name="iconName" :size="18" />
    </div>
    <node-view-content class="callout-block__content" />
  </node-view-wrapper>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { NodeViewWrapper, NodeViewContent } from '@tiptap/vue-3'
import AppIcon from '@/components/common/AppIcon.vue'

const props = defineProps<{
  node: {
    attrs: {
      variant: string
    }
  }
}>()

const variant = computed(() => props.node.attrs.variant || 'info')

const iconName = computed(() => {
  const icons: Record<string, string> = {
    info: 'info',
    warning: 'alert-triangle',
    error: 'alert-circle',
    success: 'check-circle',
    tip: 'zap',
  }
  return icons[variant.value] || 'info'
})
</script>

<style scoped>
.callout-block {
  display: flex;
  gap: var(--spacing-md);
  padding: var(--spacing-lg);
  margin: var(--spacing-lg) 0;
  border-radius: var(--radius-md);
  border-left: 4px solid;
  background: var(--color-surface-2);
  transition: all var(--transition-fast);
}

.callout-block--info {
  border-left-color: var(--color-mint);
  background: rgba(var(--color-mint-rgb), 0.08);
}

.callout-block--warning {
  border-left-color: var(--color-primary);
  background: rgba(var(--color-primary-rgb), 0.08);
}

.callout-block--error {
  border-left-color: var(--color-danger);
  background: rgba(220, 38, 38, 0.08);
}

.callout-block--success {
  border-left-color: var(--color-success);
  background: rgba(22, 163, 74, 0.08);
}

.callout-block--tip {
  border-left-color: var(--color-accent);
  background: rgba(var(--color-accent-rgb), 0.08);
}

.callout-block__icon {
  flex-shrink: 0;
  display: flex;
  align-items: flex-start;
  padding-top: 2px;
}

.callout-block--info .callout-block__icon {
  color: var(--color-mint);
}

.callout-block--warning .callout-block__icon {
  color: var(--color-primary);
}

.callout-block--error .callout-block__icon {
  color: var(--color-danger);
}

.callout-block--success .callout-block__icon {
  color: var(--color-success);
}

.callout-block--tip .callout-block__icon {
  color: var(--color-accent);
}

.callout-block__content {
  flex: 1;
  min-width: 0;
}

.callout-block__content :deep(p) {
  margin: 0;
  line-height: var(--line-height-relaxed);
}

.callout-block__content :deep(p + p) {
  margin-top: var(--spacing-sm);
}

/* 深色模式 */
:global([data-theme="dark"]) .callout-block {
  background: rgba(255, 255, 255, 0.05);
}

:global([data-theme="dark"]) .callout-block--info {
  background: rgba(var(--color-mint-rgb), 0.12);
}

:global([data-theme="dark"]) .callout-block--warning {
  background: rgba(var(--color-primary-rgb), 0.12);
}

:global([data-theme="dark"]) .callout-block--error {
  background: rgba(220, 38, 38, 0.12);
}

:global([data-theme="dark"]) .callout-block--success {
  background: rgba(22, 163, 74, 0.12);
}

:global([data-theme="dark"]) .callout-block--tip {
  background: rgba(var(--color-accent-rgb), 0.12);
}
</style>
