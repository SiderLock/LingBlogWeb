<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { api } from '../../services/api';
import { normalizeTimelineDocument } from '../../utils/timelineDocument.ts';
import { reconcileTimelineSave, timelineScopeDraft, sameDraft } from '../../utils/adminDraft';
import { useUnsavedChanges } from '../../composables/useUnsavedChanges';
import type {
  TimelineDocument,
  TimelineEntry,
  TimelinePatchEntry,
  TimelinePatchPayload,
  TimelineRelease,
} from '../../types/models';

interface MonthGroup {
  key: string;
  entries: TimelineEntry[];
}

interface ReleaseGroup {
  id: string | null;
  label: string;
  release: TimelineRelease | null;
  months: MonthGroup[];
}

const draft = ref<TimelineDocument | null>(null);
const loading = ref(true);
const savingScope = ref<string | null>(null);
const errorMessage = ref('');
const successMessage = ref('');
const conflictMode = ref(false);

// 搜索筛选 + 月份折叠（默认只展开最新版本的第一个月，避免 192 条目全量渲染）
const searchQuery = ref('');
const expandedMonths = ref<Set<string>>(new Set());
// 按保存作用域标记脏状态：meta / release:<id> / month:<key>
const dirtyScopes = ref<Set<string>>(new Set());
useUnsavedChanges(() => dirtyScopes.value.size > 0 || savingScope.value !== null);

const isSearching = computed(() => searchQuery.value.trim().length > 0);

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function entryMatchesQuery(entry: TimelineEntry, query: string): boolean {
  const haystack = [
    entry.id,
    entry.git.sha,
    entry.git.subject,
    entry.git.type,
    entry.git.source,
    entry.content.title,
    entry.content.summary,
    entry.content.detail,
    ...entry.content.highlights,
    entry.presentation.icon,
  ]
    .filter((value): value is string => typeof value === 'string')
    .join('\n')
    .toLowerCase();
  return haystack.includes(query);
}

function buildGroups(document: TimelineDocument, query = ''): ReleaseGroup[] {
  // 命中版本号/标题/摘要时保留该版本全部条目；否则只保留逐条命中的条目
  const releaseHits = new Map<string, boolean>();
  if (query) {
    for (const release of document.releases) {
      const hit = `${release.version} ${release.title ?? ''} ${release.summary ?? ''}`
        .toLowerCase()
        .includes(query);
      releaseHits.set(release.id, hit);
    }
  }

  const groups = new Map<string, TimelineEntry[]>();
  for (const entry of document.entries) {
    if (query && !releaseHits.get(entry.presentation.releaseId ?? '') && !entryMatchesQuery(entry, query)) {
      continue;
    }
    const groupId = entry.presentation.releaseId ?? '__legacy__';
    const current = groups.get(groupId) ?? [];
    current.push(entry);
    groups.set(groupId, current);
  }
  const orderedIds = [
    ...document.releases.map(release => release.id).filter(id => groups.has(id)),
    ...(groups.has('__legacy__') ? ['__legacy__'] : []),
  ];
  return orderedIds.map(id => {
    const release = document.releases.find(item => item.id === id) ?? null;
    const entries = groups.get(id) ?? [];
    const monthMap = new Map<string, TimelineEntry[]>();
    for (const entry of entries) {
      const month = entry.git.date?.slice(0, 7) ?? 'undated';
      const monthEntries = monthMap.get(month) ?? [];
      monthEntries.push(entry);
      monthMap.set(month, monthEntries);
    }
    return {
      id: id === '__legacy__' ? null : id,
      label: release?.title ?? release?.version ?? '历史记录',
      release,
      months: [...monthMap.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([key, monthEntries]) => ({ key, entries: monthEntries })),
    };
  });
}

const releaseGroups = computed(() => {
  if (!draft.value) return [];
  const query = searchQuery.value.trim().toLowerCase();
  return buildGroups(draft.value, query);
});

const visibleEntryCount = computed(
  () => releaseGroups.value.reduce(
    (sum, group) => sum + group.months.reduce((count, month) => count + month.entries.length, 0),
    0,
  ),
);

