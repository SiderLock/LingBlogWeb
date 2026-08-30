# Tiptap 替换 Vditor 设计文档（第一步：Headless 基础替换）

**日期**：2026-07-02  
**状态**：已批准  
**范围**：用 Tiptap 替换 Vditor，跑通基本编辑功能

## 背景

当前博客编辑器使用 Vditor（第三方富文本库），存在以下局限：
- UI 定制受限于 Vditor 的内部结构
- 无法精确控制 AST 节点，不利于未来智能化功能接入
- 深色模式适配需要 hack（路由守卫强制浅色主题）

选择 Tiptap（基于 ProseMirror）作为替代方案，实现 100% UI 掌控力。

## 设计目标

### 做

- 用 Tiptap 替换 Vditor，跑通基本编辑功能
- Markdown 双向序列化（编辑 ↔ 存储）
- 图片上传（复用现有 `/api/upload` 接口）
- 字数/字符统计
- 深色模式适配
- 保持现有 RichEditor 接口不变（向后兼容）

### 不做

- Slash 命令菜单（第二步）
- Vue Component Nodes（第三步）
- Mermaid/KaTeX 实时预览（保持 Markdown 原文输入）

## 技术方案

### 依赖

```json
{
  "@tiptap/vue-3": "^2.x",
  "@tiptap/starter-kit": "^2.x",
  "@tiptap/extension-image": "^2.x",
  "@tiptap/extension-link": "^2.x",
  "@tiptap/extension-code-block-lowlight": "^2.x",
  "@tiptap/extension-placeholder": "^2.x",
  "tiptap-markdown": "^0.8.x",
  "lowlight": "^3.x"
}
```

### 组件结构

```
src/components/admin/
├── RichEditor.vue          # 重写：Tiptap 封装
├── EditorToolbar.vue       # 新增：Headless 工具栏
└── EditorBubbleMenu.vue    # 新增：选中文本悬浮菜单
```

### 数据流

```
AdminBlogEditorView
  ↓ editorDraft.content (Markdown string)
RichEditor
  ↓ Tiptap JSON → tiptap-markdown → Markdown
  ↑ Markdown → tiptap-markdown → Tiptap JSON
AdminBlogEditorView
  ↓ api.createPost/updatePost (Markdown)
```

### 接口兼容

RichEditor 保持现有接口不变：

```ts
interface Props {
  modelValue: string;      // Markdown 内容
  placeholder?: string;
}

interface Emits {
  'update:modelValue': [value: string];  // Markdown
  'update:markdown': [value: string];    // Markdown（别名）
}

// 暴露方法
defineExpose({
  getMarkdown: () => string,
  getHTML: () => string,
})
```

## 功能清单

### 基础编辑

| 功能 | Tiptap 扩展 | 备注 |
|------|-------------|------|
| 标题 (H1-H3) | StarterKit | - |
| 加粗 | StarterKit | - |
| 斜体 | StarterKit | - |
| 删除线 | StarterKit | - |
| 无序列表 | StarterKit | - |
| 有序列表 | StarterKit | - |
| 引用块 | StarterKit | - |
| 代码块 | CodeBlockLowlight | 语法高亮 |
| 行内代码 | StarterKit | - |
| 链接 | Link | - |
| 图片 | Image | 上传支持 |
| 水平分割线 | StarterKit | - |
| 撤销/重做 | StarterKit | - |

### Markdown 序列化

使用 `tiptap-markdown` 插件实现双向转换：

```ts
import { Markdown } from 'tiptap-markdown'

const editor = new Editor({
  extensions: [
    Markdown.configure({
      html: true,           // 允许 HTML 混用
      transformPastedText: true,
      transformCopiedText: true,
    }),
    // ...其他扩展
  ],
})

// 加载 Markdown
editor.commands.setContent(markdownContent)

// 导出 Markdown
const markdown = editor.storage.markdown.getMarkdown()
```

### 图片上传

复用现有 `/api/upload` 接口：

```ts
import { Image } from '@tiptap/extension-image'

const CustomImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      'data-filename': { default: null },
    }
  },
})

// 上传逻辑
async function uploadImage(file: File): Promise<string> {
  const formData = new FormData()
  formData.append('image', file)
  const response = await fetch('/api/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  })
  const data = await response.json()
  return data.url
}
```

### 工具栏

Headless 工具栏，使用 Vue 组件封装：

```vue
<!-- EditorToolbar.vue -->
<template>
  <div class="editor-toolbar">
    <button @click="editor.chain().focus().toggleBold().run()" :class="{ active: editor.isActive('bold') }">
      <AppIcon name="bold" :size="16" />
    </button>
    <!-- ...其他按钮 -->
  </div>
</template>
```

