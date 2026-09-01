import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getPublicTimelineEntries,
  mergeTimelineGitFacts,
  normalizeTimelineDocument,
  toTimelineEvent,
} from '../src/utils/timelineDocument.ts';

test('normalizes the legacy array without inventing SHA and preserves description fallback', () => {
  const document = normalizeTimelineDocument([
    {
      id: 2,
      date: '2026-08-02',
      title: 'v5.0.0 - 发布',
      description: '  旧记录详情  ',
      type: 'milestone',
      icon: 'rocket',
    },
    {
      id: 1,
      date: '2026-07-01',
      title: '历史记录',
      description: '',
      type: 'feature',
      icon: 'history',
    },
  ]);

  assert.equal(document.schemaVersion, 2);
  assert.equal(document.entries[0]?.git.sha, null);
  assert.equal(document.entries[0]?.git.source, 'legacy');
  assert.equal(document.entries[0]?.content.summary, '旧记录详情');
  assert.equal(document.entries[0]?.content.detail, '旧记录详情');
  assert.equal(document.entries[0]?.presentation.releaseId, 'v5.0.0');
  assert.equal(document.releases[0]?.id, 'v5.0.0');
  assert.deepEqual(toTimelineEvent(document.entries[0]), {
    id: '2', date: '2026-08-02', title: 'v5.0.0 - 发布', description: '旧记录详情', type: 'milestone', icon: 'rocket', releaseId: 'v5.0.0', gitSha: null,
  });
});

test('compacts legacy descriptions for card summaries while keeping full detail', () => {
  const description = '长说明'.repeat(120);
  const entry = normalizeTimelineDocument([{ id: 'long', date: '2026-01-01', title: '长记录', description, type: 'update', icon: 'history' }]).entries[0];
  assert.ok((entry?.content.summary?.length ?? 0) <= 240);
  assert.equal(entry?.content.summary?.endsWith('…'), true);
  assert.equal(entry?.content.detail?.length, description.length);
});

test('normalizes v2, filters hidden entries only for public consumers, and orders deterministically', () => {
  const document = normalizeTimelineDocument({
    schemaVersion: 2,
    meta: { title: '编年史', intro: '', currentReleaseId: null, lastGitSyncAt: null },
    releases: [],
    entries: [
      {
        id: 'b',
        git: { sha: 'bbbbbbb', subject: 'B', date: '2026-05-01', type: 'feature', source: 'git' },
        content: { title: 'B', summary: null, detail: '详情', highlights: [] },
        presentation: { releaseId: null, icon: 'history', featured: false, visibility: 'hidden' },
      },
      {
        id: 'a',
        git: { sha: 'aaaaaaa', subject: 'A', date: '2026-05-02', type: 'fix', source: 'git' },
        content: { title: 'A', summary: '摘要', detail: null, highlights: [] },
        presentation: { releaseId: null, icon: 'wrench', featured: true, visibility: 'public' },
      },
    ],
  });

  assert.deepEqual(document.entries.map(entry => entry.id), ['a', 'b']);
  assert.equal(getPublicTimelineEntries(document).length, 1);
  assert.equal(getPublicTimelineEntries(document)[0]?.id, 'a');
});

test('merges Git facts idempotently while preserving editorial fields and creating a release association', () => {
  const base = normalizeTimelineDocument([]);
  const first = mergeTimelineGitFacts(base, [{
    sha: 'a'.repeat(40),
    subject: 'release: v6.0.0 全站更新',
    date: '2026-08-17',
    type: 'milestone',
    releaseVersion: 'v6.0.0',
  }], { syncAt: '2026-08-17T12:00:00.000Z' });
  const edited = {
    ...first,
    entries: first.entries.map(entry => ({
      ...entry,
      content: { ...entry.content, summary: '后台摘要' },
      presentation: { ...entry.presentation, featured: true },
    })),
  };
  const second = mergeTimelineGitFacts(edited, [{
    sha: 'a'.repeat(40),
    subject: 'release: v6.0.0 全站更新',
    date: '2026-08-17',
    type: 'milestone',
    releaseVersion: 'v6.0.0',
  }], { syncAt: '2026-08-17T12:00:00.000Z' });

  assert.equal(second.entries.length, 1);
  assert.equal(second.entries[0]?.content.summary, '后台摘要');
  assert.equal(second.entries[0]?.presentation.featured, true);
  assert.equal(second.entries[0]?.presentation.releaseId, 'v6.0.0');
  assert.equal(second.releases.length, 1);
  assert.equal(second.meta.currentReleaseId, null);
  assert.equal(second.meta.lastGitSyncAt, '2026-08-17T12:00:00.000Z');
});

test('uses explicit entry mapping and rejects duplicate commit input', () => {
  const document = normalizeTimelineDocument([{
    id: '12', date: '2026-01-01', title: '旧', description: '旧', type: 'update', icon: 'history',
  }]);
  const merged = mergeTimelineGitFacts(document, [{
    sha: 'b'.repeat(40), subject: '更新', date: '2026-01-02', type: 'update',
  }], {
    legacyCommitMap: { 'entry:12': { shortSha: 'bbbbbbb', fullSha: 'b'.repeat(40), source: 'git-rev-parse' } },
    syncAt: '2026-01-02T00:00:00.000Z',
  });
  assert.equal(merged.entries.length, 1);
  assert.equal(merged.entries[0]?.id, '12');
  assert.equal(merged.entries[0]?.git.sha, 'b'.repeat(40));
  assert.equal(merged.entries[0]?.content.detail, '旧');

  assert.throws(() => mergeTimelineGitFacts(document, [
    { sha: 'c'.repeat(40), subject: '重复', date: '2026-01-03', type: 'update' },
    { sha: 'c'.repeat(40), subject: '重复', date: '2026-01-03', type: 'update' },
  ]), /duplicate sha/i);
});
