import { defineStore } from 'pinia';

export const useAdminEditorStore = defineStore('adminEditor', {
  state: () => ({ ready: false, newArticle: false, saving: false, dirty: false, draftSavedAt: null as number | null, draftError: '' }),
  getters: {
    status(state): string {
      if (state.saving) return '正在保存文章…';
      if (!state.ready) return '编辑器尚未就绪';
      if (state.draftError) return '本机草稿保存失败';
      if (state.dirty) return state.draftSavedAt ? '更改未提交 · 本机有草稿' : '更改尚未保存';
      return state.newArticle ? '尚未创建文章' : '内容已同步';
    },
  },
});