### 悬浮菜单

选中文本时显示的气泡菜单：

```vue
<!-- EditorBubbleMenu.vue -->
<template>
  <BubbleMenu :editor="editor">
    <button @click="editor.chain().focus().toggleBold().run()">加粗</button>
    <button @click="editor.chain().focus().toggleItalic().run()">斜体</button>
    <button @click="editor.chain().focus().toggleCode().run()">代码</button>
    <button @click="openLinkDialog">链接</button>
  </BubbleMenu>
</template>
```

## 样式适配

### 设计令牌

复用现有设计系统：

```css
.tiptap-editor {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
}

.tiptap-editor .ProseMirror {
  font-family: var(--font-family);
  font-size: var(--font-size-base);
  line-height: var(--line-height-relaxed);
  color: var(--color-text);
  padding: var(--spacing-xl);
  min-height: 500px;
}

.tiptap-editor .ProseMirror:focus {
  outline: none;
}

/* 标题 */
.tiptap-editor h1 { font-size: var(--font-size-3xl); }
.tiptap-editor h2 { font-size: var(--font-size-2xl); }
.tiptap-editor h3 { font-size: var(--font-size-xl); }

/* 代码块 */
.tiptap-editor pre {
  background: var(--color-surface-3);
  border-radius: var(--radius-md);
  padding: var(--spacing-lg);
  font-family: var(--font-family-mono);
  font-size: var(--font-size-sm);
  overflow-x: auto;
}

/* 引用块 */
.tiptap-editor blockquote {
  border-left: 4px solid var(--color-primary);
  padding-left: var(--spacing-lg);
  color: var(--color-text-secondary);
  font-style: italic;
}

/* 链接 */
.tiptap-editor a {
  color: var(--color-primary);
  text-decoration: underline;
  text-underline-offset: 2px;
}

/* 图片 */
.tiptap-editor img {
  max-width: 100%;
  height: auto;
  border-radius: var(--radius-md);
}
```

### 深色模式

```css
[data-theme="dark"] .tiptap-editor {
  background: var(--color-bg-secondary);
  border-color: var(--color-border-medium);
}

[data-theme="dark"] .tiptap-editor .ProseMirror {
  color: var(--color-text-primary);
}

[data-theme="dark"] .tiptap-editor pre {
  background: rgba(0, 0, 0, 0.3);
}
```

## 工具栏样式

```css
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
  width: 32px;
  height: 32px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.editor-toolbar button:hover {
  background: var(--color-surface-3);
  color: var(--color-primary);
}

.editor-toolbar button.active {
  background: rgba(var(--color-primary-rgb), 0.1);
  color: var(--color-primary);
}
```

## 悬浮菜单样式

```css
.bubble-menu {
  display: flex;
  gap: var(--spacing-xs);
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
  width: 32px;
  height: 32px;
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
```

## 字数统计

保持现有逻辑：

```ts
function updateCounts(markdown: string) {
  charCount.value = markdown.length
  const chineseChars = (markdown.match(/[\u4e00-\u9fff]/g) || []).length
  const englishWords = (markdown.replace(/[\u4e00-\u9fff]/g, ' ').match(/[a-zA-Z0-9]+/g) || []).length
  wordCount.value = chineseChars + englishWords
}
```

## 验证标准

1. 基本编辑功能：标题、加粗、斜体、列表、引用、代码块、链接、图片
2. Markdown 序列化：编辑 → Markdown → 编辑，内容无损
3. 图片上传：拖拽/粘贴图片，上传到 `/api/upload`，插入编辑器
4. 字数统计：中文字符 + 英文单词，实时更新
5. 深色模式：所有元素在深色主题下正常显示
6. 接口兼容：AdminBlogEditorView 无需修改，直接使用新版 RichEditor

## 迁移步骤

1. 安装 Tiptap 依赖
2. 创建 EditorToolbar.vue 和 EditorBubbleMenu.vue
3. 重写 RichEditor.vue
4. 测试基本编辑功能
5. 测试 Markdown 序列化
6. 测试图片上传
7. 测试深色模式
8. 移除 Vditor 依赖

## 后续扩展

第二步（Slash 命令）：
- 使用 `@tiptap/suggestion` 扩展
- 监听 `/` 键，弹出命令菜单
- 支持插入标题、列表、代码块、引用等

第三步（Vue Component Nodes）：
- 将代码块、Mermaid 图表、KaTeX 公式封装为 Vue 组件
- 注册为 Tiptap Node，实现所见即所得编辑
