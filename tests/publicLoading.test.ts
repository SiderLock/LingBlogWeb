import assert from 'node:assert/strict';
import test from 'node:test';
import { createPinia, setActivePinia } from 'pinia';
import { createServer } from 'vite';

test('首屏各资源独立就绪、合并并发请求，并能只重试失败资源', async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  try {
    const { api } = await server.ssrLoadModule('/src/services/api.ts');
    const { useAppStore } = await server.ssrLoadModule('/src/stores/app.ts');
    let configCalls = 0;
    let profileCalls = 0;
    let postsCalls = 0;
    let completePosts!: (value: unknown[]) => void;
    api.fetchConfig = async () => { configCalls++; return { siteTitle: '成功配置', backgroundImages: [] }; };
    api.fetchProfile = async () => { profileCalls++; throw new Error('资料暂时离线'); };
    api.fetchPosts = () => { postsCalls++; return new Promise(resolve => { completePosts = resolve; }); };
    setActivePinia(createPinia());
    const store = useAppStore();
    const first = store.bootstrap();
    const second = store.bootstrap();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(store.config.siteTitle, '成功配置');
    assert.equal(store.resources.config.loading, false);
    assert.equal(store.resources.posts.loading, true);
    assert.match(store.resources.profile.error, /加载失败/);
    completePosts([{ slug: 'available', published: true }]);
    await Promise.all([first, second]);
    assert.equal(store.publishedPosts.length, 1);
    assert.equal(store.loading, false);
    assert.deepEqual([configCalls, profileCalls, postsCalls], [1, 1, 1]);
    api.fetchProfile = async () => { profileCalls++; return { displayName: '恢复的资料' }; };
    await store.bootstrap();
    assert.deepEqual([configCalls, profileCalls, postsCalls], [1, 2, 1]);
    assert.equal(store.error, undefined);
    assert.equal(store.bootstrapped, true);
  } finally { await server.close(); }
});

test('编年史失败不缓存成功状态，同一会话重试后所有消费者共享结果', async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  try {
    const { api } = await server.ssrLoadModule('/src/services/api.ts');
    const timeline = await server.ssrLoadModule('/src/composables/useTimelineDocument.ts');
    let calls = 0;
    api.fetchTimeline = async () => { calls++; if (calls === 1) throw new Error('暂时离线'); return []; };
    const doc = timeline.useTimelineDocument();
    await timeline.ensureFreshTimelineDocument();
    assert.match(timeline.useTimelineStatus().error.value, /加载失败/);
    await timeline.ensureFreshTimelineDocument();
    assert.equal(timeline.useTimelineStatus().error.value, null);
    assert.equal(timeline.useTimelineStatus().loading.value, false);
    assert.deepEqual(doc.value.entries, []);
    await timeline.ensureFreshTimelineDocument();
    assert.equal(calls, 2);
  } finally { await server.close(); }
});
