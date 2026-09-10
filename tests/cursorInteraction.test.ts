import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyCursorTarget,
  CURSOR_CHARGE_START_MS,
  CURSOR_DISABLED_SELECTOR,
  CURSOR_IDLE_BREATH_MS,
  CURSOR_INTERACTIVE_SELECTOR,
  CURSOR_SELECT_DRAG_THRESHOLD,
  CURSOR_SHAPE_MAX_STRETCH,
  CURSOR_SPOTLIGHT_SELECTOR,
  CURSOR_TEXT_SELECTOR,
  isCursorIdle,
  isSelectionDrag,
  resolveChargeProgress,
  resolveClickKind,
  resolveCursorShape,
} from '../src/utils/cursorInteraction.ts';

type Bucket = 'interactive' | 'text' | 'spotlight' | 'disabled';

const BUCKET_SELECTORS: Record<Bucket, string> = {
  interactive: CURSOR_INTERACTIVE_SELECTOR,
  text: CURSOR_TEXT_SELECTOR,
  spotlight: CURSOR_SPOTLIGHT_SELECTOR,
  disabled: CURSOR_DISABLED_SELECTOR,
};

/** 最小 Element 替身：按整条选择器命中某一组语义桶。 */
function fakeTarget(buckets: Bucket[]): { closest: (selector: string) => Element | null } {
  return {
    closest: (selector: string) => (
      buckets.some(bucket => selector === BUCKET_SELECTORS[bucket]) ? ({} as Element) : null
    ),
  };
}

test('cursor target classification follows disabled > interactive > spotlight > text', () => {
  assert.equal(classifyCursorTarget(null), 'default');
  assert.equal(classifyCursorTarget(fakeTarget([])), 'default');
  assert.equal(classifyCursorTarget(fakeTarget(['interactive'])), 'hover');
  assert.equal(classifyCursorTarget(fakeTarget(['spotlight'])), 'spotlight');
  assert.equal(classifyCursorTarget(fakeTarget(['text'])), 'text');
  // 禁用态优先级最高：即使同时是按钮也退回默认
  assert.equal(classifyCursorTarget(fakeTarget(['interactive', 'disabled'])), 'default');
  // 可交互元素包裹文本时按可交互处理
  assert.equal(classifyCursorTarget(fakeTarget(['interactive', 'text'])), 'hover');
  assert.equal(classifyCursorTarget(fakeTarget(['spotlight', 'text'])), 'spotlight');
});

test('click kind maps each cursor state onto its feedback strength', () => {
  assert.equal(resolveClickKind('hover'), 'action');
  assert.equal(resolveClickKind('spotlight'), 'surface');
  assert.equal(resolveClickKind('text'), 'text');
  assert.equal(resolveClickKind('default'), 'blank');
});

test('cursor shaping stays round at rest and stretches along motion', () => {
  assert.deepEqual(resolveCursorShape(0, 0), { angle: 0, stretch: 0, speed: 0 });

  const rightward = resolveCursorShape(30, 0);
  assert.equal(rightward.angle, 0);
  assert.ok(rightward.stretch > 0.15 && rightward.stretch <= CURSOR_SHAPE_MAX_STRETCH);

  assert.equal(resolveCursorShape(0, 30).angle, 90);
  assert.equal(resolveCursorShape(-30, 0).angle, 180);

  // 极快位移被饱和：不会把圆环拉成一根线
  assert.equal(resolveCursorShape(6000, 0).stretch, CURSOR_SHAPE_MAX_STRETCH);
  assert.ok(resolveCursorShape(60, 0).stretch >= resolveCursorShape(6, 0).stretch);
});

test('charge progress only starts after the hold threshold', () => {
  assert.equal(resolveChargeProgress(0), 0);
  assert.equal(resolveChargeProgress(CURSOR_CHARGE_START_MS), 0);
  assert.ok(resolveChargeProgress(700) > 0.4);
  assert.equal(resolveChargeProgress(99999), 1);
});

test('idle breathing and selection drag use their own thresholds', () => {
  assert.equal(isCursorIdle(CURSOR_IDLE_BREATH_MS - 1), false);
  assert.equal(isCursorIdle(CURSOR_IDLE_BREATH_MS), true);

  assert.equal(isSelectionDrag('text', true, CURSOR_SELECT_DRAG_THRESHOLD), true);
  assert.equal(isSelectionDrag('text', true, CURSOR_SELECT_DRAG_THRESHOLD - 1), false);
  assert.equal(isSelectionDrag('text', false, 100), false);
  assert.equal(isSelectionDrag('hover', true, 100), false);
});
