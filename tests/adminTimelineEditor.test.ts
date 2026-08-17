import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const source = fs.readFileSync(new URL('../src/views/admin/AdminTimelineEditor.vue', import.meta.url), 'utf8');

test('admin timeline editor exposes the v2 read-only Git and editable content contract', () => {
  assert.match(source, /DOCUMENT V2/);
  assert.match(source, /Git 事实只读/);
  assert.match(source, /releaseGroups/);
  assert.match(source, /baseLastGitSyncAt/);
  assert.match(source, /const scope = 'meta'/);
  assert.match(source, /release:\$\{group\.id\}/);
  assert.match(source, /presentation\.visibility/);
  assert.match(source, /Keep draft untouched on failure/);
});

test('admin timeline editor has the concrete route and month-scoped legacy save path', () => {
  const router = fs.readFileSync(new URL('../src/router/index.ts', import.meta.url), 'utf8');
  const workspace = fs.readFileSync(new URL('../src/utils/adminWorkspace.ts', import.meta.url), 'utf8');
  assert.match(router, /path: '\/admin-guanli\/timeline'/);
  assert.match(router, /name: 'AdminTimeline'/);
  assert.match(workspace, /id: 'timeline'/);
  assert.match(workspace, /name: 'AdminTimeline'/);
});
