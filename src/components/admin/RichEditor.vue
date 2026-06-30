<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount } from 'vue';
import 'vditor/dist/index.css';
import { getAdminToken } from '../../services/adminToken';

interface Props {
  modelValue: string;
  placeholder?: string;
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: '开始创作...',
});

const emit = defineEmits<{
  'update:modelValue': [value: string];
  'update:markdown': [value: string];
}>();

const editorRef = ref<HTMLDivElement>();
const wordCount = ref(0);
const charCount = ref(0);
let vditor: any = null; // Vditor 实例（any 因为动态 import 无静态类型）
let isInternalChange = false;

/** 计算字数和字符数 */
function updateCounts(md: string) {
  charCount.value = md.length;
  // 中文字符按字计算，英文按空格分词
  const chineseChars = (md.match(/[\u4e00-\u9fff]/g) || []).length;
  const englishWords = (md.replace(/[\u4e00-\u9fff]/g, ' ').match(/[a-zA-Z0-9]+/g) || []).length;
  wordCount.value = chineseChars + englishWords;
}

// 动态加载 Vditor（~500KB 按需加载）
async function initVditor() {
  const Vditor = (await import('vditor')).default;
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? '/api';
  const token = getAdminToken();

  vditor = new Vditor(editorRef.value!, {
    mode: 'sv',
    // 浅色主题下 Vditor 渲染正常，此处始终用 classic（路由守卫已强制 admin 浅色）
    theme: 'classic',
    placeholder: props.placeholder,
    minHeight: 500,
    width: '100%',
    toolbar: [
      'headings',
      'bold',
      'italic',
      'strike',
      '|',
      'line',
      'quote',
      'list',
      'ordered-list',
      'check',
      '|',
      'code',
      'inline-code',
      'table',
      '|',
      'link',
      'upload',
      '|',
      'undo',
      'redo',
      '|',
      'edit-mode',
      'fullscreen',
      'preview',
      'outline',
      '|',
      {
        name: 'mermaid',
        tipPosition: 's',
        tip: 'Mermaid 图表',
        icon: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M1 3.5A1.5 1.5 0 0 1 2.5 2h11A1.5 1.5 0 0 1 15 3.5v9a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 1 12.5v-9zM2.5 3a.5.5 0 0 0-.5.5v9a.5.5 0 0 0 .5.5h11a.5.5 0 0 0 .5-.5v-9a.5.5 0 0 0-.5-.5h-11z"/><path d="M5 6h6v1H5V6zm0 2h4v1H5V8z"/></svg>',
        click: () => {
          const selection = vditor?.getSelection();
          if (selection) {
            vditor?.insertValue('```mermaid\ngraph LR\n    A-->B\n```');
          } else {
            vditor?.insertValue('\n```mermaid\ngraph LR\n    A-->B\n```\n');
          }
        },
      },
      {
        name: 'katex',
        tipPosition: 's',
        tip: '数学公式',
        icon: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M6 1h1v1H6V1zm0 2h1v1H6V3zm0 2h1v1H6V5zm0 2h1v1H6V7zm-3 4h1v1H3v-1zm3 0h1v1H6v-1zm3 0h1v1H9v-1zm3 0h1v1h-1v-1z"/><path d="M2 0a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V2a2 2 0 0 0-2-2H2zm12 1a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1h12z"/></svg>',
        click: () => {
          vditor?.insertValue('$$\n\\begin{pmatrix}\n  a & b \\\\\n  c & d\n\\end{pmatrix}\n$$');
        },
      },
    ],
    // 工具栏始终固定在顶部（sticky）
    toolbarConfig: {
      pin: true,
    },
    // 禁用大纲默认显示
    outline: {
      enable: false,
      position: 'right',
    },
    upload: {
      url: `${apiBaseUrl}/upload`,
      fieldName: 'image',
      max: 10 * 1024 * 1024,
      accept: 'image/*',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      format: (_files: File[], responseText: string) => {
        const resp = JSON.parse(responseText);
        if (resp.url) {
          return JSON.stringify({
            msg: '',
            code: 0,
            data: {
              errFiles: [],
              succMap: { image: resp.url },
            },
          });
        }
        return JSON.stringify({ msg: '上传失败', code: -1, data: { errFiles: ['image'], succMap: {} } });
      },
      error: (msg: string) => {
        console.error('[vditor] upload error:', msg);
      },
    },
    cache: { enable: false },
    input: (md: string) => {
      isInternalChange = true;
      // 统一使用 Markdown：v-model 和 @update:markdown 都 emit Markdown
      // 存储用 Markdown，渲染由 BlogDetailView 的 markdown-it 管线负责
      emit('update:modelValue', md);
      emit('update:markdown', md);
      updateCounts(md);
      isInternalChange = false;
    },
    after: () => {
      // Vditor 初始化完成后，如果 modelValue 已设置（父组件异步加载了内容），
      // 将其加载到编辑器中
      if (props.modelValue) {
        vditor?.setValue(props.modelValue);
        updateCounts(props.modelValue);
      }
    },
  });
}

