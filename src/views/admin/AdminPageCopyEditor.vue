<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import Button from 'primevue/button';
import Textarea from 'primevue/textarea';
import { useToast } from 'primevue/usetoast';
import AppIcon from '../../components/common/AppIcon.vue';
import { useAppStore } from '../../stores/app';
import { mergePageCopyGroup, PAGE_COPY_GROUPS, type PageCopyGroupId } from '../../utils/adminWorkspace';
import { mergePageCopy, validatePageCopy } from '../../utils/pageCopy';
import type { PageCopyConfig } from '../../types/models';
import { cloneDraft, reconcileDraft, sameDraft } from '../../utils/adminDraft';
import { useUnsavedChanges } from '../../composables/useUnsavedChanges';

type CopyDraft = Record<PageCopyGroupId, Record<string, string>>;
type CopyErrors = Record<PageCopyGroupId, Record<string, string>>;
type CopyStatus = Record<PageCopyGroupId, 'idle' | 'saving' | 'saved'>;

const appStore = useAppStore();
const toast = useToast();
const draft = reactive<CopyDraft>({
  about: {},
  blog: {},
  friends: {},
  chronicle: {},
});
const errors = reactive<CopyErrors>({
  about: {},
  blog: {},
  friends: {},
  chronicle: {},
});
const status = reactive<CopyStatus>({
  about: 'idle',
  blog: 'idle',
  friends: 'idle',
  chronicle: 'idle',
});
const initialized = ref(false);
const loadError = ref('');
const savedDraft = ref<CopyDraft | null>(null);
const savingGroup = ref<PageCopyGroupId | null>(null);
const dirty = computed(() => initialized.value && !sameDraft(draft, savedDraft.value));
const groupDirty = (group: PageCopyGroupId) => initialized.value && !sameDraft(draft[group], savedDraft.value?.[group]);
useUnsavedChanges(() => dirty.value || savingGroup.value !== null);

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function hydrate() {
  const resolved = mergePageCopy(appStore.config?.pageCopy);
  for (const group of PAGE_COPY_GROUPS) {
    Object.assign(draft[group.id], clone(resolved[group.id]));
    errors[group.id] = {};
    status[group.id] = 'idle';
  }
  initialized.value = true;
  savedDraft.value = cloneDraft(draft);
}

function groupErrors(group: PageCopyGroupId): Record<string, string> {
  const input = { [group]: draft[group] } as PageCopyConfig;
  const validation = validatePageCopy(input);
  const groupPrefix = `${group}.`;
  const serverPrefix = `pageCopy.${group}.`;
  const result: Record<string, string> = {};
  for (const [path, message] of Object.entries(validation)) {
    if (path.startsWith(groupPrefix)) result[path.slice(groupPrefix.length)] = message;
    if (path.startsWith(serverPrefix)) result[path.slice(serverPrefix.length)] = message;
  }
  if (validation[`pageCopy.${group}`]) result._group = validation[`pageCopy.${group}`];
  return result;
}

function fieldError(group: PageCopyGroupId, field: string): string | undefined {
  return errors[group][field];
}

async function saveGroup(group: PageCopyGroupId) {
  if (!initialized.value || savingGroup.value !== null) return;
  const nextErrors = groupErrors(group);
  errors[group] = nextErrors;
  if (Object.keys(nextErrors).length > 0) {
    status[group] = 'idle';
    toast.add({ severity: 'warn', summary: '请修正文案', detail: '错误字段已标记在对应输入框下方', life: 3200 });
    return;
  }

  status[group] = 'saving';
  savingGroup.value = group;
  const submitted = cloneDraft(draft[group]);
  try {
    // 本页逐组串行保存，取最新配置后只合并当前分组。
    await appStore.refreshConfig();
    const latest = appStore.config;
    if (!latest) throw new Error('站点配置尚未加载');
    const payload = mergePageCopyGroup(latest, group, submitted as never);
    await appStore.saveConfig(payload);
    const refreshed = mergePageCopy(appStore.config?.pageCopy);
    Object.assign(draft[group], reconcileDraft(cloneDraft(draft[group]), submitted, refreshed[group]));
    if (savedDraft.value) savedDraft.value[group] = cloneDraft(refreshed[group]);
    errors[group] = {};
    status[group] = 'saved';
    toast.add({ severity: 'success', summary: '已保存', detail: `${PAGE_COPY_GROUPS.find((item) => item.id === group)?.label ?? '页面'}文案已更新`, life: 2800 });
  } catch (error: unknown) {
    status[group] = 'idle';
    const detail = error instanceof Error ? error.message : '请稍后重试';
    toast.add({ severity: 'error', summary: '保存失败', detail, life: 4200 });
    // Keep draft untouched so a transient API failure cannot lose authored copy.
  } finally {
    savingGroup.value = null;
  }
}

async function load() {
  loadError.value = '';
  try {
    await appStore.refreshConfig();
    hydrate();
  } catch {
    loadError.value = '页面文案载入失败，请重试。';
  }
}
onMounted(() => { void load(); });
</script>

