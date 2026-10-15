<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, reactive, ref, watch, watchEffect } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { storeToRefs } from 'pinia';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import AutoComplete from 'primevue/autocomplete';
import ToggleSwitch from 'primevue/toggleswitch';
import Dialog from 'primevue/dialog';
import { useToast } from 'primevue/usetoast';
import { useAppStore } from '../../stores/app';
import { api } from '../../services/api';
import AppIcon from '../../components/common/AppIcon.vue';
import RichEditor from '../../components/admin/RichEditor.vue';
import { useDraft, type DraftData } from '../../composables/useDraft';
import type { BlogPostPayload } from '../../types/models';
import { useViewTransition } from '../../composables/useViewTransition';
import { useUnsavedChanges } from '../../composables/useUnsavedChanges';
import { useAdminEditorStore } from '../../stores/adminEditor';
import { cloneDraft, sameDraft } from '../../utils/adminDraft';

const route = useRoute();
const router = useRouter();
const { navigateWithTransition } = useViewTransition(router);
const toast = useToast();
const appStore = useAppStore();
const editorState = useAdminEditorStore();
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
// RouterView 按 path 重建编辑器；正在保存时离开页面，也仍对应原文章的草稿。
const draftKey = slug.value || '_new';
const { lastSaved, storageError, loadDraft, clearDraft, hasNewerDraft, debouncedSave, cancelPendingSave, flushPendingSave } = useDraft(
  () => draftKey,
);
const draftConfirmVisible = ref(false);
const pendingDraft = ref<DraftData | null>(null);
const saving = ref(false);
const ready = ref(false);
const loadError = ref('');
const saveConflict = ref(false);
const savedSnapshot = ref<BlogPostPayload | null>(null);
const dirty = computed(() => ready.value && savedSnapshot.value !== null && !sameDraft(editorDraft, savedSnapshot.value));
let loadGeneration = 0;
let disposed = false;
useUnsavedChanges(() => dirty.value || saving.value);

watchEffect(() => {
  editorState.$patch({ ready: ready.value && !draftConfirmVisible.value, newArticle: !isEditing.value, saving: saving.value, dirty: dirty.value, draftSavedAt: lastSaved.value?.getTime() ?? null, draftError: storageError.value });
});

// 标题、摘要、标签、封面和发布状态与正文同等保护，离开页面时立即落盘。
watch(editorDraft, () => {
  if (!ready.value || draftConfirmVisible.value) return;
  if (!dirty.value) { clearDraft(); return; }
  debouncedSave({ content: editorDraft.content, markdown: editorDraft.content, title: editorDraft.title, summary: editorDraft.summary,
    cover: editorDraft.cover, tags: editorDraft.tags, published: editorDraft.published });
}, { deep: true });

/** 内容变化时触发自动保存 */
function onContentChange(markdown: string) {
  editorDraft.content = markdown;
}