// 监听外部变化（异步加载文章 content 后触发）
watch(() => props.modelValue, (newVal) => {
  if (!vditor || isInternalChange) return;
  // Markdown 对 Markdown 比较，避免 HTML/Markdown 类型不匹配
  const currentMd = vditor.getValue();
  if (newVal && newVal !== currentMd) {
    vditor.setValue(newVal);
  }
});

// 监听深色主题变化
const themeObserver = new MutationObserver(() => {
  if (vditor) {
    const isDark = document.documentElement.classList.contains('dark-theme');
    vditor.setTheme(isDark ? 'dark' : 'classic');
  }
});

onMounted(() => {
  initVditor();
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
});

onBeforeUnmount(() => {
  themeObserver.disconnect();
  vditor?.destroy();
  vditor = null;
});

// 暴露方法供父组件调用
defineExpose({
  getMarkdown: () => vditor?.getValue() ?? '',
  getHTML: () => vditor?.getHTML() ?? '',
});
</script>

<template>
  <div class="rich-editor">
    <div ref="editorRef" class="rich-editor__vditor" />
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
.rich-editor {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--color-surface);
}

.rich-editor__vditor {
  min-height: 500px;
  position: relative;
  flex: 1;
}

/* Vditor 主题适配 */
.rich-editor .vditor {
  border: none !important;
  border-radius: 0 !important;
  position: relative;
}

/* 工具栏 - sticky 固定在顶部，始终可见 */
.rich-editor .vditor-toolbar {
  background: var(--color-surface-2) !important;
  border-bottom: 1px solid var(--color-border) !important;
  border-radius: 0 !important;
  padding: var(--spacing-sm) var(--spacing-md) !important;
  position: sticky !important;
  top: 0 !important;
  z-index: 10 !important;
  width: 100% !important;
  box-shadow: var(--shadow-sm) !important;
}

.rich-editor .vditor-toolbar__item button {
  color: var(--color-text-secondary) !important;
}

.rich-editor .vditor-toolbar__item:hover button {
  color: var(--color-primary) !important;
}

/* 移除工具栏按钮的激活高亮状态 */
.rich-editor .vditor-toolbar__item button.vditor-toolbar__item--current {
  color: var(--color-text-secondary) !important;
  background: transparent !important;
  box-shadow: none !important;
}

.rich-editor .vditor-content {
  background: var(--color-surface) !important;
}

.rich-editor .vditor-ir,
.rich-editor .vditor-sv,
.rich-editor .vditor-wysiwyg {
  color: var(--color-text) !important;
  font-family: var(--font-family) !important;
  font-size: var(--font-size-base) !important;
  line-height: var(--line-height-relaxed) !important;
  padding: var(--spacing-xl) !important;
}

.rich-editor .vditor-preview {
  background: var(--color-surface) !important;
}

.rich-editor .vditor-preview__preview {
  padding: var(--spacing-xl) !important;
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

/* 深色主题适配 */
.dark-theme .rich-editor .vditor-toolbar {
  background: rgba(30, 35, 45, 0.95) !important;
  border-color: rgba(255, 255, 255, 0.15) !important;
}

.rich-editor .vditor-content {
  background: var(--color-surface) !important;
}

.dark-theme .rich-editor .vditor-ir,
.dark-theme .rich-editor .vditor-sv,
.dark-theme .rich-editor .vditor-wysiwyg {
  color: var(--color-text) !important;
}

.dark-theme .rich-editor__statusbar {
  background: rgba(30, 35, 45, 0.6);
  border-color: rgba(255, 255, 255, 0.1);
  color: rgba(255, 255, 255, 0.5);
}
</style>
