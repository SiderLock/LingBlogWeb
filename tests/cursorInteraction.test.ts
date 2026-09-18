import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyCursorTarget,
  CURSOR_CHARGE_FULL_MS,
  CURSOR_CHARGE_ROLLBACK_MS,
  CURSOR_CHARGE_START_MS,
  CURSOR_DISABLED_SELECTOR,
  CURSOR_EGG_HOLD_MS,
  CURSOR_EGG_KINDS,
  CURSOR_EGG_KAOMOJI_POOL,
  CURSOR_IDLE_BREATH_MS,
  CURSOR_INTERACTIVE_SELECTOR,
  CURSOR_KAOMOJI_GAP_MS,
  CURSOR_KAOMOJI_MIN_PROGRESS,
  CURSOR_KAOMOJI_POOL,
  CURSOR_SELECT_DRAG_THRESHOLD,
  CURSOR_SHAPE_MAX_STRETCH,
  CURSOR_SPOTLIGHT_SELECTOR,
  CURSOR_TEXT_SELECTOR,
  isCursorIdle,
  isSelectionDrag,
  pickEggKind,
  resolveChargeProgress,
  resolveClickKind,
  resolveCursorShape,
  resolveEggProgress,
  resolveKaomojiCount,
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

test('egg charge starts only after the ring is full', () => {
  assert.equal(resolveEggProgress(CURSOR_CHARGE_FULL_MS), 0);
  assert.equal(resolveEggProgress(CURSOR_CHARGE_FULL_MS - 1), 0);
  assert.ok(resolveEggProgress(CURSOR_CHARGE_FULL_MS + CURSOR_EGG_HOLD_MS / 2) > 0.4);
  assert.equal(resolveEggProgress(CURSOR_CHARGE_FULL_MS + CURSOR_EGG_HOLD_MS), 1);
  assert.equal(resolveEggProgress(99999), 1, '按住不放不应越过 1');
});

test('kaomoji count scales with rollback window and release progress', () => {
  // 满格松手 = 回退时长 ÷ 间隔
  assert.equal(
    resolveKaomojiCount(1),
    Math.round(Math.floor(CURSOR_CHARGE_ROLLBACK_MS / CURSOR_KAOMOJI_GAP_MS)),
  );
  // 半格松手约一半
  const half = resolveKaomojiCount(0.5);
  const full = resolveKaomojiCount(1);
  assert.ok(half > 0 && half < full, `半格应介于 0 与满格之间，实得 ${half}`);
  // 短按不冒：低于阈值一律 0，避免快点的按下态甩出一串
  assert.equal(resolveKaomojiCount(CURSOR_KAOMOJI_MIN_PROGRESS - 0.01), 0);
  assert.equal(resolveKaomojiCount(0), 0);
  // 只要越过阈值就至少冒一个
  assert.ok(resolveKaomojiCount(CURSOR_KAOMOJI_MIN_PROGRESS) >= 1);
  // 回退时长为 0（旧行为）时不该冒出任何东西
  assert.equal(resolveKaomojiCount(1, 0, CURSOR_KAOMOJI_GAP_MS), 0);
});

test('egg kind is random but never repeats the previous one', () => {
  // 随机源固定时也应覆盖到池内所有形态
  const seen = new Set<string>();
  let previous = null as null | (typeof CURSOR_EGG_KINDS)[number];
  for (let i = 0; i < 40; i += 1) {
    const kind = pickEggKind(previous);
    assert.ok(CURSOR_EGG_KINDS.includes(kind), `未知形态 ${kind}`);
    assert.notEqual(kind, previous, '不该连着出同一种——连撞会让随机显得没生效');
    seen.add(kind);
    previous = kind;
  }
  assert.equal(seen.size, CURSOR_EGG_KINDS.length, '三种都应出现过');
});

test('kaomoji pools stay non-empty and free of duplicates', () => {
  assert.ok(CURSOR_KAOMOJI_POOL.length >= 20, `日常颜文字库偏少：${CURSOR_KAOMOJI_POOL.length}`);
  assert.ok(CURSOR_EGG_KAOMOJI_POOL.length >= 4);
  assert.equal(new Set(CURSOR_KAOMOJI_POOL).size, CURSOR_KAOMOJI_POOL.length, '日常库不应有重复项');
  for (const k of [...CURSOR_KAOMOJI_POOL, ...CURSOR_EGG_KAOMOJI_POOL]) {
    assert.equal(typeof k, 'string');
    assert.ok(k.trim().length > 0, '空颜文字会让节点看不见');
  }
});
