import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ARTICLE_SLUG_MAX_LENGTH,
  createHeadingIds,
  slugifyHeading,
} from '../src/utils/articleSlug.ts';

test('heading slugs keep CJK, drop punctuation and collapse separators', () => {
  assert.equal(slugifyHeading('第一节 标题'), '第一节-标题');
  assert.equal(slugifyHeading('Hello, World!'), 'hello-world');
  assert.equal(slugifyHeading('  --前后有分隔符--  '), '前后有分隔符');
  assert.equal(slugifyHeading('多  个    空格'), '多-个-空格');
  assert.equal(slugifyHeading('v5.13.0 发布'), 'v5-13-0-发布');
  assert.equal(slugifyHeading(''), '');
  assert.equal(slugifyHeading('   '), '');
  assert.equal(slugifyHeading('!!!'), '');
});

test('over-long headings are truncated without a trailing separator', () => {
  const long = `${'a'.repeat(ARTICLE_SLUG_MAX_LENGTH)}-尾`;
  const slug = slugifyHeading(long);
  assert.ok(slug.length <= ARTICLE_SLUG_MAX_LENGTH, `${slug.length}`);
  assert.doesNotMatch(slug, /-$/);
});

test('existing ids win and duplicates are disambiguated', () => {
  const ids = createHeadingIds([
    { id: '', text: '安装' },
    { id: 'custom-anchor', text: '配置' },
    { id: '', text: '安装' },
    { id: '', text: '' },
  ]);

  assert.deepEqual(ids, ['安装', 'custom-anchor', '安装-2', 'section-4']);
  assert.equal(new Set(ids).size, ids.length, '生成的 id 必须互不重复');
});

test('a hand-written id that collides with a generated one falls back to the text slug', () => {
  const ids = createHeadingIds([
    { id: '', text: '安装' },
    { id: '安装', text: '重复的手写 id' },
  ]);
  // 手写 id 已被占用时退回标题 slug，而不是硬拼接出一个指向不明的锚点
  assert.deepEqual(ids, ['安装', '重复的手写-id']);
});

test('slug generation is stable across repeated runs', () => {
  const headings = [
    { id: '', text: '第一节 标题' },
    { id: '', text: '第二节 标题' },
  ];
  assert.deepEqual(createHeadingIds(headings), createHeadingIds(headings));
});
