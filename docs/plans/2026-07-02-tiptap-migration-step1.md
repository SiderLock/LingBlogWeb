# Tiptap 替换 Vditor（第一步）Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 用 Tiptap 替换 Vditor，实现 Headless 基础编辑器，保持 Markdown 双向序列化和现有接口兼容。

**Architecture:** 重写 RichEditor.vue 为 Tiptap 封装，新增 EditorToolbar.vue 和 EditorBubbleMenu.vue 两个 Headless UI 组件。使用 tiptap-markdown 实现 Markdown 双向转换，保持 AdminBlogEditorView 无需修改。

**Tech Stack:** Vue 3, Tiptap 2, tiptap-markdown, lowlight (代码高亮)

---

### Task 1: 安装 Tiptap 依赖

**Files:**
- Modify: `package.json`

**Step 1: 安装 Tiptap 核心依赖**

```bash
npm install @tiptap/vue-3 @tiptap/starter-kit @tiptap/extension-image @tiptap/extension-link @tiptap/extension-code-block-lowlight @tiptap/extension-placeholder tiptap-markdown lowlight
```

**Step 2: 验证安装**

```bash
npm ls @tiptap/vue-3
```
Expected: 显示 @tiptap/vue-3 版本号

**Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "deps: 添加 Tiptap 依赖，替换 Vditor"
```

---

### Task 2: 创建 EditorToolbar.vue

**Files:**
- Create: `src/components/admin/EditorToolbar.vue`

**Step 1: 创建工具栏组件**

```vue
<script setup lang="ts">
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

function setLink() {
  const url = window.prompt('输入链接地址:')
  if (url) {
    props.editor.chain().focus().setLink({ href: url }).run()
  }
}

function insertImage() {
  const url = window.prompt('输入图片地址:')
  if (url) {
    props.editor.chain().focus().setImage({ src: url }).run()
  }
}

function insertHorizontalRule() {
  props.editor.chain().focus().setHorizontalRule().run()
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

    <button @click="setLink" title="插入链接">
      <AppIcon name="link" :size="16" />
    </button>
    <button @click="insertImage" title="插入图片">
      <AppIcon name="image" :size="16" />
    </button>
    <button @click="insertHorizontalRule" title="分割线">
      <AppIcon name="minus" :size="16" />
    </button>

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
  color: var(--color-primary);
}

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
</style>
```

**Step 2: 验证组件无语法错误**

```bash
npx vue-tsc --noEmit
```
Expected: 无错误

**Step 3: Commit**

```bash
git add src/components/admin/EditorToolbar.vue
git commit -m "feat: 创建 EditorToolbar 组件"
```

---

### Task 3: 创建 EditorBubbleMenu.vue

**Files:**
- Create: `src/components/admin/EditorBubbleMenu.vue`

**Step 1: 创建悬浮菜单组件**

```vue
<script setup lang="ts">
import { BubbleMenu } from '@tiptap/vue-3'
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
```

**Step 2: 验证组件无语法错误**

```bash
npx vue-tsc --noEmit
```
Expected: 无错误

**Step 3: Commit**

```bash
git add src/components/admin/EditorBubbleMenu.vue
git commit -m "feat: 创建 EditorBubbleMenu 组件"
```

---

### Task 4: 重写 RichEditor.vue

**Files:**
- Modify: `src/components/admin/RichEditor.vue`

**Step 1: 重写 RichEditor 为 Tiptap 封装**

```vue
<script setup lang="ts">
import { ref, watch, onBeforeUnmount } from 'vue'
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight'
import { common, createLowlight } from 'lowlight'
import { Markdown } from 'tiptap-markdown'
import EditorToolbar from './EditorToolbar.vue'
import EditorBubbleMenu from './EditorBubbleMenu.vue'

// 创建 lowlight 实例
const lowlight = createLowlight(common)

interface Props {
  modelValue: string
  placeholder?: string
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: '开始创作...',
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'update:markdown': [value: string]
}>()

