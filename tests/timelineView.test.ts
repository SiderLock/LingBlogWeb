import assert from 'node:assert/strict';
import test from 'node:test';
import { groupTimelineByMonth } from '../src/utils/timeline.ts';
import {
  parseTimelineRestoration,
  readTimelineEventQuery,
  resolveTimelineEntryState,
  serializeTimelineRestoration,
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
