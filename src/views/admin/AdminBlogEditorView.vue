<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { storeToRefs } from 'pinia';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import AutoComplete from 'primevue/autocomplete';
import InputSwitch from 'primevue/inputswitch';
import Dialog from 'primevue/dialog';
import { useToast } from 'primevue/usetoast';
import { useAppStore } from '../../stores/app';
import { api } from '../../services/api';
import AppIcon from '../../components/common/AppIcon.vue';
import RichEditor from '../../components/admin/RichEditor.vue';
import { useDraft, type DraftData } from '../../composables/useDraft';
import type { BlogPostPayload } from '../../types/models';

const route = useRoute();
const router = useRouter();
const toast = useToast();
const appStore = useAppStore();
const { posts } = storeToRefs(appStore);

const slug = computed(() => route.params.slug as string | undefined);
const isEditing = computed(() => Boolean(slug.value));

const editorDraft = reactive<BlogPostPayload>({
  slug: '',
  title: '',
  summary: '',
  tags: [],
  cover: '',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  published: true,
  content: '',
});

// 标签自动补全
const allTags = computed(() => {
  const tagSet = new Set<string>();
  for (const post of posts.value) {
    for (const tag of post.tags) {
      tagSet.add(tag);
    }
  }
  return [...tagSet].sort();
});
const filteredTags = ref<string[]>([]);

function searchTags(event: { query: string }) {
  const query = event.query.toLowerCase();
  filteredTags.value = query
    ? allTags.value.filter((t) => t.toLowerCase().includes(query))
    : [...allTags.value];
}

/** 处理标签输入回车事件 - 手动添加新标签 */
function onTagEnter(event: KeyboardEvent) {
  const input = event.target as HTMLInputElement;
  const value = input.value.trim();
  if (value && !editorDraft.tags.includes(value)) {
    editorDraft.tags.push(value);
    input.value = '';
    event.preventDefault();
  }
}

// 自动保存草稿
const { lastSaved, loadDraft, clearDraft, hasNewerDraft, debouncedSave, cancelPendingSave } = useDraft(
  () => editorDraft.slug || '_new',
);
const draftConfirmVisible = ref(false);
const pendingDraft = ref<DraftData | null>(null);
const saving = ref(false);

/** 内容变化时触发自动保存 */
function onContentChange(markdown: string) {
  editorDraft.content = markdown;
  debouncedSave({
    content: markdown,
    markdown,
    title: editorDraft.title,
    summary: editorDraft.summary,
  });
}

/** 恢复草稿 */
function restoreDraft() {
  if (pendingDraft.value) {
    Object.assign(editorDraft, {
      title: pendingDraft.value.title || editorDraft.title,
      summary: pendingDraft.value.summary || editorDraft.summary,
      content: pendingDraft.value.content || editorDraft.content,
    });
  }
  pendingDraft.value = null;
  draftConfirmVisible.value = false;
}

/** 丢弃草稿 */
function discardDraft() {
  clearDraft();
  pendingDraft.value = null;
  draftConfirmVisible.value = false;
}

/** 保存文章 */
async function savePost() {
  if (!editorDraft.title.trim()) {
    toast.add({ severity: 'warn', summary: '提醒', detail: '请填写标题', life: 2800 });
    return;
  }
  saving.value = true;
  try {
    if (isEditing.value) {
      editorDraft.updatedAt = new Date().toISOString();
      await api.updatePost(editorDraft.slug, { ...editorDraft });
    } else {
      await api.createPost(JSON.parse(JSON.stringify(editorDraft)));
    }
    await appStore.refreshPosts();
    clearDraft();
    cancelPendingSave();
    toast.add({ severity: 'success', summary: '已保存', detail: '文章已更新', life: 3200 });
    router.push({ name: 'AdminDashboard' });
  } catch (error: any) {
    console.error('[editor] save post failed', error);
    const detail = error?.response?.data?.message || error?.message || '请检查后端服务是否启动（npm run dev:full）';
    toast.add({ severity: 'error', summary: '保存失败', detail, life: 5000 });
  } finally {
    saving.value = false;
  }
}