function monthId(group: ReleaseGroup, month: MonthGroup): string {
  return `${group.id ?? 'legacy'}::${month.key}`;
}

function isMonthOpen(id: string): boolean {
  return isSearching.value || expandedMonths.value.has(id);
}

function toggleMonth(id: string) {
  const next = new Set(expandedMonths.value);
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  expandedMonths.value = next;
}

function expandDefaultMonths() {
  const firstGroup = releaseGroups.value[0];
  const firstMonth = firstGroup?.months[0];
  expandedMonths.value = firstGroup && firstMonth ? new Set([monthId(firstGroup, firstMonth)]) : new Set();
}

function setAllMonths(open: boolean) {
  if (!open) {
    expandedMonths.value = new Set();
    return;
  }
  const next = new Set<string>();
  for (const group of releaseGroups.value) {
    for (const month of group.months) {
      next.add(monthId(group, month));
    }
  }
  expandedMonths.value = next;
}

function patchEntries(entries: readonly TimelineEntry[]): TimelinePatchEntry[] {
  return entries.map(entry => ({
    id: entry.id,
    content: clone(entry.content),
    presentation: clone(entry.presentation),
  }));
}

function errorDetail(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as { response?: { status?: number; data?: { message?: string } } }).response;
    if (response?.status === 409) return 'Git 事实已更新，请重新载入后再保存；当前草稿已保留。';
    if (response?.data?.message) return response.data.message;
  }
  return error instanceof Error ? error.message : '请稍后重试';
}

function isConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'response' in error
    && (error as { response?: { status?: number } }).response?.status === 409;
}

async function load() {
  loading.value = true;
  errorMessage.value = '';
  conflictMode.value = false;
  try {
    draft.value = clone(normalizeTimelineDocument(await api.fetchTimeline()));
    dirtyScopes.value = new Set();
    expandDefaultMonths();
  } catch (error) {
    errorMessage.value = errorDetail(error);
  } finally {
    loading.value = false;
  }
}

async function reloadLatest() {
  if (savingScope.value || (dirtyScopes.value.size > 0 && !window.confirm('重新载入会丢弃当前未保存的编年史编辑，确定继续吗？'))) return;
  await load();
}

async function save(payload: TimelinePatchPayload, scope: string) {
  if (!draft.value || savingScope.value || loading.value) return;
  const submitted = clone(draft.value);
  savingScope.value = scope;
  errorMessage.value = '';
  successMessage.value = '';
  try {
    const saved = normalizeTimelineDocument(await api.updateTimeline(payload));
    draft.value = reconcileTimelineSave(draft.value!, submitted, saved, scope, dirtyScopes.value);
    if (sameDraft(timelineScopeDraft(draft.value, scope), timelineScopeDraft(saved, scope))) dirtyScopes.value.delete(scope);
    successMessage.value = '已保存当前编年史分组';
  } catch (error) {
    errorMessage.value = errorDetail(error);
    conflictMode.value = isConflict(error);
    // Keep draft untouched on failure so authored text is never lost.
  } finally {
    savingScope.value = null;
  }
}

function markDirty(scope: string) {
  if (!scope) return;
  dirtyScopes.value.add(scope);
}

// 组级输入监听：release 组整体保存，legacy 组按月保存（通过 data-month-scope 定位作用域）
function onGroupInput(group: ReleaseGroup, event: Event) {
  if (group.id) {
    markDirty(`release:${group.id}`);
    return;
  }
  const scope = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-month-scope]')?.dataset.monthScope;
  markDirty(scope ?? '');
}

