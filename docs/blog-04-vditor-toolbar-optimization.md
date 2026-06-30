# Markdown 编辑器工具栏优化：从浮动隐藏到 Sticky 始终可见

> 一个 Vditor 编辑器工具栏的 UX 优化实践，包含字数统计、Ctrl+S 快捷键、sticky header 等改进。

## 问题

项目使用 Vditor 作为 Markdown 编辑器，原来的工具栏设计有问题：

1. **工具栏浮动隐藏**——默认 `opacity: 0; visibility: hidden`，只有 focus 才显示。写文章时工具栏时隐时现，体验差
2. **playtime 永远为 0**——后端注释写了「需额外接口」但从未实现
3. **无加载态**——首次加载前默认显示 Offline，数据到达后跳变
4. **包含 devtools 按钮**——生产环境不需要
5. **Header 不固定**——滚动后保存按钮不可见
6. **无字数统计**——写作时缺少反馈
7. **无快捷键**——Ctrl+S 不能保存

## 优化方案

### 1. 工具栏改为 Sticky

从浮动隐藏改为始终可见：

```javascript
// Vditor 配置
toolbarConfig: {
  pin: true,  // 原来是 false
},
```

```css
/* 原来是 absolute 定位 + opacity 切换 */
.rich-editor .vditor-toolbar {
  position: sticky !important;
  top: 0 !important;
  z-index: 10 !important;
  /* 移除了 opacity/visibility/transform 的隐藏逻辑 */
}
```

**效果**：工具栏始终固定在编辑器顶部，滚动时也不会消失。

### 2. 移除 devtools 按钮

工具栏配置中移除 `devtools`，保留核心功能按钮：

```javascript
toolbar: [
  'headings', 'bold', 'italic', 'strike', '|',
  'line', 'quote', 'list', 'ordered-list', 'check', '|',
  'code', 'inline-code', 'table', '|',
  'link', 'upload', '|',
  'undo', 'redo', '|',
  'edit-mode', 'fullscreen', 'preview', 'outline', '|',
  // 移除了 'devtools'
  { name: 'mermaid', ... },
  { name: 'katex', ... },
],
```

### 3. 增大编辑区高度

```javascript
minHeight: 500,  // 原来是 400
```

### 4. 字数统计状态栏

在编辑器底部添加状态栏，实时显示字数和字符数：

```vue
<template>
  <div class="rich-editor">
    <div ref="editorRef" class="rich-editor__vditor" />
    <div class="rich-editor__statusbar">
      <span>{{ wordCount }} 字</span>
      <span class="separator">·</span>
      <span>{{ charCount }} 字符</span>
      <span class="separator">·</span>
      <span>Markdown</span>
    </div>
  </div>
</template>
```

```javascript
function updateCounts(md: string) {
  charCount.value = md.length;
  // 中文字符按字计算，英文按空格分词
  const chineseChars = (md.match(/[\u4e00-\u9fff]/g) || []).length;
  const englishWords = (md.replace(/[\u4e00-\u9fff]/g, ' ').match(/[a-zA-Z0-9]+/g) || []).length;
  wordCount.value = chineseChars + englishWords;
}
```

**中英文混合计数**：中文字符逐字计算，英文按空格分词，比单纯统计字符数更准确。

### 5. Header 改为 Sticky + 玻璃拟态

编辑器页面的 Header 改为 sticky 固定，滚动时保存按钮始终可见：

```css
.blog-editor-page__header {
  position: sticky;
  top: 0;
  z-index: 50;
  padding: var(--spacing-md) var(--spacing-xl);
  background: var(--color-bg-overlay);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--color-border);
}
```

### 6. Ctrl+S 快捷键保存

```javascript
function handleKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    e.preventDefault();
    savePost();
  }
}

onMounted(() => {
  document.addEventListener('keydown', handleKeydown);
});

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeydown);
});
```

### 7. 自动保存状态优化

从几乎不可见的 `opacity: 0.7` 改为药丸样式 + 圆点指示器：

```css
.editor-autosave-status {
  padding: var(--spacing-xs) var(--spacing-md);
  background: rgba(var(--color-primary-rgb), 0.06);
  border-radius: var(--radius-full);
}

.editor-autosave-status::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-primary);
  opacity: 0.6;
}
```

## 自动保存机制（useDraft）

编辑器有独立的自动保存 composable，使用 localStorage + 15 秒 debounce：

```typescript
export function useDraft(slug: () => string) {
  const lastSaved = ref<Date | null>(null);
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  function getStorageKey(): string {
    return `draft:${slug() || '_new'}`;
  }

  function debouncedSave(data: Omit<DraftData, 'savedAt'>) {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => saveDraft(data), 15_000);
  }

  // 检查草稿是否比服务端版本更新
  function hasNewerDraft(serverUpdatedAt?: string): boolean {
    const draft = loadDraft();
    if (!draft) return false;
    if (!serverUpdatedAt) return true;
    return draft.savedAt > new Date(serverUpdatedAt).getTime();
  }
}
```

**草稿恢复流程**：
1. 打开编辑器时检查 localStorage 是否有草稿
2. 如果草稿比服务端版本新，弹出恢复确认对话框
3. 用户选择恢复或丢弃
4. 保存成功后自动清理草稿

## Vditor 主题适配

Vditor 有自己的深色模式，但渲染有问题。解决方案是路由守卫强制浅色：

```javascript
// 进入 admin 路由前
document.documentElement.removeAttribute('data-theme');
document.documentElement.classList.remove('dark-theme');
// 离开时恢复用户主题偏好
```

Vditor 组件内部用 `MutationObserver` 监听 `<html>` 的 class 变化，自动切换主题：

```javascript
const themeObserver = new MutationObserver(() => {
  if (vditor) {
    const isDark = document.documentElement.classList.contains('dark-theme');
    vditor.setTheme(isDark ? 'dark' : 'classic');
  }
});
```

## 总结

编辑器 UX 优化的核心原则：

1. **工具栏始终可见**——Sticky > 浮动隐藏，写文章时工具栏不该和用户捉迷藏
2. **实时反馈**——字数统计、自动保存状态、保存按钮始终可达
3. **快捷键支持**——Ctrl+S 是肌肉记忆，不能没有
4. **中英文混合字数统计**——不能简单用 `string.length`，要区分中文字符和英文单词
5. **草稿恢复**——localStorage + debounce + 恢复确认，防丢稿三件套
