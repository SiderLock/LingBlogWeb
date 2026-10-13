import assert from 'node:assert/strict';
import test from 'node:test';
import { validatePostPayload, withoutPostContent } from '../server/validation/posts.ts';

test('文章输入验证保留明确的 false 和空正文，忽略伪造的时间和字数', () => {
  const result = validatePostPayload({ title: ' 标题 ', content: '', published: false, tags: [' Vue ', 'Vue', ''], wordCount: 999, createdAt: 'fake' }, true);
  assert.deepEqual(result, { ok: true, value: { title: '标题', content: '', published: false, tags: ['Vue'] } });
  assert.deepEqual(validatePostPayload({ published: false }), { ok: true, value: { published: false } });
  for (const invalid of [null, [], { title: ' ' }, { title: 3 }, { content: {} }, { published: 'false' }, { tags: [1] }]) {
    assert.equal(validatePostPayload(invalid).ok, false);
  }
  assert.equal(validatePostPayload({}, true).ok, false);
});

test('文章索引剥离历史正文且不修改原对象', () => {
  const original = { slug: 'demo', title: '文章', content: '长正文'.repeat(1000) };
  assert.deepEqual(withoutPostContent(original), { slug: 'demo', title: '文章' });
  assert.equal(original.content.length, 3000);
});
