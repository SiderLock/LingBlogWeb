import assert from 'node:assert/strict';
import test from 'node:test';
import { createPinia, setActivePinia } from 'pinia';
import { createServer } from 'vite';
import { DEFAULT_PAGE_COPY } from '../src/data/pageCopy.ts';
import { highlightText, mergePageCopy, validatePageCopy } from '../src/utils/pageCopy.ts';
import type { BlogPostMeta, ProfileInfo, SiteConfig } from '../src/types/models.ts';
import type { ResolvedPageCopy } from '../src/utils/pageCopy.ts';

interface AppStoreModule {
  useAppStore: () => {
    config: SiteConfig | null;
    resolvedPageCopy: ResolvedPageCopy;
    bootstrap(): Promise<void>;
    refreshConfig(): Promise<void>;
    saveConfig(payload: SiteConfig): Promise<void>;
  };
}

interface ApiModule {
  api: {
    fetchConfig(): Promise<SiteConfig>;
    fetchProfile(): Promise<ProfileInfo>;
    fetchPosts(): Promise<BlogPostMeta[]>;
    updateConfig(payload: SiteConfig): Promise<SiteConfig>;
  };
}

test('mergePageCopy fills every missing nested field from the defaults', () => {
  assert.deepEqual(mergePageCopy(), DEFAULT_PAGE_COPY);
  assert.equal(mergePageCopy().about.statusText, '');
  // 引用常量而不是抄字面量：文案是站点可配置项，抄一遍会在下次改文案时误报。
  assert.equal(mergePageCopy().friends.intro, DEFAULT_PAGE_COPY.friends.intro);
  assert.equal(mergePageCopy({ blog: { title: '文章' } }).blog.title, '文章');
  assert.equal(
    mergePageCopy({ blog: { title: '文章' } }).chronicle.scoreTitle,
    DEFAULT_PAGE_COPY.chronicle.scoreTitle,
  );
});

test('mergePageCopy preserves explicit empty strings', () => {
  const resolved = mergePageCopy({
    about: { supportingText: '', highlightText: '' },
    chronicle: { coverIntro: '', scoreHighlightText: '' },
  });

  assert.equal(resolved.about.supportingText, '');
  assert.equal(resolved.about.highlightText, '');
  assert.equal(resolved.chronicle.coverIntro, '');
  assert.equal(resolved.chronicle.scoreHighlightText, '');
});

test('validatePageCopy rejects whitespace-only required display fields and invalid limits', () => {
  const errors = validatePageCopy({
    blog: { title: '   ' },
    friends: { title: '\t' },
    chronicle: {
      coverTitle: '',
      openLabel: 'x'.repeat(41),
      scoreTitle: '   ',
      scoreHighlightText: 'first\nsecond',
    },
    about: { statusText: 'x'.repeat(41) },
  });

  assert.ok(errors['blog.title']);
  assert.ok(errors['friends.title']);
  assert.ok(errors['chronicle.coverTitle']);
  assert.ok(errors['chronicle.openLabel']);
  assert.ok(errors['chronicle.scoreTitle']);
  assert.ok(errors['chronicle.scoreHighlightText']);
  assert.ok(errors['about.statusText']);
});

test('validatePageCopy permits missing legacy values and titles with two line breaks', () => {
  assert.deepEqual(validatePageCopy({}), {});
  assert.deepEqual(validatePageCopy({ blog: { title: '第一行\n第二行\n第三行' } }), {});
  assert.ok(validatePageCopy({ blog: { title: '一\n二\n三\n四' } })['blog.title']);
});

test('validatePageCopy rejects malformed sections, markup, and unsupported fields', () => {
  assert.ok(validatePageCopy({ blog: { title: '<strong>标题</strong>' } })['blog.title']);
  assert.ok(validatePageCopy({ blog: { title: 42 as unknown as string } })['blog.title']);
  assert.ok(validatePageCopy({ blog: { unknown: '字段' } as never })['pageCopy.blog.unknown']);
  assert.ok(validatePageCopy({ blog: [] as never })['pageCopy.blog']);
});

test('highlightText marks only the first exact match and preserves unmatched text', () => {
  assert.deepEqual(highlightText('记录代码，代码连接生活。', '代码'), [
    { text: '记录', highlighted: false },
    { text: '代码', highlighted: true },
    { text: '，代码连接生活。', highlighted: false },
  ]);
  assert.deepEqual(highlightText('完整原文', '不存在'), [
    { text: '完整原文', highlighted: false },
  ]);
});

test('app store keeps sparse config raw and saves the caller payload without default fields', async () => {
  const server = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const apiModule = await server.ssrLoadModule('/src/services/api.ts') as unknown as ApiModule;
    const rawConfig: SiteConfig = {
      siteTitle: '测试站点',
      backgroundImages: [],
      heroTitle: '测试首页',
      heroSubtitle: '测试副标题',
      splashTagline: '测试开屏',
      splashEnabled: true,
      pageCopy: { blog: { title: '仅保存此标题' } },
    };
    let receivedPayload: SiteConfig | undefined;

    apiModule.api.fetchConfig = async () => rawConfig;
    apiModule.api.fetchProfile = async () => ({
      displayName: '测试用户',
      title: '开发者',
      email: 'test@example.com',
      bio: '',
      avatar: '',
      tags: [],
      contacts: [],
      friendLinks: [],
    });
    apiModule.api.fetchPosts = async () => [];
    apiModule.api.updateConfig = async (payload) => {
      receivedPayload = payload;
      return payload;
    };

    const storeModule = await server.ssrLoadModule('/src/stores/app.ts') as unknown as AppStoreModule;
    setActivePinia(createPinia());
    const store = storeModule.useAppStore();

    await store.bootstrap();
    assert.deepEqual(store.config, rawConfig);
    await store.refreshConfig();
    assert.deepEqual(store.config, rawConfig);

    await store.saveConfig(rawConfig);
    assert.strictEqual(receivedPayload, rawConfig);
    assert.deepEqual(store.config, rawConfig);
    assert.deepEqual(store.config?.pageCopy, { blog: { title: '仅保存此标题' } });
    assert.equal(store.resolvedPageCopy.friends.title, DEFAULT_PAGE_COPY.friends.title);
  } finally {
    await server.close();
  }
});
