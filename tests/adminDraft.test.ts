import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { cloneDraft, sameDraft, reconcileDraft, reconcileTimelineSave, timelineScopeDraft } from '../src/utils/adminDraft.ts';
import type { TimelineDocument } from '../src/types/models.ts';

test('保存回应接纳归一化结果，保留保存途中继续输入的字段与空值', () => {
  const sent = { title: '旧标题', nested: { text: '发送内容', enabled: true }, tags: ['旧标签'] };
  const current = { title: '', nested: { text: '发送内容', enabled: false }, tags: [] as string[] };
  const saved = { title: '旧标题', nested: { text: '服务端归一化', enabled: true }, tags: ['旧标签'] };
  assert.deepEqual(reconcileDraft(current, sent, saved), { title: '', nested: { text: '服务端归一化', enabled: false }, tags: [] });
  assert.equal(sameDraft({ a: 1, b: 2 }, { b: 2, a: 1 }), true);
  assert.equal(sameDraft(['a', 'b'], ['b', 'a']), false);
  assert.equal(sameDraft(undefined, ''), false);
});

test('保存后删除服务端移除的旧字段，同时保留本地新增与删除', () => {
  assert.deepEqual(reconcileDraft<Record<string, unknown>>(
    { title: 'same', added: 'new' }, { title: 'same', removed: 'old', obsolete: undefined }, { title: 'normalized', removed: 'old' },
  ), { title: 'normalized', added: 'new' });
});

test('保存一个版本时保留另一版本和总述草稿，Git 事实始终来自服务端', () => {
  const original = JSON.parse(readFileSync(new URL('../data/timeline.json', import.meta.url), 'utf8')) as TimelineDocument;
  const submitted = cloneDraft(original);
  const current = cloneDraft(submitted);
  const saved = cloneDraft(submitted);
  const [first, second] = current.releases;
  assert.ok(first && second);
  const scope = `release:${first.id}`;
  first.title = '保存途中继续编辑';
  second.title = '另一版本未保存';
  current.meta.title = '未保存的总述';
  const entry = current.entries.find(item => item.presentation.releaseId === second.id)!;
  assert.ok(entry);
  entry.content.title = '其他分组的内容';
  entry.git.sha = '本地不可信事实';
  const next = reconcileTimelineSave(current, submitted, saved, scope, new Set(['meta', scope, `release:${second.id}`]));
  assert.equal(next.releases[0]!.title, first.title);
  assert.equal(next.releases[1]!.title, second.title);
  assert.equal(next.meta.title, current.meta.title);
  assert.equal(next.entries.find(item => item.id === entry.id)!.content.title, entry.content.title);
  assert.notEqual(next.entries.find(item => item.id === entry.id)!.git.sha, entry.git.sha);
  assert.equal(sameDraft(timelineScopeDraft(next, scope), timelineScopeDraft(saved, scope)), false);
  const clean = reconcileTimelineSave(submitted, submitted, saved, scope, new Set([scope]));
  assert.equal(sameDraft(timelineScopeDraft(clean, scope), timelineScopeDraft(saved, scope)), true);
});
