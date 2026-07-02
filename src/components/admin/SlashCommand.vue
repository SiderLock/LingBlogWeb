<script setup lang="ts">
import { ref, watch } from 'vue'
import AppIcon from '../common/AppIcon.vue'

interface Props {
  items: CommandItem[]
  command: (item: CommandItem) => void
}

export interface CommandItem {
  title: string
  description: string
  icon: string
  command: () => void
}

const props = defineProps<Props>()

const selectedIndex = ref(0)

watch(() => props.items, () => {
  selectedIndex.value = 0
})

function onKeyDown(event: KeyboardEvent) {
  if (event.key === 'ArrowUp') {
    upHandler()
    return true
  }
  if (event.key === 'ArrowDown') {
    downHandler()
    return true
  }
  if (event.key === 'Enter') {
    enterHandler()
    return true
  }
  return false
}

function upHandler() {
  selectedIndex.value = (selectedIndex.value + props.items.length - 1) % props.items.length
}

function downHandler() {
  selectedIndex.value = (selectedIndex.value + 1) % props.items.length
}

function enterHandler() {
  const item = props.items[selectedIndex.value]
  if (item) {
    props.command(item)
  }
}

defineExpose({ onKeyDown })
</script>

<template>
  <div class="slash-command">
    <div class="slash-command__header">
      <span class="slash-command__label">命令</span>
    </div>
    <div class="slash-command__list">
      <button
        v-for="(item, index) in items"
        :key="item.title"
        class="slash-command__item"
        :class="{ 'slash-command__item--selected': index === selectedIndex }"
        @click="command(item)"
        @mouseenter="selectedIndex = index"
      >
        <div class="slash-command__icon">
          <AppIcon :name="item.icon" :size="18" />
        </div>
        <div class="slash-command__content">
          <span class="slash-command__title">{{ item.title }}</span>
          <span class="slash-command__desc">{{ item.description }}</span>
        </div>
      </button>
      <div v-if="items.length === 0" class="slash-command__empty">
        无匹配结果
      </div>
    </div>
  </div>
</template>

<style scoped>
.slash-command {
  background: var(--color-bg-primary);
  border: 1px solid var(--color-border-light);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-xl);
  overflow: hidden;
  min-width: 240px;
  max-width: 320px;
  backdrop-filter: blur(16px);
}

.slash-command__header {
  padding: var(--spacing-sm) var(--spacing-md);
  border-bottom: 1px solid var(--color-border-light);
}

.slash-command__label {
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: var(--letter-spacing-wider);
}

.slash-command__list {
  max-height: 280px;
  overflow-y: auto;
  padding: var(--spacing-xs);
}

.slash-command__item {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  width: 100%;
  padding: var(--spacing-sm) var(--spacing-md);
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  cursor: pointer;
  text-align: left;
  transition: background var(--transition-fast);
}

.slash-command__item:hover,
.slash-command__item--selected {
  background: rgba(var(--color-primary-rgb), 0.08);
}

.slash-command__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: var(--radius-sm);
  background: var(--color-surface-2);
  color: var(--color-primary);
  flex-shrink: 0;
}

.slash-command__item--selected .slash-command__icon {
  background: rgba(var(--color-primary-rgb), 0.15);
}

.slash-command__content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.slash-command__title {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--text-main);
}

.slash-command__desc {
  font-size: var(--font-size-xs);
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.slash-command__empty {
  padding: var(--spacing-lg);
  text-align: center;
  color: var(--text-muted);
  font-size: var(--font-size-sm);
}

/* 深色模式 */
:global([data-theme="dark"]) .slash-command {
  background: var(--color-bg-secondary);
  border-color: var(--color-border-medium);
}

:global([data-theme="dark"]) .slash-command__icon {
  background: rgba(255, 255, 255, 0.08);
}
</style>
