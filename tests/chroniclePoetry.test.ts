import assert from 'node:assert/strict';
import test from 'node:test';
import { chronicleYearPrelude } from '../src/utils/chroniclePoetry.ts';

test('the first two documented years carry distinct original preludes', () => {
  const first = chronicleYearPrelude('2025')!;
  const next = chronicleYearPrelude('2026')!;
  assert.equal(first.inscription, '二〇二五年 · 初卷');
  assert.equal(next.inscription, '二〇二六年 · 续章');
  assert.notEqual(first.poem, next.poem);
  for (const prelude of [first, next]) assert(prelude.poem.includes(prelude.highlight));
});

test('undated and invalid years receive no invented year or poem', () => {
  for (const year of ['unknown', '', '2026-10-11', '26', '0000', '未发布']) {
    assert.equal(chronicleYearPrelude(year), null);
  }
});

test('additional years receive their own inscription and a neutral continuation', () => {
  const future = chronicleYearPrelude('2027')!;
  const earlier = chronicleYearPrelude('2024')!;
  assert.equal(future.inscription, '二〇二七年 · 续页');
  assert.equal(earlier.inscription, '二〇二四年 · 续页');
  assert(future.poem.includes(future.highlight));
  assert.notEqual(future.poem, chronicleYearPrelude('2025')!.poem);
});