/** 取消编辑 */
function cancelEdit() {
  cancelPendingSave();
  clearDraft();
  router.push({ name: 'AdminDashboard' });
}

/** Ctrl+S 快捷键保存 */
function handleKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    e.preventDefault();
    savePost();
  }
}

function handleTopbarSave() {
  void savePost();
}

function handleTopbarCancel() {
  cancelEdit();
}

onMounted(async () => {
  document.addEventListener('keydown', handleKeydown);
  window.addEventListener('admin-topbar-save', handleTopbarSave);
  window.addEventListener('admin-topbar-cancel', handleTopbarCancel);
  if (!appStore.posts.length) {
    await appStore.refreshPosts();
  }

  if (isEditing.value) {
    // 编辑已有文章：拉取正文
    const full = await api.fetchPost(slug.value!);
    Object.assign(editorDraft, full);
    // 检查是否有比服务端更新的草稿
    if (hasNewerDraft(full.updatedAt)) {
      pendingDraft.value = loadDraft();
      if (pendingDraft.value) {
        draftConfirmVisible.value = true;
      }
    }
  } else {
    // 新建文章：检查是否有未保存的草稿
    Object.assign(editorDraft, {
      slug: '',
      title: '',
      summary: '',
      tags: [],
      cover: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      published: true,
      content: '# 新文章\n\n在此处书写内容。',
    });
    const draft = loadDraft();
    if (draft && draft.savedAt) {
      pendingDraft.value = draft;
      draftConfirmVisible.value = true;
    }
  }
});

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeydown);
  window.removeEventListener('admin-topbar-save', handleTopbarSave);
  window.removeEventListener('admin-topbar-cancel', handleTopbarCancel);
});
</script>

<template>
  <div class="blog-editor-page">
    <header class="blog-editor-page__header">
      <Button text @click="cancelEdit">
        <template #icon>
          <AppIcon name="arrow-left" :size="16" />
        </template>
        <span>返回管理后台</span>
      </Button>
      <h1>{{ isEditing ? '编辑文章' : '新建文章' }}</h1>
      <div class="blog-editor-page__actions">
        <Button label="取消" outlined @click="cancelEdit" />
        <Button label="保存文章" severity="success" :loading="saving" @click="savePost">
          <template #icon>
            <AppIcon name="save" :size="16" />
          </template>
        </Button>
      </div>
    </header>

    <main class="blog-editor-page__body">
      <div class="editor-form">
        <div class="editor-form__meta">
          <label class="form-field full-width">
            <span class="field-label">
              <AppIcon name="heading" :size="16" />
              标题
            </span>
            <InputText v-model="editorDraft.title" placeholder="输入文章标题" />
          </label>
          <label class="form-field full-width">
            <span class="field-label">
              <AppIcon name="align-left" :size="16" />
              摘要
            </span>
            <Textarea v-model="editorDraft.summary" auto-resize rows="2" placeholder="简短介绍文章内容" />
          </label>
          <label class="form-field">
            <span class="field-label">
              <AppIcon name="image" :size="16" />
              封面图
            </span>
            <InputText v-model="editorDraft.cover" placeholder="图片 URL" />
          </label>
          <div class="form-field">
            <span class="field-label">
              <AppIcon name="tags" :size="16" />
              标签（回车添加新标签，下拉选择已有标签）
            </span>
            <AutoComplete
              v-model="editorDraft.tags"
              :suggestions="filteredTags"
              multiple
              dropdown
              :force-selection="false"
              :typeahead="true"
              placeholder="输入标签后按回车"
              @complete="searchTags"
              @keydown.enter="onTagEnter"
            />
          </div>
          <label class="form-field switch-field">
            <span class="field-label">
              <AppIcon name="eye" :size="16" />
              发布状态
            </span>
            <InputSwitch v-model="editorDraft.published" />
          </label>
        </div>
        <label class="editor-form__content">
          <span class="field-label">
            <AppIcon name="file-text" :size="16" />
            正文内容
          </span>
          <RichEditor v-model="editorDraft.content" placeholder="开始创作精彩内容..." @update:markdown="onContentChange" />
          <div v-if="lastSaved" class="editor-autosave-status">
            <AppIcon name="save" :size="12" />
            <span>已自动保存 {{ lastSaved.toLocaleTimeString() }}</span>
          </div>
        </label>
      </div>
    </main>

    <!-- 草稿恢复确认对话框 -->
    <Dialog v-model:visible="draftConfirmVisible" modal header="发现未保存的草稿" :style="{ width: '420px' }">
      <p>发现上次未保存的草稿（保存于 {{ pendingDraft ? new Date(pendingDraft.savedAt).toLocaleString() : '' }}），是否恢复？</p>
      <template #footer>
        <Button label="丢弃" severity="danger" text @click="discardDraft" />
        <Button label="恢复草稿" severity="success" @click="restoreDraft" />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.blog-editor-page {
  max-width: 1100px;
  margin: 0 auto;
  padding: var(--spacing-xl) var(--spacing-xl) var(--spacing-4xl);
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xl);
}

