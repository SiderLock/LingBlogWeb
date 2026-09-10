<script setup lang="ts">
import type { Editor } from '@tiptap/vue-3'
import AppIcon from '../common/AppIcon.vue'
import LinkEditorPopover from './LinkEditorPopover.vue'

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

function toggleStrike() {
  props.editor.chain().focus().toggleStrike().run()
}

function toggleCode() {
  props.editor.chain().focus().toggleCode().run()
}

function toggleHeading(level: 1 | 2 | 3) {
  props.editor.chain().focus().toggleHeading({ level }).run()
}

function toggleBulletList() {
  props.editor.chain().focus().toggleBulletList().run()
}

function toggleOrderedList() {
  props.editor.chain().focus().toggleOrderedList().run()
}

function toggleBlockquote() {
  props.editor.chain().focus().toggleBlockquote().run()
}

function toggleCodeBlock() {
  props.editor.chain().focus().toggleCodeBlock().run()
}

function insertHorizontalRule() {
  props.editor.chain().focus().setHorizontalRule().run()
}

function insertTable() {
  props.editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
}

function addColumnAfter() {
  props.editor.chain().focus().addColumnAfter().run()
}

function deleteColumn() {
  props.editor.chain().focus().deleteColumn().run()
}

function addRowAfter() {
  props.editor.chain().focus().addRowAfter().run()
}

function deleteRow() {
  props.editor.chain().focus().deleteRow().run()
}

function deleteTable() {
  props.editor.chain().focus().deleteTable().run()
}

function undo() {
  props.editor.chain().focus().undo().run()
}

function redo() {
  props.editor.chain().focus().redo().run()
}
</script>

<template>
  <div class="editor-toolbar">
    <button
      @click="toggleBold"
      :class="{ active: editor.isActive('bold') }"
      title="加粗 (Ctrl+B)"
    >
      <AppIcon name="bold" :size="16" />
    </button>
    <button
      @click="toggleItalic"
      :class="{ active: editor.isActive('italic') }"
      title="斜体 (Ctrl+I)"
    >
      <AppIcon name="italic" :size="16" />
    </button>
    <button
      @click="toggleStrike"
      :class="{ active: editor.isActive('strike') }"
      title="删除线"
    >
      <AppIcon name="strikethrough" :size="16" />
    </button>
    <button
      @click="toggleCode"
      :class="{ active: editor.isActive('code') }"
      title="行内代码"
    >
      <AppIcon name="code" :size="16" />
    </button>

    <span class="toolbar-divider" />

    <button
      @click="toggleHeading(1)"
      :class="{ active: editor.isActive('heading', { level: 1 }) }"
      title="标题 1"
    >
      H1
    </button>
    <button
      @click="toggleHeading(2)"
      :class="{ active: editor.isActive('heading', { level: 2 }) }"
      title="标题 2"
    >
      H2
    </button>
    <button
      @click="toggleHeading(3)"
      :class="{ active: editor.isActive('heading', { level: 3 }) }"
      title="标题 3"
    >
      H3
    </button>

    <span class="toolbar-divider" />

    <button
      @click="toggleBulletList"
      :class="{ active: editor.isActive('bulletList') }"
      title="无序列表"
    >
      <AppIcon name="list" :size="16" />
    </button>
    <button
      @click="toggleOrderedList"
      :class="{ active: editor.isActive('orderedList') }"
      title="有序列表"
    >
      <AppIcon name="list-ordered" :size="16" />
    </button>
    <button
      @click="toggleBlockquote"
      :class="{ active: editor.isActive('blockquote') }"
      title="引用"
    >
      <AppIcon name="quote" :size="16" />
    </button>
    <button
      @click="toggleCodeBlock"
      :class="{ active: editor.isActive('codeBlock') }"
      title="代码块"
    >
      <AppIcon name="file-code" :size="16" />
    </button>

    <span class="toolbar-divider" />

    <LinkEditorPopover :editor="editor" />
    <LinkEditorPopover :editor="editor" mode="image" />
    <button @click="insertHorizontalRule" title="分割线">
      <AppIcon name="minus" :size="16" />
    </button>
    <button @click="insertTable" title="插入表格">
      <AppIcon name="table" :size="16" />
    </button>

    <template v-if="editor.isActive('table')">
      <span class="toolbar-divider" />
      <button @click="addRowAfter" title="下方插入行">
        <AppIcon name="rows-3" :size="16" />
      </button>
      <button @click="deleteRow" title="删除当前行">
        <AppIcon name="trash" :size="16" />
      </button>
      <button @click="addColumnAfter" title="右侧插入列">
        <AppIcon name="columns-3" :size="16" />
      </button>
      <button @click="deleteColumn" title="删除当前列">
        <AppIcon name="trash" :size="16" />
      </button>
      <button @click="deleteTable" title="删除表格">
        <AppIcon name="x" :size="16" />
      </button>
    </template>

    <span class="toolbar-divider" />

    <button @click="undo" title="撤销 (Ctrl+Z)">
      <AppIcon name="undo" :size="16" />
    </button>
    <button @click="redo" title="重做 (Ctrl+Y)">
      <AppIcon name="redo" :size="16" />
    </button>
  </div>
</template>

<style scoped>
.editor-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-xs);
  padding: var(--spacing-sm) var(--spacing-md);
  background: var(--color-surface-2);
  border-bottom: 1px solid var(--color-border);
  position: sticky;
  top: 0;
  z-index: 10;
}

.editor-toolbar button {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 32px;
  height: 32px;
  padding: 0 var(--spacing-xs);
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: all var(--transition-fast);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
}

.editor-toolbar button:hover {
  background: var(--color-surface-3);
  color: var(--color-primary);
}

.editor-toolbar button.active {
  background: rgba(var(--color-primary-rgb), 0.1);
  color: var(--color-primary);}

.toolbar-divider {
  width: 1px;
  height: 24px;
  background: var(--color-border);
  align-self: center;
}

/* 深色模式 */
:global([data-theme="dark"]) .editor-toolbar {
  background: rgba(30, 35, 45, 0.95);
  border-color: rgba(255, 255, 255, 0.15);
}

/* 触屏：32px 的工具按钮在手机上偏小，抬到 36px 并放宽间距。
   工具条本来就会换行，多出的几像素不会挤坏版式。 */
@media (max-width: 768px) and (hover: none) {
  .editor-toolbar {
    gap: 6px;
    /* 容器本身是 sticky 的，小屏上顶到固定后台顶栏下面才不被压住 */
    top: 0;
  }

  .editor-toolbar button {
    min-width: 36px;
    height: 36px;
  }
}
</style>
