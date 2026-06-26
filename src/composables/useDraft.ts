import { ref, onUnmounted } from 'vue';

export interface DraftData {
  content: string;
  markdown: string;
  title: string;
  summary: string;
  savedAt: number;
}

/**
 * 博客编辑器自动保存 composable
 * - 15 秒 debounce 自动保存到 localStorage
 * - 打开编辑器时检查未保存草稿
 * - 保存成功后清理草稿
 */
export function useDraft(slug: () => string) {
  const lastSaved = ref<Date | null>(null);
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  function getStorageKey(): string {
    const s = slug();
    return s ? `draft:${s}` : 'draft:_new';
  }

  /** 保存草稿到 localStorage */
  function saveDraft(data: Omit<DraftData, 'savedAt'>) {
    const key = getStorageKey();
    const draft: DraftData = {
      ...data,
      savedAt: Date.now(),
    };
    try {
      localStorage.setItem(key, JSON.stringify(draft));
      lastSaved.value = new Date();
    } catch (e) {
      console.warn('[useDraft] 保存草稿失败:', e);
    }
  }

  /** 从 localStorage 加载草稿 */
  function loadDraft(): DraftData | null {
    const key = getStorageKey();
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw) as DraftData;
    } catch {
      return null;
    }
  }

  /** 清除当前 slug 的草稿 */
  function clearDraft() {
    const key = getStorageKey();
    localStorage.removeItem(key);
    lastSaved.value = null;
  }

  /** 检查是否有未保存的草稿 */
  function hasDraft(): boolean {
    const key = getStorageKey();
    return localStorage.getItem(key) !== null;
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
    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }
    debounceTimer = setTimeout(() => {
      saveDraft(data);
    }, 15_000);
  }

  /** 取消待执行的延迟保存 */
  function cancelPendingSave() {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  }

  onUnmounted(() => {
    cancelPendingSave();
  });

  return {
    lastSaved,
    saveDraft,
    loadDraft,
    clearDraft,
    hasDraft,
    hasNewerDraft,
    debouncedSave,
    cancelPendingSave,
  };
}
