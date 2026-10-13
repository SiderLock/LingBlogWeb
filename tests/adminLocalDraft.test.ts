import assert from 'node:assert/strict';
import test from 'node:test';
import { createRenderer, defineComponent } from 'vue';
import { useDraft } from '../src/composables/useDraft.ts';

test('本机草稿在离开时立即保存元数据，保持原文章标识，并处理存储失败', () => {
  const values = new Map<string, string>();
  const listeners = new Map<string, () => void>();
  let full = false;
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    addEventListener: (name: string, fn: () => void) => listeners.set(name, fn),
    removeEventListener: (name: string) => listeners.delete(name),
  } });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (key: string, value: string) => { if (full) throw new Error('quota'); values.set(key, value); },
    getItem: (key: string) => values.get(key) ?? null,
    removeItem: (key: string) => values.delete(key),
  } });
  const renderer = createRenderer({ patchProp() {}, insert() {}, remove() {}, createElement: () => ({}), createText: () => ({}), createComment: () => ({}), setText() {}, setElementText() {}, parentNode: () => null, nextSibling: () => null });
  let draft!: ReturnType<typeof useDraft>;
  let slug = 'first';
  const app = renderer.createApp(defineComponent({ setup() { draft = useDraft(() => slug); return () => null; } }));
  app.mount({});
  const data = { title: '', summary: '', content: '', markdown: '', published: false, cover: '', tags: ['Vue'] };
  try {
    draft.debouncedSave(data);
    data.tags.push('later');
    slug = 'second';
    listeners.get('pagehide')!();
    assert.equal(values.has('draft:second'), false);
    assert.deepEqual(JSON.parse(values.get('draft:first')!).tags, ['Vue']);
    slug = 'first';
    assert.equal(draft.loadDraft()?.published, false);
    assert.equal(draft.loadDraft()?.title, '');
    draft.debouncedSave({ ...data, title: '离开前的最后输入' });
    full = true;
    draft.flushPendingSave();
    assert.match(draft.storageError.value, /无法保存/);
    full = false;
    app.unmount();
    assert.equal(draft.loadDraft()?.title, '离开前的最后输入');
    assert.equal(listeners.size, 0);
    draft.debouncedSave({ ...data, title: '不应重新落盘' });
    draft.clearDraft();
    draft.flushPendingSave();
    assert.equal(values.has('draft:first'), false);
    values.set('draft:first', '{broken');
    assert.equal(draft.loadDraft(), null);
    values.set('draft:first', JSON.stringify({ title: 'bad' }));
    assert.equal(draft.loadDraft(), null);
  } finally {
    draft.cancelPendingSave();
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow); else Reflect.deleteProperty(globalThis, 'window');
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage); else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
