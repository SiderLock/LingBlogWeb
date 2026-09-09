<script setup lang="ts">
import { ref, watch, onBeforeUnmount } from 'vue'
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import Placeholder from '@tiptap/extension-placeholder'
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight'
import { TableKit } from '@tiptap/extension-table'
import { common, createLowlight } from 'lowlight'
import { Markdown } from 'tiptap-markdown'
import EditorToolbar from './EditorToolbar.vue'
import EditorBubbleMenu from './EditorBubbleMenu.vue'
import calloutExtension from './editor/callout-extension'
import { normalizeUrl } from '../../utils/url'
import { shouldParsePastedMarkdown } from '../../utils/markdownPaste'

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
    // StarterKit 3.x 已内置 Link，必须经 starterKit.link 配置；
    // 再单独 addExtension(Link) 会触发 "Duplicate extension names: ['link']" 并让配置互相覆盖。
    StarterKit.configure({
      codeBlock: false, // 使用 CodeBlockLowlight 替代
      link: {
        openOnClick: false,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
        },
        isAllowedUri: (url) => normalizeUrl(url) !== null,
        shouldAutoLink: (url) => normalizeUrl(url) !== null,
        // 键入 [文本](url) 时即时转成链接（默认关闭，需显式开启）。
        markdownLinks: true,
      },
    }),
    CustomImage.configure({
      inline: false,
      allowBase64: true,
    }),
    Placeholder.configure({
      placeholder: props.placeholder,
    }),
    CodeBlockLowlight.configure({
      lowlight,
    }),
    // 表格：缺了这组节点，粘贴的 markdown 表格会被 schema 压平成一段纯文本。
    // resizable 关闭——固定列宽在窄屏更稳，也避免与既有样式冲突。
    TableKit.configure({
      table: { resizable: false },
    }),
    Markdown.configure({
      html: true,
      transformPastedText: true,
      transformCopiedText: true,
    }),
    calloutExtension,
  ],
  onUpdate: ({ editor }) => {
    isInternalChange = true
    const markdown = (editor.storage as any).markdown.getMarkdown()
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

      // 剪贴板同时带 text/html 时，ProseMirror 默认按 HTML 解析。但从编辑器/终端复制
      // markdown 源码时，HTML 往往只是 <br> 拼接的退化形态，照此解析会让 #、**、``` 等
      // 语法原样留在正文里。这里在「文本确实像 markdown 且 HTML 无块级语义」时改走
      // markdown 解析；从网页复制的真实富文本仍按 HTML 处理。
      const text = event.clipboardData?.getData('text/plain') ?? ''
      const html = event.clipboardData?.getData('text/html') ?? ''
      // Shift 粘贴是浏览器约定的「粘贴为纯文本」，从 ProseMirror 的输入状态读取。
      const plainText = (view as unknown as { input?: { shiftKey?: boolean } }).input?.shiftKey === true
      if (shouldParsePastedMarkdown({ text, html, plainText })) {
        const parsed = (editor.value?.storage as any)?.markdown?.parser?.parse(text)
        if (typeof parsed === 'string' && parsed.trim() !== '') {
          event.preventDefault()
          view.pasteHTML(parsed)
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
  const currentMarkdown = (editor.value.storage as any).markdown.getMarkdown()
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
  getMarkdown: () => (editor.value?.storage as any).markdown.getMarkdown() ?? '',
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

/* 表格：可横向滚动，单元格与表头有清晰边界，空单元格保留可点面积 */
.rich-editor__content .tiptap .tableWrapper {
  overflow-x: auto;
  margin: var(--spacing-lg) 0;
}

.rich-editor__content .tiptap table {
  border-collapse: collapse;
  table-layout: fixed;
  width: 100%;
  margin: 0;
  overflow: hidden;
}

.rich-editor__content .tiptap th,
.rich-editor__content .tiptap td {
  position: relative;
  min-width: 80px;
  padding: var(--spacing-sm) var(--spacing-md);
  border: 1px solid var(--color-border);
  vertical-align: top;
  text-align: left;
}

.rich-editor__content .tiptap th {
  background: var(--color-surface-2);
  font-weight: var(--font-weight-semibold);
}

.rich-editor__content .tiptap th p,
.rich-editor__content .tiptap td p {
  margin: 0;
}

/* 选中单元格时给 ProseMirror 的 cell selection 一层可见底色 */
.rich-editor__content .tiptap .selectedCell::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(var(--color-primary-rgb), 0.16);
  pointer-events: none;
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

[data-theme="dark"] .rich-editor__content .tiptap th,
[data-theme="dark"] .rich-editor__content .tiptap td {
  border-color: rgba(255, 255, 255, 0.16);
}

[data-theme="dark"] .rich-editor__content .tiptap th {
  background: rgba(255, 255, 255, 0.06);
}

[data-theme="dark"] .rich-editor__statusbar {
  background: rgba(30, 35, 45, 0.6);
  border-color: rgba(255, 255, 255, 0.1);
  color: rgba(255, 255, 255, 0.5);
}
</style>