async function jumpTo(event: Event) {
  const select = event.target as HTMLSelectElement;
  const releaseId = select.value;
  select.value = '';
  if (!releaseId || !draft.value) return;
  if (searchQuery.value) searchQuery.value = '';
  await nextTick();
  document.getElementById(`group-${releaseId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function saveMeta() {
  if (!draft.value) return;
  const scope = 'meta';
  void save({
    baseSchemaVersion: 2,
    baseLastGitSyncAt: draft.value.meta.lastGitSyncAt,
    scope,
    patch: { meta: { title: draft.value.meta.title, intro: draft.value.meta.intro, currentReleaseId: draft.value.meta.currentReleaseId } },
  }, scope);
}

function updateHighlights(entry: TimelineEntry, event: Event) {
  const value = (event.target as HTMLTextAreaElement).value;
  entry.content.highlights = value.split(/\r?\n/).map(item => item.trim()).filter(Boolean).slice(0, 8);
}

function saveGroup(group: ReleaseGroup, month?: MonthGroup) {
  if (!draft.value) return;
  const entries = month?.entries ?? group.months.flatMap(item => item.entries);
  const scope = group.id ? `release:${group.id}` : `month:${month?.key ?? entries[0]?.git.date?.slice(0, 7) ?? 'undated'}`;
  if (!group.id && !month) return;
  void save({
    baseSchemaVersion: 2,
    baseLastGitSyncAt: draft.value.meta.lastGitSyncAt,
    scope: scope as TimelinePatchPayload['scope'],
    patch: {
      release: group.release && group.id ? {
        id: group.id,
        title: group.release.title,
        summary: group.release.summary,
        featured: group.release.featured,
      } : undefined,
      entries: patchEntries(entries),
    },
  }, scope);
}

onMounted(() => {
  void load();
});

</script>

<template>
  <main class="admin-timeline-editor" aria-labelledby="admin-timeline-title">
    <header class="admin-timeline-editor__intro">
      <div>
        <span class="admin-timeline-editor__eyebrow">CHRONICLE / DOCUMENT V2</span>
        <h1 id="admin-timeline-title">编年史编辑</h1>
        <p>Git 事实只读，叙事内容和展示策略按版本与月份维护。保存只提交当前分组，避免覆盖其他草稿或同步结果。</p>
      </div>
      <div v-if="draft" class="admin-timeline-editor__meta-status">
        <span>SCHEMA {{ draft.schemaVersion }}</span>
        <span>{{ draft.meta.lastGitSyncAt ? `SYNC ${draft.meta.lastGitSyncAt}` : '尚未同步' }}</span>
      </div>
    </header>

    <p v-if="errorMessage" class="admin-timeline-editor__message admin-timeline-editor__message--error" role="alert">
      {{ errorMessage }}
      <button v-if="!draft && !loading" type="button" class="admin-timeline-editor__reload" @click="reloadLatest">重新载入</button>
      <button v-if="conflictMode" type="button" class="admin-timeline-editor__reload" @click="reloadLatest">载入最新版本（当前草稿将被丢弃）</button>
    </p>
    <p v-if="successMessage" class="admin-timeline-editor__message admin-timeline-editor__message--success" role="status">{{ successMessage }}</p>

    <template v-if="loading">
      <div class="admin-timeline-editor__loading" role="status">正在载入编年史…</div>
    </template>

    <template v-else-if="draft">
      <div class="admin-timeline-editor__toolbar">
        <input
          v-model="searchQuery"
          type="search"
          class="admin-timeline-editor__search"
          placeholder="搜索标题 / 摘要 / SHA / 提交信息…"
          aria-label="搜索编年史条目"
        />
        <select class="admin-timeline-editor__jump" aria-label="跳转到版本" @change="jumpTo">
          <option value="">跳转到版本…</option>
          <option v-for="release in draft.releases" :key="release.id" :value="release.id">
            {{ release.version }}{{ release.title ? ` · ${release.title}` : '' }}
          </option>
        </select>
        <div class="admin-timeline-editor__toolbar-actions">
          <button type="button" class="admin-timeline-editor__save" @click="setAllMonths(true)">全部展开</button>
          <button type="button" class="admin-timeline-editor__save" @click="setAllMonths(false)">全部收起</button>
        </div>
        <span class="admin-timeline-editor__counts" role="status">
          {{ releaseGroups.length }}/{{ draft.releases.length }} 版本 · {{ visibleEntryCount }}/{{ draft.entries.length }} 条目{{ isSearching ? ' · 筛选中' : '' }}
        </span>
      </div>

      <section class="admin-timeline-editor__meta card" aria-labelledby="timeline-meta-title" @input="markDirty('meta')" @change="markDirty('meta')">
        <div class="admin-timeline-editor__section-head">
          <div><span class="admin-timeline-editor__index">00</span><h2 id="timeline-meta-title">页面文案</h2></div>
          <button
            type="button"
            class="admin-timeline-editor__save"
            :data-dirty="dirtyScopes.has('meta')"
            :disabled="savingScope !== null || !dirtyScopes.has('meta')"
            @click="saveMeta"
          >{{ savingScope === 'meta' ? '保存中…' : '保存文案' }}</button>
        </div>
        <label>标题<input v-model="draft.meta.title" maxlength="120" /></label>
        <label>导语<textarea v-model="draft.meta.intro" maxlength="500" rows="2" /></label>
        <label>当前版本<select v-model="draft.meta.currentReleaseId"><option :value="null">不指定</option><option v-for="release in draft.releases" :key="release.id" :value="release.id">{{ release.version }}</option></select></label>
      </section>
      <section
        v-for="group in releaseGroups"
        :id="group.id ? `group-${group.id}` : 'group-legacy'"
        :key="group.id ?? 'legacy'"
        class="admin-timeline-editor__group card"
        :aria-labelledby="`timeline-group-${group.id ?? 'legacy'}`"
        @input="onGroupInput(group, $event)"
        @change="onGroupInput(group, $event)"
      >
        <div class="admin-timeline-editor__section-head">
          <div><span class="admin-timeline-editor__index">{{ group.id ? group.release?.version : 'LEGACY' }}</span><h2 :id="`timeline-group-${group.id ?? 'legacy'}`">{{ group.label }}</h2></div>
          <button
            v-if="group.id"
            type="button"
            class="admin-timeline-editor__save"
            :data-dirty="dirtyScopes.has(`release:${group.id}`)"
            :disabled="savingScope !== null || !dirtyScopes.has(`release:${group.id}`)"
            @click="saveGroup(group)"
          >{{ savingScope === `release:${group.id}` ? '保存中…' : '保存版本' }}</button>
        </div>

        <div v-if="group.release" class="admin-timeline-editor__release-fields">
          <label>版本标题<input v-model="group.release.title" maxlength="120" /></label>
          <label>版本摘要<textarea v-model="group.release.summary" maxlength="240" rows="2" /></label>
          <label class="admin-timeline-editor__checkbox"><input v-model="group.release.featured" type="checkbox" />作为精选入口</label>
        </div>

        <section
          v-for="month in group.months"
          :key="month.key"
          class="admin-timeline-editor__month"
          :class="{ 'admin-timeline-editor__month--open': isMonthOpen(monthId(group, month)) }"
        >
          <button
            type="button"
            class="admin-timeline-editor__month-toggle"
            :aria-expanded="isMonthOpen(monthId(group, month))"
            @click="toggleMonth(monthId(group, month))"
          >
            <span class="admin-timeline-editor__month-label">
              <span class="admin-timeline-editor__month-caret" aria-hidden="true"></span>
              <span>{{ month.key === 'undated' ? '日期待补充' : month.key }}</span>
            </span>
            <span class="admin-timeline-editor__month-count">{{ month.entries.length }} entries</span>
          </button>
          <div
            v-if="isMonthOpen(monthId(group, month))"
            class="admin-timeline-editor__month-body"
            :data-month-scope="group.id ? undefined : `month:${month.key}`"
          >
            <div v-for="entry in month.entries" :key="entry.id" class="admin-timeline-editor__entry">
              <div class="admin-timeline-editor__facts">
                <code>{{ entry.git.sha ?? 'LEGACY / NO SHA' }}</code>
                <span>{{ entry.git.date ?? '日期待补充' }}</span>
                <span>{{ entry.git.type }}</span>
                <span>{{ entry.git.source }}</span>
                <small>{{ entry.git.subject }}</small>
              </div>
              <div class="admin-timeline-editor__fields">
                <label>标题<input v-model="entry.content.title" maxlength="120" /></label>
                <label>摘要<textarea v-model="entry.content.summary" maxlength="240" rows="2" /></label>
                <label>详情<textarea v-model="entry.content.detail" maxlength="4000" rows="3" /></label>
                <label>亮点（每行一条）<textarea :value="entry.content.highlights.join('\n')" rows="2" @input="updateHighlights(entry, $event)" /></label>
                <label>图标<input v-model="entry.presentation.icon" maxlength="48" /></label>
                <label>可见性<select v-model="entry.presentation.visibility"><option value="public">公开</option><option value="hidden">隐藏</option></select></label>
                <label class="admin-timeline-editor__checkbox"><input v-model="entry.presentation.featured" type="checkbox" />精选</label>
              </div>
            </div>
            <button
              v-if="!group.id"
              type="button"
              class="admin-timeline-editor__save"
              :data-dirty="dirtyScopes.has(`month:${month.key}`)"
              :disabled="savingScope !== null || !dirtyScopes.has(`month:${month.key}`)"
              @click="saveGroup(group, month)"
            >{{ savingScope === `month:${month.key}` ? '保存中…' : `保存 ${month.key}` }}</button>
          </div>
        </section>
      </section>

      <p v-if="!releaseGroups.length" class="admin-timeline-editor__loading" role="status">没有匹配「{{ searchQuery.trim() }}」的条目</p>
    </template>
  </main>
</template>

<style scoped>
.admin-timeline-editor { max-width: 1180px; margin: 0 auto; padding: 82px var(--spacing-xl) var(--spacing-4xl); display: grid; gap: var(--spacing-xl); }
.admin-timeline-editor__intro { display: flex; justify-content: space-between; gap: 24px; padding: var(--spacing-xl) 0 var(--spacing-md); }
.admin-timeline-editor__intro h1, .admin-timeline-editor__section-head h2 { margin: 7px 0 0; font-family: Georgia, serif; color: var(--text-main); }
.admin-timeline-editor__intro h1 { font-size: clamp(1.8rem, 4vw, 2.7rem); }
.admin-timeline-editor__intro p { max-width: 660px; color: var(--text-muted); line-height: 1.7; }
.admin-timeline-editor__eyebrow, .admin-timeline-editor__index, .admin-timeline-editor__meta-status { color: var(--accent); font: 700 .68rem/1.4 var(--font-family-mono); letter-spacing: .12em; text-transform: uppercase; }
.admin-timeline-editor__meta-status { display: grid; align-content: start; gap: 8px; text-align: right; color: var(--text-muted); }
.admin-timeline-editor__toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.admin-timeline-editor__search { flex: 1 1 260px; max-width: 360px; border: 1px solid var(--border-glass); border-radius: 999px; background: color-mix(in srgb, var(--bg-glass-strong) 76%, transparent); color: var(--text-main); font: inherit; font-size: .84rem; padding: 9px 16px; }
.admin-timeline-editor__jump { flex: 0 1 260px; border: 1px solid var(--border-glass); border-radius: 999px; background: color-mix(in srgb, var(--bg-glass-strong) 76%, transparent); color: var(--text-main); font: inherit; font-size: .84rem; padding: 9px 12px; }
.admin-timeline-editor__toolbar-actions { display: inline-flex; gap: 8px; }
.admin-timeline-editor__counts { margin-left: auto; color: var(--text-muted); font: 600 .74rem/1.4 var(--font-family-mono); letter-spacing: .04em; }
.admin-timeline-editor__meta, .admin-timeline-editor__group { display: grid; gap: var(--spacing-lg); padding: var(--spacing-xl); scroll-margin-top: 92px; }
.admin-timeline-editor__section-head { display: flex; justify-content: space-between; align-items: center; gap: 14px; padding-bottom: var(--spacing-md); border-bottom: 1px solid var(--border-glass); }
.admin-timeline-editor__section-head > div { display: flex; align-items: baseline; gap: 10px; }
.admin-timeline-editor__section-head h2 { font-size: 1.35rem; }
.admin-timeline-editor__save { border: 1px solid color-mix(in srgb, var(--accent) 58%, transparent); border-radius: 999px; background: color-mix(in srgb, var(--accent) 12%, transparent); color: var(--text-main); padding: 8px 14px; cursor: pointer; font: inherit; font-size: .8rem; }
.admin-timeline-editor__save:disabled { opacity: .55; cursor: wait; }
.admin-timeline-editor__save[data-dirty="true"] { border-color: color-mix(in srgb, var(--accent) 92%, transparent); background: color-mix(in srgb, var(--accent) 20%, transparent); }
.admin-timeline-editor__save[data-dirty="true"]::after { content: ''; display: inline-block; width: 6px; height: 6px; margin-left: 7px; border-radius: 50%; background: var(--accent); vertical-align: middle; }
.admin-timeline-editor label { display: grid; gap: 6px; color: var(--text-main); font-size: .8rem; font-weight: 650; }
.admin-timeline-editor input, .admin-timeline-editor textarea, .admin-timeline-editor select { width: 100%; box-sizing: border-box; border: 1px solid var(--border-glass); border-radius: 9px; background: color-mix(in srgb, var(--bg-glass-strong) 76%, transparent); color: var(--text-main); padding: 9px 10px; font: inherit; line-height: 1.5; }
.admin-timeline-editor__release-fields, .admin-timeline-editor__fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.admin-timeline-editor__checkbox { display: flex !important; grid-template-columns: auto 1fr; align-items: center; gap: 8px !important; }
.admin-timeline-editor__checkbox input { width: auto; }
.admin-timeline-editor__month { border-top: 1px solid var(--border-glass); padding-top: 12px; }
.admin-timeline-editor__month-toggle { display: flex; justify-content: space-between; align-items: center; gap: 10px; width: 100%; border: 0; background: none; padding: 4px 0; color: var(--text-main); cursor: pointer; font: 700 .82rem/1.3 var(--font-family-mono); }
.admin-timeline-editor__month-label { display: inline-flex; align-items: center; gap: 8px; }
.admin-timeline-editor__month-caret { width: 0; height: 0; border-left: 5px solid transparent; border-right: 5px solid transparent; border-top: 6px solid var(--text-muted); transition: transform 0.2s var(--ease-standard, ease); }
.admin-timeline-editor__month--open .admin-timeline-editor__month-caret { transform: rotate(180deg); }
.admin-timeline-editor__month-count { color: var(--text-muted); font-weight: 500; }
.admin-timeline-editor__month-body { display: grid; gap: 12px; padding-top: 8px; }
.admin-timeline-editor__entry { display: grid; gap: 12px; margin-top: 6px; padding: 14px; border: 1px solid var(--border-glass); border-radius: 12px; background: color-mix(in srgb, var(--bg-glass-strong) 42%, transparent); }
.admin-timeline-editor__facts { display: flex; flex-wrap: wrap; gap: 8px 12px; color: var(--text-muted); font-size: .72rem; align-items: center; }
.admin-timeline-editor__facts code { color: var(--accent); font-family: var(--font-family-mono); }
.admin-timeline-editor__facts small { flex: 1 1 100%; line-height: 1.5; }
.admin-timeline-editor__message { margin: 0; padding: 10px 14px; border-radius: 9px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; position: sticky; top: 68px; z-index: 5; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
.admin-timeline-editor__message--error { color: #a44d46; background: color-mix(in srgb, #c85b4f 12%, transparent); }
.admin-timeline-editor__message--success { color: #4c815b; background: color-mix(in srgb, #6aa879 12%, transparent); }
.admin-timeline-editor__reload { border: 1px solid color-mix(in srgb, currentColor 55%, transparent); border-radius: 999px; background: none; color: inherit; font: inherit; font-size: .78rem; padding: 5px 12px; cursor: pointer; }
.admin-timeline-editor__loading { padding: 40px; text-align: center; color: var(--text-muted); }
@media (max-width: 760px) { .admin-timeline-editor { padding: 72px var(--spacing-md) var(--spacing-2xl); } .admin-timeline-editor__intro { display: grid; } .admin-timeline-editor__meta-status { text-align: left; } .admin-timeline-editor__release-fields, .admin-timeline-editor__fields { grid-template-columns: 1fr; } .admin-timeline-editor__meta, .admin-timeline-editor__group { padding: var(--spacing-lg); } .admin-timeline-editor__counts { margin-left: 0; flex-basis: 100%; } }
</style>
