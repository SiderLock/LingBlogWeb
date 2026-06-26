<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount } from 'vue';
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
let vditor: any = null; // Vditor 实例（any 因为动态 import 无静态类型）
let isInternalChange = false;

// 动态加载 Vditor（~500KB 按需加载）
async function initVditor() {
  const Vditor = (await import('vditor')).default;
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? '/api';
  const token = getAdminToken();

  vditor = new Vditor(editorRef.value!, {
    mode: 'sv',
    theme: document.documentElement.classList.contains('dark-theme') ? 'dark' : 'classic',
    placeholder: props.placeholder,
    minHeight: 400,
    width: '100%',
    toolbar: [
      'emoji',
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
      'devtools',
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
      emit('update:modelValue', vditor?.getHTML() ?? '');
      emit('update:markdown', md);
      isInternalChange = false;
    },
    after: () => {
      // 初始化完成后，如果有初始值则设置
      if (props.modelValue) {
        // Vditor 不直接支持 HTML 输入，用 setValue 设置 Markdown
        // 但如果传入的是 HTML，先用 html2md 转换
        // 实际上对于首次打开编辑已有文章，content 应该是空的
        // 因为 AdminBlogView 会异步加载 content
      }
    },
  });
}

// 监听外部变化（AdminBlogView 异步加载 content 后触发）
watch(() => props.modelValue, (newVal) => {
  if (!vditor || isInternalChange) return;
  // 如果外部设置了内容（比如编辑已有文章加载完成），更新编辑器
  const currentHtml = vditor.getHTML();
  if (newVal && newVal !== currentHtml) {
    // Vditor 接受 Markdown，不接受 HTML
    // 但对于编辑已有文章，content 就是 Markdown 存储的内容
    // 我们需要把 Markdown 设置进去
    // 此时 newVal 实际上是文章的 content 字段（Markdown）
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
  min-height: 400px;
}

/* Vditor 主题适配 */
.rich-editor .vditor {
  border: none !important;
  border-radius: 0 !important;
}

.rich-editor .vditor-toolbar {
  background: var(--color-surface-2) !important;
  border-bottom: 1px solid var(--color-border) !important;
  padding: var(--spacing-sm) var(--spacing-md) !important;
}

.rich-editor .vditor-toolbar__item button {
  color: var(--color-text-secondary) !important;
}

.rich-editor .vditor-toolbar__item:hover button {
  color: var(--color-primary) !important;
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

/* 深色主题适配 */
.dark-theme .rich-editor .vditor-toolbar {
  background: rgba(30, 35, 45, 0.8) !important;
  border-bottom-color: rgba(255, 255, 255, 0.1) !important;
}

.dark-theme .rich-editor .vditor-content {
  background: rgba(20, 25, 30, 0.6) !important;
}

.dark-theme .rich-editor .vditor-ir,
.dark-theme .rich-editor .vditor-sv,
.dark-theme .rich-editor .vditor-wysiwyg {
  color: var(--color-text) !important;
}
</style>