<template>
  <main class="admin-copy-editor" aria-labelledby="admin-copy-title">
    <header class="admin-copy-editor__intro">
      <div>
        <span class="admin-copy-editor__eyebrow">CONTENT COPY / PLAIN TEXT</span>
        <h1 id="admin-copy-title">页面文案</h1>
        <p>按页面分组维护展示性文字。标题可换行，高亮词由页面安全匹配，不接受 HTML。</p>
      </div>
      <AppIcon name="type" :size="32" aria-hidden="true" />
    </header>

    <div v-if="loadError" role="alert"><p>{{ loadError }}</p><Button label="重新载入" @click="load" /></div>
    <p v-else-if="!initialized" role="status">正在载入页面文案…</p>
    <template v-if="initialized">
    <section v-for="group in PAGE_COPY_GROUPS" :key="group.id" class="admin-copy-editor__group card" :aria-labelledby="`copy-group-${group.id}`">
      <div class="admin-copy-editor__group-head">
        <div>
          <span class="admin-copy-editor__group-index">0{{ PAGE_COPY_GROUPS.indexOf(group) + 1 }}</span>
          <h2 :id="`copy-group-${group.id}`">{{ group.label }}</h2>
        </div>
        <span class="admin-copy-editor__saved" role="status">{{ groupDirty(group.id) ? '有未保存的更改' : '已同步' }}</span>
      </div>

      <p v-if="errors[group.id]._group" class="admin-copy-editor__error" role="alert">{{ errors[group.id]._group }}</p>
      <div class="admin-copy-editor__fields">
        <label v-for="field in group.fields" :key="field.name" class="admin-copy-editor__field" :class="{ 'is-invalid': fieldError(group.id, field.name) }">
          <span class="admin-copy-editor__label">{{ field.label }}</span>
          <Textarea
            v-model="draft[group.id][field.name]"
            :id="`copy-${group.id}-${field.name}`"
            :aria-invalid="fieldError(group.id, field.name) ? 'true' : 'false'"
            :aria-describedby="`copy-help-${group.id}-${field.name}`"
            :rows="field.name.toLowerCase().includes('title') || field.name.toLowerCase().includes('text') ? 3 : 2"
            auto-resize
          />
          <small :id="`copy-help-${group.id}-${field.name}`" class="admin-copy-editor__hint">{{ field.hint }}</small>
          <small v-if="fieldError(group.id, field.name)" class="admin-copy-editor__error" role="alert">{{ fieldError(group.id, field.name) }}</small>
        </label>
      </div>

      <div class="admin-copy-editor__actions">
        <Button :label="status[group.id] === 'saving' ? '保存中…' : '保存此分组'" :loading="status[group.id] === 'saving'" :disabled="savingGroup !== null || !groupDirty(group.id)" severity="success" @click="saveGroup(group.id)">
          <template #icon><AppIcon name="save" :size="15" aria-hidden="true" /></template>
        </Button>
      </div>
    </section>
    </template>
  </main>
</template>

<style scoped>
.admin-copy-editor { max-width: 1040px; margin: 0 auto; padding: 82px var(--spacing-xl) var(--spacing-4xl); display: grid; gap: var(--spacing-xl); }
.admin-copy-editor__intro { display: flex; justify-content: space-between; align-items: flex-start; gap: var(--spacing-xl); padding: var(--spacing-xl) 0 var(--spacing-md); color: var(--text-main); }
.admin-copy-editor__intro h1 { margin: 7px 0 8px; font: 700 clamp(1.8rem, 4vw, 2.7rem)/1.1 Georgia, serif; letter-spacing: -.03em; }
.admin-copy-editor__intro p { max-width: 580px; margin: 0; color: var(--text-muted); line-height: 1.7; }
.admin-copy-editor__intro > .app-icon { color: var(--accent); opacity: .72; }
.admin-copy-editor__eyebrow, .admin-copy-editor__group-index { color: var(--accent); font: 700 .68rem/1 var(--font-family-mono); letter-spacing: .14em; text-transform: uppercase; }
.admin-copy-editor__group { display: grid; gap: var(--spacing-lg); padding: var(--spacing-xl); }
.admin-copy-editor__group-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding-bottom: var(--spacing-md); border-bottom: 1px solid var(--border-glass); }
.admin-copy-editor__group-head h2 { margin: 7px 0 0; font: 700 1.35rem/1.1 Georgia, serif; color: var(--text-main); }
.admin-copy-editor__saved { color: #5e9b70; font-size: .75rem; }
.admin-copy-editor__fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--spacing-lg); }
.admin-copy-editor__field { display: grid; gap: 6px; color: var(--text-main); }
.admin-copy-editor__field:nth-child(2n+1):last-child { grid-column: 1 / -1; }
.admin-copy-editor__field.is-invalid :deep(.p-textarea) { border-color: var(--color-danger, #c85b4f); }
.admin-copy-editor__label { font-size: .82rem; font-weight: 650; }
.admin-copy-editor__hint { color: var(--text-muted); font-size: .72rem; line-height: 1.5; }
.admin-copy-editor__error { color: var(--color-danger, #c85b4f); font-size: .75rem; line-height: 1.5; }
.admin-copy-editor__actions { display: flex; justify-content: flex-end; padding-top: var(--spacing-sm); }
.admin-copy-editor :deep(.p-textarea) { width: 100%; box-sizing: border-box; border: 1px solid var(--border-glass); border-radius: 10px; background: color-mix(in srgb, var(--bg-glass-strong) 76%, transparent); color: var(--text-main); line-height: 1.65; }
@media (max-width: 700px) { .admin-copy-editor { padding: calc(64px + env(safe-area-inset-top, 0px)) var(--spacing-md) calc(var(--spacing-2xl) + env(safe-area-inset-bottom, 0px)); } .admin-copy-editor__intro { padding-top: var(--spacing-md); } .admin-copy-editor__fields { grid-template-columns: 1fr; } .admin-copy-editor__field:nth-child(2n+1):last-child { grid-column: auto; } .admin-copy-editor__group { padding: var(--spacing-lg); } }
@media (prefers-reduced-motion: reduce) { .admin-copy-editor * { transition-duration: .01ms !important; } }
</style>
