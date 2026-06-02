<script setup lang="ts">
import { ref, watch, onMounted } from 'vue';
import { QuillEditor } from '@vueup/vue-quill';
import type Quill from 'quill';
import '@vueup/vue-quill/dist/vue-quill.snow.css';
import axios from 'axios';
import { getAdminToken } from '../../services/adminToken';

interface Props {
  modelValue: string;
}

interface Emits {
  (e: 'update:modelValue', value: string): void;
}

const props = defineProps<Props>();
const emit = defineEmits<Emits>();

const content = ref(props.modelValue);
const editorRef = ref<InstanceType<typeof QuillEditor>>();
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? '/api';

// 监听外部变化
watch(() => props.modelValue, (newVal) => {
  if (newVal !== content.value) {
    content.value = newVal;
  }
});

// 监听内部变化
watch(content, (newVal) => {
  emit('update:modelValue', newVal);
});

// 自定义图片上传处理器
function imageHandler(this: Quill) {
  const input = document.createElement('input');
  input.setAttribute('type', 'file');
  input.setAttribute('accept', 'image/*');
  input.click();

  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;

    // 验证文件大小（10MB）
    if (file.size > 10 * 1024 * 1024) {
      alert('图片大小不能超过 10MB');
      return;
    }

    // 验证文件类型
    if (!file.type.startsWith('image/')) {
      alert('只能上传图片文件');
      return;
    }

    try {
      // 显示上传进度
      const range = this.getSelection(true);
      this.insertText(range.index, '上传中...');
      
      // 构建表单数据
      const formData = new FormData();
      formData.append('image', file);

      // 获取token
      const token = getAdminToken();
      
      // 上传图片
      const response = await axios.post(`${apiBaseUrl}/upload`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          'Authorization': `Bearer ${token}`,
        },
      });

      // 删除"上传中..."文本
      this.deleteText(range.index, 10);
      
      // 插入图片
      const imageUrl = response.data.url;
      this.insertEmbed(range.index, 'image', imageUrl);
      
      // 移动光标到图片后
      this.setSelection(range.index + 1);
    } catch (error: any) {
      console.error('图片上传失败:', error);
      const range = this.getSelection(true);
      this.deleteText(range.index, 10);
      
      const errorMsg = error?.response?.data?.message || '图片上传失败';
      alert(errorMsg);
    }
  };
}

// 在组件挂载后注册自定义图片处理器
onMounted(() => {
  if (editorRef.value) {
    const quill = editorRef.value.getQuill();
    const toolbar = quill.getModule('toolbar') as any;
    if (toolbar && toolbar.addHandler) {
      toolbar.addHandler('image', imageHandler);
    }
  }
});

// Quill工具栏配置
const toolbarOptions = [
  [{ 'header': [1, 2, 3, 4, 5, 6, false] }],
  [{ 'font': [] }],
  [{ 'size': ['small', false, 'large', 'huge'] }],
  
  ['bold', 'italic', 'underline', 'strike'],
  [{ 'color': [] }, { 'background': [] }],
  [{ 'script': 'sub'}, { 'script': 'super' }],
  
  ['blockquote', 'code-block'],
  [{ 'list': 'ordered'}, { 'list': 'bullet' }],
  [{ 'indent': '-1'}, { 'indent': '+1' }],
  [{ 'align': [] }],
  
  ['link', 'image', 'video'],
  ['clean']
];

const editorOptions = {
  modules: {
    toolbar: toolbarOptions,
  },
  placeholder: '开始创作...',
  theme: 'snow',
};
</script>

<template>
  <div class="rich-editor">
    <QuillEditor
      ref="editorRef"
      v-model:content="content"
      :options="editorOptions"
      content-type="html"
      class="rich-editor__quill"
    />
  </div>
</template>

<style>
.rich-editor {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--color-surface);
}

.rich-editor__quill {
  min-height: 400px;
}

.rich-editor .ql-toolbar {
  background: var(--color-surface-2);
  border: none;
  border-bottom: 1px solid var(--color-border);
  padding: var(--spacing-md);
}

.rich-editor .ql-container {
  border: none;
  font-size: var(--font-size-base);
  font-family: var(--font-family);
}

.rich-editor .ql-editor {
  min-height: 400px;
  padding: var(--spacing-xl);
  line-height: var(--line-height-relaxed);
}

.rich-editor .ql-editor.ql-blank::before {
  color: var(--color-text-tertiary);
  font-style: normal;
}

/* 深色主题适配 */
.dark-theme .rich-editor .ql-toolbar {
  background: rgba(30, 35, 45, 0.8);
  border-bottom-color: rgba(255, 255, 255, 0.1);
}

.dark-theme .rich-editor .ql-stroke {
  stroke: var(--color-text-secondary);
}

.dark-theme .rich-editor .ql-fill {
  fill: var(--color-text-secondary);
}

.dark-theme .rich-editor .ql-picker-label {
  color: var(--color-text-secondary);
}

.dark-theme .rich-editor .ql-editor {
  color: var(--color-text);
  background: rgba(20, 25, 30, 0.6);
}
</style>