const wordCount = ref(0)
const charCount = ref(0)
let isInternalChange = false

/** 计算字数和字符数 */
function updateCounts(markdown: string) {
  charCount.value = markdown.length
  const chineseChars = (markdown.match(/[\u4e00-\u9fff]/g) || []).length
  const englishWords = (markdown.replace(/[\u4e00-\u9fff]/g, ' ').match(/[a-zA-Z0-9]+/g) || []).length
  wordCount.value = chineseChars + englishWords
}

/** 上传图片 */
async function uploadImage(file: File): Promise<string> {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? '/api'
  const token = localStorage.getItem('admin_token') || ''

  const formData = new FormData()
  formData.append('image', file)

  const response = await fetch(`${apiBaseUrl}/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  })

  if (!response.ok) {
    throw new Error('上传失败')
  }

  const data = await response.json()
  return data.url
}

/** 自定义图片扩展，支持上传 */
const CustomImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      'data-filename': {
        default: null,
      },
    }
  },
})

const editor = useEditor({
  content: props.modelValue,
  extensions: [
    StarterKit.configure({
      codeBlock: false, // 使用 CodeBlockLowlight 替代
    }),
    CustomImage.configure({
      inline: false,
      allowBase64: true,
    }),
    Link.configure({
      openOnClick: false,
      HTMLAttributes: {
        rel: 'noopener noreferrer',
        target: '_blank',
      },
    }),
    Placeholder.configure({
      placeholder: props.placeholder,
    }),
    CodeBlockLowlight.configure({
      lowlight,
    }),
    Markdown.configure({
      html: true,
      transformPastedText: true,
      transformCopiedText: true,
    }),
  ],
  onUpdate: ({ editor }) => {
    isInternalChange = true
    const markdown = editor.storage.markdown.getMarkdown()
    emit('update:modelValue', markdown)
    emit('update:markdown', markdown)
    updateCounts(markdown)
    isInternalChange = false
  },
  editorProps: {
    handlePaste: (view, event) => {
      const items = event.clipboardData?.items
      if (!items) return false

      for (const item of items) {
        if (item.type.startsWith('image/')) {
          event.preventDefault()
          const file = item.getAsFile()
          if (file) {
            uploadImage(file).then((url) => {
              view.dispatch(
                view.state.tr.replaceSelectionWith(
                  view.state.schema.nodes.image.create({ src: url })
                )
              )
            }).catch((error) => {
              console.error('[editor] image upload failed:', error)
            })
          }
          return true
        }
      }
      return false
    },
    handleDrop: (view, event) => {
      const files = event.dataTransfer?.files
      if (!files?.length) return false

      for (const file of files) {
        if (file.type.startsWith('image/')) {
          event.preventDefault()
          uploadImage(file).then((url) => {
            const coordinates = view.posAtCoords({
              left: event.clientX,
              top: event.clientY,
            })
            if (coordinates) {
              view.dispatch(
                view.state.tr.insert(
                  coordinates.pos,
                  view.state.schema.nodes.image.create({ src: url })
                )
              )
            }
          }).catch((error) => {
            console.error('[editor] image upload failed:', error)
          })
          return true
        }
      }
      return false
    },
  },
})

// 监听外部变化（异步加载文章 content 后触发）
watch(() => props.modelValue, (newVal) => {
  if (!editor.value || isInternalChange) return
  const currentMarkdown = editor.value.storage.markdown.getMarkdown()
  if (newVal && newVal !== currentMarkdown) {
    editor.value.commands.setContent(newVal)
    updateCounts(newVal)
  }
})

// 初始加载时计算字数
if (props.modelValue) {
  updateCounts(props.modelValue)
}

onBeforeUnmount(() => {
  editor.value?.destroy()
})

// 暴露方法供父组件调用
defineExpose({
  getMarkdown: () => editor.value?.storage.markdown.getMarkdown() ?? '',
  getHTML: () => editor.value?.getHTML() ?? '',
})
</script>

<template>
  <div class="rich-editor">
    <EditorToolbar v-if="editor" :editor="editor" />
    <EditorBubbleMenu v-if="editor" :editor="editor" />
    <div class="rich-editor__content">
      <EditorContent :editor="editor" />
    </div>
    <div class="rich-editor__statusbar">
      <span class="rich-editor__status-item">
        {{ wordCount }} 字
      </span>
      <span class="rich-editor__status-separator">·</span>
      <span class="rich-editor__status-item">
        {{ charCount }} 字符
      </span>
      <span class="rich-editor__status-separator">·</span>
      <span class="rich-editor__status-item">Markdown</span>
    </div>
  </div>
</template>

<style>
/* 编辑器容器 */
.rich-editor {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--color-surface);
}

/* 编辑器内容区 */
.rich-editor__content {
  min-height: 500px;
  position: relative;
  flex: 1;
}

.rich-editor__content .tiptap {
  outline: none;
  padding: var(--spacing-xl);
  min-height: 500px;
  font-family: var(--font-family);
  font-size: var(--font-size-base);
  line-height: var(--line-height-relaxed);
  color: var(--color-text);
}

/* Placeholder */
.rich-editor__content .tiptap p.is-editor-empty:first-child::before {
  content: attr(data-placeholder);
  float: left;
  color: var(--text-dim);
  pointer-events: none;
  height: 0;
}

/* 标题 */
.rich-editor__content .tiptap h1 {
  font-size: var(--font-size-3xl);
  font-weight: var(--font-weight-bold);
  margin: var(--spacing-2xl) 0 var(--spacing-lg);
  line-height: var(--line-height-tight);
}

.rich-editor__content .tiptap h2 {
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-semibold);
  margin: var(--spacing-xl) 0 var(--spacing-md);
  line-height: var(--line-height-tight);
}

.rich-editor__content .tiptap h3 {
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-semibold);
  margin: var(--spacing-lg) 0 var(--spacing-sm);
}

/* 段落 */
.rich-editor__content .tiptap p {
  margin: var(--spacing-md) 0;
}

/* 链接 */
.rich-editor__content .tiptap a {
  color: var(--color-primary);
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}

/* 粗体 */
.rich-editor__content .tiptap strong {
  font-weight: var(--font-weight-bold);
}

/* 斜体 */
.rich-editor__content .tiptap em {
  font-style: italic;
}

/* 删除线 */
.rich-editor__content .tiptap s {
  text-decoration: line-through;
}

/* 行内代码 */
.rich-editor__content .tiptap code {
  background: var(--color-surface-2);
  padding: 0.2em 0.4em;
  border-radius: var(--radius-sm);
  font-family: var(--font-family-mono);
  font-size: 0.9em;
}

/* 代码块 */
.rich-editor__content .tiptap pre {
  background: var(--color-surface-3);
  border-radius: var(--radius-md);
  padding: var(--spacing-lg);
  overflow-x: auto;
  margin: var(--spacing-lg) 0;
}

.rich-editor__content .tiptap pre code {
  background: none;
  padding: 0;
  font-family: var(--font-family-mono);
  font-size: var(--font-size-sm);
  line-height: 1.6;
  color: var(--color-text);
}

/* 引用块 */
.rich-editor__content .tiptap blockquote {
  border-left: 4px solid var(--color-primary);
  padding-left: var(--spacing-lg);
  margin: var(--spacing-lg) 0;
  color: var(--color-text-secondary);
  font-style: italic;
}

/* 列表 */
.rich-editor__content .tiptap ul,
.rich-editor__content .tiptap ol {
  padding-left: var(--spacing-2xl);
  margin: var(--spacing-md) 0;
}

.rich-editor__content .tiptap li {
  margin: var(--spacing-xs) 0;
}

.rich-editor__content .tiptap ul li {
  list-style-type: disc;
}

.rich-editor__content .tiptap ol li {
  list-style-type: decimal;
}

/* 图片 */
.rich-editor__content .tiptap img {
  max-width: 100%;
  height: auto;
  border-radius: var(--radius-md);
  margin: var(--spacing-lg) 0;
}

/* 分割线 */
.rich-editor__content .tiptap hr {
  border: none;
  border-top: 2px solid var(--color-border);
  margin: var(--spacing-2xl) 0;
}

/* 字数统计状态栏 */
.rich-editor__statusbar {
  display: flex;
  align-items: center;
  gap: var(--spacing-xs);
  padding: var(--spacing-sm) var(--spacing-md);
  background: var(--color-surface-2);
  border-top: 1px solid var(--color-border);
  font-size: var(--font-size-xs);
  color: var(--color-text-tertiary);
  user-select: none;
}

.rich-editor__status-item {
  font-variant-numeric: tabular-nums;
}

.rich-editor__status-separator {
  opacity: 0.4;
}

/* 深色模式适配 */
[data-theme="dark"] .rich-editor {
  background: var(--color-bg-secondary);
  border-color: var(--color-border-medium);
}

[data-theme="dark"] .rich-editor__content .tiptap {
  color: var(--color-text-primary);
}

[data-theme="dark"] .rich-editor__content .tiptap pre {
  background: rgba(0, 0, 0, 0.3);
}

[data-theme="dark"] .rich-editor__content .tiptap code {
  background: rgba(255, 255, 255, 0.08);
}

[data-theme="dark"] .rich-editor__statusbar {
  background: rgba(30, 35, 45, 0.6);
  border-color: rgba(255, 255, 255, 0.1);
  color: rgba(255, 255, 255, 0.5);
}
</style>
```

**Step 2: 验证类型检查**

```bash
npx vue-tsc -b
```
Expected: 无错误

**Step 3: Commit**

```bash
git add src/components/admin/RichEditor.vue
git commit -m "feat: 重写 RichEditor 为 Tiptap 封装"
```

---

### Task 5: 移除 Vditor 依赖

**Files:**
- Modify: `package.json`

**Step 1: 卸载 Vditor**

```bash
npm uninstall vditor
```

**Step 2: 验证卸载**

```bash
npm ls vditor
```
Expected: 显示 "empty"

**Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "deps: 移除 Vditor 依赖"
```

---

### Task 6: 最终验证

**Step 1: 运行类型检查**

```bash
npx vue-tsc -b
```
Expected: 无错误

**Step 2: 启动开发服务器**

```bash
npm run dev:full
```
Expected: 前端和后端正常启动

**Step 3: 测试编辑器功能**

在浏览器中打开 `/admin-guanli/blog/new`，测试：
- [ ] 输入标题和内容
- [ ] 加粗、斜体、删除线
- [ ] 标题（H1、H2、H3）
- [ ] 无序列表、有序列表
- [ ] 引用块
- [ ] 代码块（带语法高亮）
- [ ] 插入链接
- [ ] 插入图片（粘贴/拖拽）
- [ ] 分割线
- [ ] 撤销/重做
- [ ] 悬浮菜单（选中文本时显示）
- [ ] 字数统计
- [ ] 深色模式切换
- [ ] 保存文章（Markdown 格式）

**Step 4: 验证 Markdown 保存**

保存文章后，检查 `content/*.md` 文件：
- 内容应为 Markdown 格式
- 标题、列表、代码块等语法正确

**Step 5: Commit（如有修复）**

```bash
git add -A
git commit -m "fix: Tiptap 编辑器最终验证修复"
```

---

## 设计参考

- Spec: `docs/superpowers/specs/2026-07-02-tiptap-migration-step1-design.md`
- Tiptap 文档: https://tiptap.dev/docs
- tiptap-markdown: https://github.com/aguingand/tiptap-markdown
