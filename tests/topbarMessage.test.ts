import assert from 'node:assert/strict';
import test from 'node:test';
import { createPinia, setActivePinia } from 'pinia';
import { DEFAULT_PAGE_COPY } from '../src/data/pageCopy.ts';
import { resolveTopbarMessage } from '../src/utils/topbarMessage.ts';
import { useTopbarStore } from '../src/stores/topbar.ts';

const input = { path: '/', copy: DEFAULT_PAGE_COPY, homeTrackIndex: 0, homeReady: true, friendsCount: 1, detail: null };

test('five home tracks keep their own poem and ordered location', () => {
  const poems = ['巡尽沧海一轻翎', '铸星入轨泊云舱', '墨点云笺报错香', '云驿灯窗三两明', '弦痕叠作旧年书'];
  poems.forEach((poem, index) => {
    const context = resolveTopbarMessage({ ...input, homeTrackIndex: index })!;
    assert.equal(context.poem, poem);
    assert.equal(context.marker, String(index + 1).padStart(2, '0') + ' / 05');
    assert(context.location.startsWith('首页 / '));
  });
  assert.equal(resolveTopbarMessage({ ...input, homeTrackIndex: 999 })?.marker, '05 / 05');
  assert.equal(resolveTopbarMessage({ ...input, homeReady: false })?.ready, false);
});

test('editable copy and an empty friend list retain their actual meaning', () => {
  const copy = structuredClone(DEFAULT_PAGE_COPY);
  copy.blog.intro = '后台更新过的导语';
  copy.about.supportingText = '';
  assert.equal(resolveTopbarMessage({ ...input, copy, path: '/blog' })?.poem, copy.blog.intro);
  assert.equal(resolveTopbarMessage({ ...input, copy, homeTrackIndex: 1 })?.poem, '');
  assert.equal(resolveTopbarMessage({ ...input, homeTrackIndex: 3, friendsCount: 0 })?.poem, DEFAULT_PAGE_COPY.friends.intro);
});

test('article locations cannot inherit another article title during loading', () => {
  const detail = { path: '/blog/old', identity: 'article:old', label: '旧文章标题', marker: '阅读', ready: true };
  const pending = resolveTopbarMessage({ ...input, path: '/blog/new', detail })!;
  assert.equal(pending.location, '博客 / 文章加载中');
  assert.equal(pending.ready, false);
  const current = resolveTopbarMessage({ ...input, path: '/blog/new', detail: { ...detail, path: '/blog/new', identity: 'article:new', label: '一篇很长的真实中文文章标题' } })!;
  assert.equal(current.location, '博客 / 一篇很长的真实中文文章标题');
  assert.equal(current.identity, 'article:new');
  assert.equal(resolveTopbarMessage({ ...input, path: '/blog' })?.location, '博客 / 文章列表');
});

test('a release detail and the overview share a poem while keeping distinct positions', () => {
  const detail = { path: '/timeline', identity: 'release:v7.3.2', label: 'v7.3.2', marker: '详情', ready: true };
  const release = resolveTopbarMessage({ ...input, path: '/timeline', detail })!;
  assert.equal(release.location, '编年史 / v7.3.2');
  assert.equal(release.marker, '详情');
  assert.equal(release.poem, DEFAULT_PAGE_COPY.chronicle.coverIntro);
  const overview = resolveTopbarMessage({ ...input, path: '/timeline', detail: { ...detail, identity: 'timeline', label: '版本记录', marker: '总览' } })!;
  assert.notEqual(overview.identity, release.identity);
  assert.equal(overview.marker, '总览');
});

test('admin and login pages retain their own navigation', () => {
  assert.equal(resolveTopbarMessage({ ...input, path: '/admin-guanli' }), null);
  assert.equal(resolveTopbarMessage({ ...input, path: '/admin-guanli/login' }), null);
});

test('page cleanup cannot erase the next page context or the chosen cycling mode', () => {
  setActivePinia(createPinia());
  const store = useTopbarStore();
  store.autoplay = true;
  store.setDetail({ path: '/blog/new', identity: 'article:new', label: '新文章', marker: '阅读', ready: true });
  store.clearDetail('/blog/old');
  assert.equal(store.detail?.label, '新文章');
  store.clearDetail('/blog/new');
  assert.equal(store.detail, null);
  assert.equal(store.autoplay, true);
});
