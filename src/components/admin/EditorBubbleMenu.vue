<script setup lang="ts">
import { BubbleMenu } from '@tiptap/extension-bubble-menu'
import type { Editor } from '@tiptap/vue-3'
import AppIcon from '../common/AppIcon.vue'

interface Props {
  editor: Editor
}

const props = defineProps<Props>()

function toggleBold() {
  props.editor.chain().focus().toggleBold().run()
}

function toggleItalic() {
  props.editor.chain().focus().toggleItalic().run()
}

function toggleCode() {
  props.editor.chain().focus().toggleCode().run()
}

function setLink() {
  const url = window.prompt('输入链接地址:')
  if (url) {
    props.editor.chain().focus().setLink({ href: url }).run()
  }
}
</script>

<template>
  <BubbleMenu
    :editor="editor"
    :tippy-options="{ duration: 150 }"
    class="bubble-menu"
  >
    <button
      @click="toggleBold"
      :class="{ active: editor.isActive('bold') }"
      title="加粗"
    >
      <AppIcon name="bold" :size="14" />
    </button>
    <button
      @click="toggleItalic"
      :class="{ active: editor.isActive('italic') }"
      title="斜体"
    >
      <AppIcon name="italic" :size="14" />
    </button>
    <button
      @click="toggleCode"
      :class="{ active: editor.isActive('code') }"
      title="代码"
    >
      <AppIcon name="code" :size="14" />
    </button>
    <button
      @click="setLink"
      :class="{ active: editor.isActive('link') }"
      title="链接"
    >
      <AppIcon name="link" :size="14" />
    </button>
  </BubbleMenu>
</template>

<style scoped>
.bubble-menu {
  display: flex;
  gap: 2px;
  padding: var(--spacing-xs);
  background: var(--color-bg-primary);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg);
  backdrop-filter: blur(12px);
}

.bubble-menu button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.bubble-menu button:hover {
  background: var(--color-surface-2);
  color: var(--color-primary);
}

.bubble-menu button.active {
  background: rgba(var(--color-primary-rgb), 0.1);
  color: var(--color-primary);
}
</style>
