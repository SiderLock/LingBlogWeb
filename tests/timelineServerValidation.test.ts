import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  mergeTimelinePatch,
  normalizeTimelineDocument,
  validateTimelineDocument,
  validateTimelinePatch,
} from '../server/validation/timeline.ts';

function document() {
  return normalizeTimelineDocument({
    schemaVersion: 2,
    meta: { title: '网站编年史', intro: '', currentReleaseId: 'v5.0.0', lastGitSyncAt: '2026-08-17T00:00:00.000Z' },
    releases: [{ id: 'v5.0.0', version: 'v5.0.0', kind: 'major', date: '2026-08-17', title: '发布', summary: null, commit: null, featured: true }],
    entries: [{
      id: '1',
      git: { sha: 'a'.repeat(40), subject: 'release: v5.0.0', date: '2026-08-17', type: 'milestone', source: 'git' },
      content: { title: '发布', summary: '旧摘要', detail: null, highlights: [] },
      presentation: { releaseId: 'v5.0.0', icon: 'rocket', featured: true, visibility: 'public' },
    }],
  });
}

test('当前入册的编年史能够通过正式接口校验', () => {
  const actual = JSON.parse(readFileSync(new URL('../data/timeline.json', import.meta.url), 'utf8'));
  const result = validateTimelineDocument(actual);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
});

test('server document validation accepts v2 and legacy arrays but rejects unsafe or unknown fields', () => {
  assert.equal(validateTimelineDocument(document()).ok, true);
  assert.equal(validateTimelineDocument([{ id: '1', date: '2026-01-01', title: '旧', description: '说明', type: 'update', icon: 'history' }]).ok, true);
  assert.equal(validateTimelineDocument({ ...document(), unknown: true }).ok, false);
  assert.equal(validateTimelineDocument({ ...document(), entries: [{ ...document().entries[0], content: { ...document().entries[0].content, detail: '<script>x</script>' } }] }).ok, false);
  assert.equal(validateTimelineDocument({ ...document(), entries: [{ ...document().entries[0], git: { ...document().entries[0].git, sha: 'a'.repeat(40).toUpperCase() } }] }).ok, false);
});

test('server legacy normalization keeps long descriptions in detail and bounds card summaries', () => {
  const description = '旧详情'.repeat(160);
  const result = validateTimelineDocument([{ id: 'long', date: '2026-01-01', title: '旧记录', description, type: 'update', icon: 'history' }]);
  assert.equal(result.ok, true);
  assert.ok((result.value?.entries[0]?.content.summary?.length ?? 0) <= 240);
  assert.equal(result.value?.entries[0]?.content.detail?.length, description.length);
});

test('patch validation enforces one scope and preserves file-safe editorial fields', () => {
  const current = document();
  const payload = {
    baseSchemaVersion: 2,
    baseLastGitSyncAt: current.meta.lastGitSyncAt,
    scope: 'release:v5.0.0',
    patch: { release: { id: 'v5.0.0', title: '  新标题  ' }, entries: [{ id: '1', content: { summary: '  新摘要 ' } }] },
  };
  assert.equal(validateTimelinePatch(payload, current).ok, true);
  assert.equal(validateTimelinePatch({ ...payload, patch: { meta: { title: '越权' } } }, current).ok, false);
  assert.equal(validateTimelinePatch({ ...payload, patch: { entries: [{ id: 'missing', content: { summary: 'x' } }] } }, current).ok, false);
  assert.equal(validateTimelinePatch({ ...payload, scope: 'month:2025-01' }, current).ok, false);
});

test('patch merge trims and keeps omitted values while explicit empty values clear fields', () => {
  const current = document();
  const result = mergeTimelinePatch(current, {
    release: { id: 'v5.0.0', title: '新标题' },
    entries: [{ id: '1', content: { summary: '' }, presentation: { featured: false } }],
  });
  assert.equal(result.releases[0].title, '新标题');
  assert.equal(result.entries[0].content.summary, '');
  assert.equal(result.entries[0].presentation.featured, false);
  assert.equal(result.entries[0].content.detail, null);
});
