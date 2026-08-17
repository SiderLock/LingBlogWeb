import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolve } from 'node:path';
import { groupTimelineByMonth } from '../src/utils/timeline.ts';
import {
  parseTimelineRestoration,
  readTimelineEventQuery,
  resolveTimelineEntryState,
  serializeTimelineRestoration,
  splitTimelineHighlight,
  shiftTimelineMonth,
} from '../src/utils/timelineView.ts';

const months = groupTimelineByMonth([
  { id: '3', date: '2026-08-03', title: '八月事件', description: '', type: 'feature', icon: 'box' },
  { id: '2', date: '2026-05-02', title: '五月事件', description: '', type: 'fix', icon: 'wrench' },
  { id: '1', date: '2025-12-01', title: '十二月事件', description: '', type: 'launch', icon: 'rocket' },
]);

test('timeline entry starts at cover and opens a valid event detail', () => {
  assert.deepEqual(resolveTimelineEntryState(months, undefined), {
    stage: 'cover', event: null, monthKey: '2026-08', invalidEventId: null,
  });
  const detail = resolveTimelineEntryState(months, '2');
  assert.equal(detail.stage, 'detail');
  assert.equal(detail.event?.title, '五月事件');
  assert.equal(detail.monthKey, '2026-05');
  assert.equal(detail.invalidEventId, null);
});

test('invalid and array queries fail closed so the view can remove the query', () => {
  assert.equal(readTimelineEventQuery([' 2 ', '3']), '2');
  const invalid = resolveTimelineEntryState(months, 'missing', '2026-05');
  assert.equal(invalid.stage, 'cover');
  assert.equal(invalid.event, null);
  assert.equal(invalid.invalidEventId, 'missing');
  assert.equal(readTimelineEventQuery('  '), null);
});

test('month navigation clamps at both active-month boundaries', () => {
  assert.equal(shiftTimelineMonth(months, '2026-08', 1), '2026-05');
  assert.equal(shiftTimelineMonth(months, '2025-12', 1), '2025-12');
  assert.equal(shiftTimelineMonth(months, 'unknown', 1), '2026-05');
  assert.equal(shiftTimelineMonth([], 'unknown', 1), '');
});

test('restoration keeps month, focus, and scroll while rejecting malformed storage', () => {
  const encoded = serializeTimelineRestoration({ monthKey: '2026-05', eventId: '2', focusId: 'timeline-card-2', scrollY: 128.7 });
  assert.deepEqual(parseTimelineRestoration(encoded), {
    monthKey: '2026-05', eventId: '2', focusId: 'timeline-card-2', scrollY: 129,
  });
  assert.equal(parseTimelineRestoration('{bad json'), null);
  assert.equal(parseTimelineRestoration(JSON.stringify({ monthKey: '', scrollY: 4 })), null);
  assert.deepEqual(parseTimelineRestoration(JSON.stringify({ monthKey: '2026-05', scrollY: -5 })), {
    monthKey: '2026-05', scrollY: 0,
  });
});

test('title highlight splits safely and preserves original order when absent', () => {
  assert.deepEqual(splitTimelineHighlight('Life & Code Commits_', 'Code'), [
    { text: 'Life & ', highlighted: false },
    { text: 'Code', highlighted: true },
    { text: ' Commits_', highlighted: false },
  ]);
  assert.deepEqual(splitTimelineHighlight('Life & Code Commits_', 'Missing'), [
    { text: 'Life & Code Commits_', highlighted: false },
  ]);
  assert.deepEqual(splitTimelineHighlight('', 'Code'), [{ text: '', highlighted: false }]);
});

test('chronicle components expose the full string exchange, lift, and quiet-empty states', () => {
  const root = resolve(import.meta.dirname, '..');
  const view = readFileSync(resolve(root, 'src/views/TimelineView.vue'), 'utf8');
  const cover = readFileSync(resolve(root, 'src/components/chronicle/ArchiveCover.vue'), 'utf8');
  const score = readFileSync(resolve(root, 'src/components/chronicle/ScoreTimeline.vue'), 'utf8');
  const detail = readFileSync(resolve(root, 'src/components/chronicle/TimelineEventDetail.vue'), 'utf8');
  const card = readFileSync(resolve(root, 'src/components/chronicle/TimelineEventCard.vue'), 'utf8');

  assert.match(cover, /archive-cover__entry-string/);
  assert.match(view, /timeline-view__kinetic-string/);
  assert.match(view, /data-stage='opening'/);
  assert.match(view, /data-stage='closing'/);
  assert.match(score, /score-timeline--opening/);
  assert.match(score, /score-timeline__string--central/);
  assert.match(score, /score-timeline--compressing/);
  assert.match(view, /sourceRestoration/);
  assert.match(view, /source\.scrollY/);
  assert.match(card, /timeline-event-card--lifting/);
  assert.match(score, /score-timeline__empty/);
  assert.match(cover, /archive-cover__empty/);
  assert.match(view, /timeline-view__kinetic-string \{ transition: none; transform: none; \}/);
  assert.match(detail, /months: readonly TimelineMonth\[\]/);
  assert.match(detail, /timeline-event-detail__month-nav/);
  assert.match(detail, /emit\('select-month'/);
  assert.match(view, /selectDetailMonth/);
});
