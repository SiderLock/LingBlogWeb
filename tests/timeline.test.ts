import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getMonthWindow,
  groupTimelineByMonth,
  normalizeTimelineEvent,
} from '../src/utils/timeline.ts';

test('normalizeTimelineEvent parses display fields and falls back unknown types', () => {
  assert.deepEqual(normalizeTimelineEvent({
    id: 7,
    date: ' 2024-02-03 ',
    title: '  一个节点  ',
    description: '说明',
    type: 'future-type',
    icon: 'history',
  }), {
    id: '7',
    date: '2024-02-03',
    title: '一个节点',
    description: '说明',
    type: 'update',
    icon: 'history',
    releaseId: null,
  });

  assert.deepEqual(normalizeTimelineEvent({
    id: '8',
    date: '2024-02-04',
    title: '缺省显示字段',
  }), {
    id: '8',
    date: '2024-02-04',
    title: '缺省显示字段',
    description: '',
    type: 'update',
    icon: 'history',
    releaseId: null,
  });
});

test('normalizeTimelineEvent rejects malformed records and impossible calendar dates', () => {
  assert.equal(normalizeTimelineEvent(null), null);
  assert.equal(normalizeTimelineEvent({ id: '1', date: '2024-02-30', title: '不存在' }), null);
  assert.equal(normalizeTimelineEvent({ id: '1', date: '2024/02/03', title: '格式错误' }), null);
  assert.equal(normalizeTimelineEvent({ id: '', date: '2024-02-03', title: '缺少 id' }), null);
  assert.equal(normalizeTimelineEvent({ id: '1', date: '2024-02-03', title: '' }), null);
});

test('normalizeTimelineEvent validates years below 100 without Date.UTC remapping', () => {
  assert.equal(normalizeTimelineEvent({
    id: '1', date: '0001-02-03', title: '早期节点', description: '', type: 'milestone', icon: 'flag',
  })?.date, '0001-02-03');
  assert.equal(normalizeTimelineEvent({
    id: '2', date: '0099-12-31', title: '世纪节点', description: '', type: 'milestone', icon: 'flag',
  })?.date, '0099-12-31');
});

test('groupTimelineByMonth derives active months, stable ordering, density, and quiet intervals', () => {
  const groups = groupTimelineByMonth([
    { id: '2', date: '2026-05-05', title: '同日较小', description: '', type: 'feature', icon: 'box' },
    { id: '10', date: '2026-05-05', title: '同日较大', description: '', type: 'feature', icon: 'box' },
    { id: '1', date: '2025-12-20', title: '旧节点', description: '', type: 'launch', icon: 'flag' },
    { id: '3', date: '2026-05-01', title: '较早节点', description: '', type: 'fix', icon: 'wrench' },
    { id: 'bad', date: '2026-02-30', title: '无效节点', description: '', type: 'feature', icon: 'box' },
  ]);

  assert.deepEqual(groups.map(group => group.key), ['2026-05', '2025-12']);
  assert.deepEqual(groups[0]?.events.map(event => event.id), ['10', '2', '3']);
  assert.equal(groups[0]?.eventCount, 3);
  assert.equal(groups[0]?.typeDensity.feature, 2);
  assert.equal(groups[0]?.typeDensity.fix, 1);
  assert.equal(groups[0]?.recentEvent.id, '10');
  assert.equal(groups[0]?.latestEvent.id, '10');
  assert.equal(groups[0]?.quietIntervals.some(interval => interval.from === '2025-12-20' && interval.to === '2026-05-01'), true);
  assert.equal(groups[0]?.quietIntervals[0]?.days, 131);
  assert.equal(groups[0]?.quietIntervals.every(interval => interval.from.slice(0, 7) !== interval.to.slice(0, 7)), true);
  assert.equal(groups[1]?.eventCount, 1);
});

test('groupTimelineByMonth excludes gaps between events in the same month', () => {
  const [month] = groupTimelineByMonth([
    { id: '2', date: '2024-06-28', title: '月末', description: '', type: 'update', icon: 'circle' },
    { id: '1', date: '2024-06-01', title: '月初', description: '', type: 'update', icon: 'circle' },
  ]);

  assert.deepEqual(month?.quietIntervals, []);
  assert.equal(month?.quietDays, 0);
});

test('getMonthWindow selects responsive counts and keeps the active month visible', () => {
  const months = groupTimelineByMonth([
    '2026-08-01', '2026-07-01', '2026-06-01', '2026-05-01',
    '2026-04-01', '2026-03-01', '2026-02-01', '2026-01-01',
  ].map((date, index) => ({
    id: String(index + 1), date, title: date, description: '', type: 'update', icon: 'circle',
  })));

  assert.equal(getMonthWindow(months, '2026-05', 1440).length, 6);
  assert.equal(getMonthWindow(months, '2026-05', 1024).length, 5);
  assert.equal(getMonthWindow(months, '2026-05', 390).length, 3);
  assert.equal(getMonthWindow(months, '2026-05', 390).some(month => month.key === '2026-05'), true);
  assert.equal(getMonthWindow(months, '2026-08', 1440)[0]?.key, '2026-08');
  assert.equal(getMonthWindow(months, '2026-01', 1440).at(-1)?.key, '2026-01');
  assert.deepEqual(getMonthWindow([], '2026-01', 1440), []);
});