/** 恢复草稿 */
function restoreDraft() {
  if (pendingDraft.value) {
    Object.assign(editorDraft, {
      title: pendingDraft.value.title,
      summary: pendingDraft.value.summary,
      content: pendingDraft.value.content,
      cover: pendingDraft.value.cover ?? editorDraft.cover,
      tags: pendingDraft.value.tags ?? editorDraft.tags,
      published: pendingDraft.value.published ?? editorDraft.published,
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
  if (saving.value || !ready.value || draftConfirmVisible.value) return;
  if (!editorDraft.title.trim()) {
    toast.add({ severity: 'warn', summary: '提醒', detail: '请填写标题', life: 2800 });
    return;
  }
  saving.value = true;
  saveConflict.value = false;
  try {
    const payload = cloneDraft(editorDraft);
    const saved = isEditing.value ? await api.updatePost(slug.value!, payload) : await api.createPost(payload);
    // 写入已成功后直接接纳返回元数据，列表刷新失败不能被误报为保存失败。
    appStore.savePost(saved);
    clearDraft();
    cancelPendingSave();
    savedSnapshot.value = cloneDraft(editorDraft);
    toast.add({ severity: 'success', summary: '已保存', detail: '文章已更新', life: 3200 });
    if (!disposed) void navigateWithTransition({ name: 'AdminDashboard', query: { tab: 'blog' } });
  } catch (error: any) {
    saveConflict.value = error?.response?.data?.code === 'POST_REVISION_CONFLICT' || error?.response?.status === 428;
    flushPendingSave();
    console.error('[editor] save post failed', error);
    const detail = error?.response?.data?.message || '文章未保存，请检查网络后重试；当前编辑已保留。';
    toast.add({ severity: 'error', summary: '保存失败', detail, life: 5000 });
  } finally {
    saving.value = false;
  }
}

/** 取消编辑 */
async function reloadAfterConflict() {
  if (saving.value || !window.confirm('本机草稿会保留。载入最新版本后可选择恢复草稿，请核对并合并其他页面的修改。继续吗？')) return;
  saveConflict.value = false;
  await loadEditor();
}

function cancelEdit() {
  if (saving.value) return;
  flushPendingSave();
  void navigateWithTransition({ name: 'AdminDashboard', query: { tab: 'blog' } });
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

async function loadEditor() {
  flushPendingSave();
  const generation = ++loadGeneration;
  ready.value = false;
  loadError.value = '';
  draftConfirmVisible.value = false;
  pendingDraft.value = null;
  try {
    if (isEditing.value) {
      // 编辑已有文章：拉取正文
      const full = await api.fetchPost(slug.value!);
      if (disposed || generation !== loadGeneration) return;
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
    savedSnapshot.value = cloneDraft(editorDraft);
    ready.value = true;
  } catch (error: unknown) {
    if (disposed || generation !== loadGeneration) return;
    loadError.value = '文章载入失败，请重试。为避免覆盖原文，编辑和保存暂不可用。';
  }
}

void loadEditor();

onMounted(() => {
  document.addEventListener('keydown', handleKeydown);
  window.addEventListener('admin-topbar-save', handleTopbarSave);
  window.addEventListener('admin-topbar-cancel', handleTopbarCancel);
  if (!appStore.posts.length) void appStore.refreshPosts().catch(() => undefined);
});

onBeforeUnmount(() => {
  disposed = true;
  loadGeneration += 1;
  editorState.$reset();
  document.removeEventListener('keydown', handleKeydown);
  window.removeEventListener('admin-topbar-save', handleTopbarSave);
  window.removeEventListener('admin-topbar-cancel', handleTopbarCancel);
});
</script>

<template>
  <div class="blog-editor-page">
    <header class="blog-editor-page__header">
      <h1>{{ isEditing ? '编辑文章' : '新建文章' }}</h1>
    </header>

    <div v-if="loadError" class="editor-load-state" role="alert">
      <p>{{ loadError }}</p><Button label="重新载入" @click="loadEditor" />
    </div>
    <p v-else-if="!ready" class="editor-load-state" role="status">正在载入文章…</p>
    <main v-else class="blog-editor-page__body" :aria-busy="saving">
      <div v-if="saveConflict" class="editor-load-state" role="alert">
        <p>文章版本已变化，本次没有覆盖。当前编辑已保留，请载入最新版本并核对需要合并的修改。</p>
        <Button label="载入最新版本" :disabled="saving" @click="reloadAfterConflict" />
      </div>
      <div class="editor-form" :inert="saving">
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
            <ToggleSwitch v-model="editorDraft.published" />
          </label>
        </div>
        <label class="editor-form__content">
          <span class="field-label">
            <AppIcon name="file-text" :size="16" />
            正文内容
          </span>
          <RichEditor v-model="editorDraft.content" placeholder="开始创作精彩内容..." @update:markdown="onContentChange" />
          <p v-if="storageError" role="alert">{{ storageError }}</p>
          <div v-else-if="lastSaved" class="editor-autosave-status" role="status">
            <AppIcon name="save" :size="12" />
            <span>本机草稿保存于 {{ lastSaved.toLocaleTimeString() }}，尚未提交到网站</span>
          </div>
        </label>
      </div>
    </main>

    <!-- 草稿恢复确认对话框 -->
    <Dialog v-model:visible="draftConfirmVisible" modal header="发现未保存的草稿" :closable="false" :close-on-escape="false" :style="{ width: 'min(420px, calc(100vw - 32px))' }">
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
  padding: 82px var(--spacing-xl) var(--spacing-4xl);
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xl);
}

.blog-editor-page__header {
  display: flex;
  align-items: center;
  padding: 0;
  margin: 0;
}

.blog-editor-page__header h1 {
  flex: 1;
  margin: 0;
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text);
}

.editor-form {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xl);
}

.editor-form__meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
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
  min-width: 0;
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

.editor-form :deep(.p-autocomplete) { min-width: 0; width: 100%; }
.editor-form :deep(.p-autocomplete-input-multiple) { min-width: 0; min-height: 48px; flex: 1; flex-wrap: wrap; gap: 6px; padding: 8px 12px; border: 2px solid rgba(var(--color-primary-rgb), .15); border-radius: var(--radius-md) 0 0 var(--radius-md); background: var(--color-surface); }
.editor-form :deep(.p-autocomplete-input-multiple input) { min-width: 0; max-width: 100%; }
.editor-form :deep(.p-autocomplete-dropdown) { min-width: 40px; }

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
    padding: calc(64px + env(safe-area-inset-top, 0px)) var(--spacing-md) calc(var(--spacing-2xl) + env(safe-area-inset-bottom, 0px));
  }

  .blog-editor-page__header {
    flex-direction: column;
    align-items: flex-start;
  }

  .editor-form__meta {
    grid-template-columns: minmax(0, 1fr);
    padding: var(--spacing-lg);
  }
}
</style>