.blog-editor-page__header {
  position: sticky;
  top: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  gap: var(--spacing-lg);
  flex-wrap: wrap;
  padding: var(--spacing-md) var(--spacing-xl);
  margin: calc(-1 * var(--spacing-xl)) calc(-1 * var(--spacing-xl)) 0;
  background: var(--color-bg-overlay);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--color-border);
}

.blog-editor-page__header h1 {
  flex: 1;
  margin: 0;
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text);
}

.blog-editor-page__actions {
  display: flex;
  gap: var(--spacing-md);
}

.editor-form {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xl);
}

.editor-form__meta {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacing-lg);
  padding: var(--spacing-xl);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.editor-form__meta .full-width {
  grid-column: 1 / -1;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
}

.field-label {
  display: flex;
  align-items: center;
  gap: var(--spacing-xs);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-secondary);
}

.switch-field {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
}

.editor-form__content {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
}

.editor-autosave-status {
  display: flex;
  align-items: center;
  gap: var(--spacing-xs);
  font-size: var(--font-size-xs);
  color: var(--color-text-tertiary);
  padding: var(--spacing-xs) var(--spacing-md);
  background: rgba(var(--color-primary-rgb), 0.06);
  border-radius: var(--radius-full);
  width: fit-content;
  transition: all 0.3s var(--ease-standard);
}

.editor-autosave-status::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-primary);
  opacity: 0.6;
  flex-shrink: 0;
}

/* PrimeVue 组件样式覆盖 */
.editor-form :deep(.p-inputtext),
.editor-form :deep(.p-textarea) {
  background: var(--color-surface);
  border: 2px solid rgba(var(--color-primary-rgb), 0.15);
  border-radius: var(--radius-md);
  color: var(--color-text);
  padding: var(--spacing-md) var(--spacing-lg);
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  font-size: var(--font-size-base);
}

.editor-form :deep(.p-inputtext:hover),
.editor-form :deep(.p-textarea:hover) {
  border-color: rgba(var(--color-primary-rgb), 0.3);
}

.editor-form :deep(.p-inputtext:focus),
.editor-form :deep(.p-textarea:focus) {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px rgba(var(--color-primary-rgb), 0.1);
}

/* 深色主题适配 */
.dark-theme .blog-editor-page__header {
  background: rgba(30, 35, 45, 0.85);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom-color: rgba(255, 255, 255, 0.1);
}

.dark-theme .editor-form__meta {
  background: rgba(30, 35, 45, 0.6);
}

.dark-theme .editor-form :deep(.p-inputtext),
.dark-theme .editor-form :deep(.p-textarea) {
  background: rgba(20, 25, 30, 0.6);
  border-color: rgba(255, 255, 255, 0.1);
}

@media (max-width: 768px) {
  .blog-editor-page {
    padding: var(--spacing-lg) var(--spacing-md) var(--spacing-2xl);
  }

  .blog-editor-page__header {
    flex-direction: column;
    align-items: flex-start;
  }

  .blog-editor-page__actions {
    width: 100%;
    justify-content: flex-end;
  }

  .editor-form__meta {
    grid-template-columns: 1fr;
  }
}
</style>
