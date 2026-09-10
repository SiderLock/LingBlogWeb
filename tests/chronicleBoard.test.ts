import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHRONICLE_COMMIT_META,
  chronicleKindLabel,
  commitTypeLabel,
  filterReleases,
  groupReleasesByYear,
  growReleaseWindow,
  releaseTypeFacets,
  releaseYear,
} from '../src/utils/chronicle.ts';
import type { ChronicleReleaseLike } from '../src/utils/chronicle.ts';
import type { TimelineEvent } from '../src/types/models.ts';

function release(
  id: string,
  date: string,
  kind: string,
  types: TimelineEvent['type'][],
  commitCount = types.length,
): ChronicleReleaseLike {
  return {
    id,
    version: id,
    kind,
    title: `${id} 标题`,
    summary: `${id} 摘要`,
    date,
    commitCount,
    typeCounts: types.map(type => ({ type, label: type, color: '', count: 1 })),
    events: [],
  };
}

test('year extraction is strict about the ISO prefix', () => {
  assert.equal(releaseYear('2026-09-10'), '2026');
  assert.equal(releaseYear(''), 'unknown');
  assert.equal(releaseYear('26-09-10'), 'unknown');
});

test('year grouping preserves incoming order and sums commits', () => {
  const groups = groupReleasesByYear([
    release('v2.0.0', '2026-03-01', 'major', ['feature', 'fix']),
    release('v1.9.0', '2026-01-04', 'minor', ['perf']),
    release('v1.8.0', '2025-12-20', 'patch', ['fix']),
    release('unreleased', '', 'unreleased', ['update']),
  ]);

  assert.deepEqual(groups.map(group => group.label), ['2026', '2025', '未标注日期']);
  assert.deepEqual(groups[0].releases.map(item => item.id), ['v2.0.0', 'v1.9.0']);
  assert.equal(groups[0].commitCount, 3);
  assert.equal(groups[1].commitCount, 1);
});

test('filters combine text, type and kind constraints', () => {
  const releases = [
    release('v5.13.5', '2026-09-09', 'patch', ['fix']),
    release('v5.13.0', '2026-08-30', 'minor', ['feature', 'perf']),
    release('v5.12.0', '2026-08-01', 'minor', ['feature']),
  ];

  const all = filterReleases(releases, { query: '', types: [], kinds: [] });
  assert.equal(all.length, 3);
  assert.notEqual(all, releases, 'an unfiltered pass still returns a fresh array');

  assert.deepEqual(
    filterReleases(releases, { query: '5.13', types: [], kinds: [] }).map(item => item.id),
    ['v5.13.5', 'v5.13.0'],
  );
  assert.deepEqual(
    filterReleases(releases, { query: '', types: ['fix'], kinds: [] }).map(item => item.id),
    ['v5.13.5'],
  );
  assert.deepEqual(
    filterReleases(releases, { query: '', types: [], kinds: ['minor'] }).map(item => item.id),
    ['v5.13.0', 'v5.12.0'],
  );
  assert.deepEqual(
    filterReleases(releases, { query: '摘要', types: ['feature'], kinds: ['minor'] }).map(item => item.id),
    ['v5.13.0', 'v5.12.0'],
  );
  assert.deepEqual(filterReleases(releases, { query: '不存在', types: [], kinds: [] }), []);
});

test('type facets count each release once and sort by popularity', () => {
  const facets = releaseTypeFacets([
    release('a', '2026-01-01', 'minor', ['feature', 'fix', 'fix']),
    release('b', '2026-01-02', 'patch', ['fix']),
    release('c', '2026-01-03', 'major', ['feature', 'perf']),
  ]);

  // 次数相同时按类型名定序，顺序与 Map 插入顺序无关
  assert.deepEqual(facets.map(facet => [facet.type, facet.count]), [['feature', 2], ['fix', 2], ['perf', 1]]);
  assert.equal(facets[0].label, CHRONICLE_COMMIT_META.feature.label);
  assert.equal(facets[0].color, CHRONICLE_COMMIT_META.feature.color);
  assert.equal(facets[1].label, CHRONICLE_COMMIT_META.fix.label);
  assert.equal(releaseTypeFacets([], 4).length, 0);
});

test('the progressive window grows in steps and clamps at the total', () => {
  assert.equal(growReleaseWindow(12, 140, 18), 30);
  assert.equal(growReleaseWindow(130, 140, 18), 140);
  assert.equal(growReleaseWindow(140, 140, 18), 140);
  assert.equal(growReleaseWindow(0, 5, 0), 1);
});

test('commit type labels fall back to the raw type instead of blank text', () => {
  assert.equal(commitTypeLabel('fix'), 'Fix');
  assert.equal(chronicleKindLabel('minor'), 'MINOR');
  assert.equal(chronicleKindLabel('experimental'), 'EXPERIMENTAL');
});
