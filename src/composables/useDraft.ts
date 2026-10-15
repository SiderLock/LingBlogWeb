import { ref, onMounted, onBeforeUnmount } from 'vue';

export interface DraftData {
  content: string;
  markdown: string;
  title: string;
  summary: string;
  savedAt: number;
  cover?: string;
  tags?: string[];
  published?: boolean;
}

/**
 * 博客编辑器自动保存 composable
 * - 15 秒 debounce 自动保存到 localStorage
 * - 打开编辑器时检查未保存草稿
 * - 保存成功后清理草稿
 */
export function useDraft(slug: () => string) {
  const lastSaved = ref<Date | null>(null);
  const storageError = ref('');
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let pending: { key: string; data: Omit<DraftData, 'savedAt'> } | null = null;

  function getStorageKey(): string {
    const s = slug();
    return s ? `draft:${s}` : 'draft:_new';
  }

  /** 保存草稿到 localStorage */
  function saveDraft(data: Omit<DraftData, 'savedAt'>) {
    return writeDraft(getStorageKey(), data);
  }

  function writeDraft(key: string, data: Omit<DraftData, 'savedAt'>): boolean {
    const draft: DraftData = {
      ...data,
      savedAt: Date.now(),
    };
    try {
      localStorage.setItem(key, JSON.stringify(draft));
      lastSaved.value = new Date();
      storageError.value = '';
      return true;
    } catch (e) {
      console.warn('[useDraft] 保存草稿失败:', e);
      storageError.value = '无法保存本机草稿，请先保存文章或复制内容备份。';
      return false;
    }
  }

  /** 从 localStorage 加载草稿 */
  function loadDraft(): DraftData | null {
    const key = getStorageKey();
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<DraftData> | null;
      if (!parsed || typeof parsed.content !== 'string' || typeof parsed.title !== 'string' || typeof parsed.summary !== 'string'
        || typeof parsed.savedAt !== 'number' || !Number.isFinite(parsed.savedAt)) return null;
      return {
        content: parsed.content, markdown: typeof parsed.markdown === 'string' ? parsed.markdown : parsed.content,
        title: parsed.title, summary: parsed.summary, savedAt: parsed.savedAt,
        ...(typeof parsed.cover === 'string' ? { cover: parsed.cover } : {}),
        ...(Array.isArray(parsed.tags) && parsed.tags.every(tag => typeof tag === 'string') ? { tags: parsed.tags } : {}),
        ...(typeof parsed.published === 'boolean' ? { published: parsed.published } : {}),
      };
    } catch {
      return null;
    }
  }

  /** 清除当前 slug 的草稿 */
  function clearDraft() {
    cancelPendingSave();
    const key = getStorageKey();
    try {
      localStorage.removeItem(key);
      lastSaved.value = null;
      storageError.value = '';
    } catch {
      storageError.value = '本机草稿无法清除。';
    }
  }

  /** 检查是否有未保存的草稿 */
  function hasDraft(): boolean {
    return loadDraft() !== null;
  }

  /**
   * 检查草稿是否比服务端版本更新
   * @param serverUpdatedAt 服务端文章的 updatedAt
   */
  function hasNewerDraft(serverUpdatedAt?: string): boolean {
    const draft = loadDraft();
    if (!draft) return false;
    if (!serverUpdatedAt) return true; // 新文章，草稿一定更新
    return draft.savedAt > new Date(serverUpdatedAt).getTime();
  }

  /** 延迟保存（15 秒 debounce） */
  function debouncedSave(data: Omit<DraftData, 'savedAt'>) {
    cancelPendingSave();
    pending = { key: getStorageKey(), data: { ...data, ...(data.tags ? { tags: [...data.tags] } : {}) } };
    debounceTimer = setTimeout(flushPendingSave, 15_000);
  }

  function flushPendingSave() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = null;
    if (!pending) return;
    // 配额失败时保留内存中的待写草稿，页面离开时仍可再尝试一次。
    if (writeDraft(pending.key, pending.data)) pending = null;
  }

  /** 取消待执行的延迟保存 */
  function cancelPendingSave() {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    pending = null;
  }

  onMounted(() => {
    window.addEventListener('pagehide', flushPendingSave);
    window.addEventListener('admin-session-expired', flushPendingSave);
  });
  onBeforeUnmount(() => {
    flushPendingSave();
    window.removeEventListener('pagehide', flushPendingSave);
    window.removeEventListener('admin-session-expired', flushPendingSave);
  });

  return {
    lastSaved,
    storageError,
    saveDraft,
    loadDraft,
    clearDraft,
    hasDraft,
    hasNewerDraft,
    debouncedSave,
    cancelPendingSave,
    flushPendingSave,
  };
}
