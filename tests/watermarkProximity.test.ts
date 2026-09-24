import assert from 'node:assert/strict';
import test from 'node:test';
import {
  resolveLetterExitY,
  resolveLetterMorphStagger,
  resolveLetterRadius,
  resolveLetterTargets,
  resolveLetterWeight,
  resolvePlacementShiftRatio,
  resolvePlacementShiftY,
  resolveWaveDelayMs,
  resolveWatermarkTilt,
  WM_LETTER_EXIT_Y,
  WM_LETTER_RADIUS_RATIO,
  WM_MAX_LIFT_Y,
  WM_MAX_LIFT_Z,
  WM_MAX_TILT_X,
  WM_MAX_TILT_Y,
  WM_MORPH_STAGGER_MS,
  WM_PLACEMENT_RATIO,
  WM_WAVE_MS_PER_PX,
} from '../src/utils/watermarkProximity.ts';
import { TRACKS, resolveTrackConfig } from '../src/data/tracks.ts';

test('tilt is zero at center and saturates toward the edges', () => {
  assert.deepEqual(resolveWatermarkTilt(0.5, 0.5), { rotateX: 0, rotateY: 0 });

  const right = resolveWatermarkTilt(1, 0.5);
  assert.equal(right.rotateY, WM_MAX_TILT_Y);
  assert.equal(right.rotateX, 0);

  const bottom = resolveWatermarkTilt(0.5, 1);
  assert.equal(bottom.rotateX, -WM_MAX_TILT_X);
  assert.equal(bottom.rotateY, 0);

  // 越界输入被夹到边界，不会翻转出巨角
  const overshoot = resolveWatermarkTilt(3, -2);
  assert.equal(overshoot.rotateY, WM_MAX_TILT_Y);
  assert.equal(overshoot.rotateX, WM_MAX_TILT_X);

  // 非有限输入退回中心
  assert.deepEqual(resolveWatermarkTilt(Number.NaN, Number.POSITIVE_INFINITY), { rotateX: 0, rotateY: 0 });
});

test('letter weight falls off with distance and clamps to 0–1', () => {
  assert.equal(resolveLetterWeight(0, 40), 1);
  assert.equal(resolveLetterWeight(40, 40), 0);
  assert.equal(resolveLetterWeight(20, 40), 0.5);
  assert.equal(resolveLetterWeight(80, 40), 0);

  // 非法半径 / 非法距离 → 0，不产生 NaN 权重
  assert.equal(resolveLetterWeight(10, 0), 0);
  assert.equal(resolveLetterWeight(10, -1), 0);
  assert.equal(resolveLetterWeight(-5, 40), 0);
  assert.equal(resolveLetterWeight(Number.NaN, 40), 0);
});

test('letter radius scales with letter height', () => {
  assert.equal(resolveLetterRadius(100), 100 * WM_LETTER_RADIUS_RATIO);
  assert.equal(resolveLetterRadius(0), 0);
  assert.equal(resolveLetterRadius(-20), 0);
});

test('wave delay grows with horizontal distance from the click origin', () => {
  assert.equal(resolveWaveDelayMs(100, 100), 0);
  assert.equal(resolveWaveDelayMs(200, 100), 100 * WM_WAVE_MS_PER_PX);
  assert.equal(resolveWaveDelayMs(0, 100), 100 * WM_WAVE_MS_PER_PX);

  // 非法速率回退到默认，不出现 Infinity 延迟
  assert.equal(resolveWaveDelayMs(100, 0, Number.NaN), 100 * WM_WAVE_MS_PER_PX);
  assert.equal(resolveWaveDelayMs(100, 0, -3), 100 * WM_WAVE_MS_PER_PX);
});

test('targets collapse to zero when the pointer leaves', () => {
  const distances = [0, 10, 50, 999];
  const engaged = resolveLetterTargets(distances, 40, true);
  assert.equal(engaged[0], 1);
  assert.ok((engaged[1] ?? 0) > 0 && (engaged[1] ?? 0) < 1);
  assert.equal(engaged[2], 0);
  assert.equal(engaged[3], 0);

  const left = resolveLetterTargets(distances, 40, false);
  assert.deepEqual(left, [0, 0, 0, 0]);
});

test('lift budget constants stay within the designed visual range', () => {
  assert.equal(WM_MAX_LIFT_Z, 10);
  assert.equal(WM_MAX_LIFT_Y, 3);
  assert.equal(WM_MAX_TILT_X, 3);
  assert.equal(WM_MAX_TILT_Y, 4);
});

test('placement ratios keep the historical high/center/low anchor heights', () => {
  assert.equal(WM_PLACEMENT_RATIO.high, 0.4);
  assert.equal(WM_PLACEMENT_RATIO.center, 0.5);
  assert.equal(WM_PLACEMENT_RATIO.low, 0.63);

  // 浮点比例差用近似比较，避免 0.4-0.5 的 IEEE 误差误红
  assert.ok(Math.abs(resolvePlacementShiftRatio('high') - (-0.1)) < 1e-9);
  assert.equal(resolvePlacementShiftRatio('center'), 0);
  assert.ok(Math.abs(resolvePlacementShiftRatio('low') - 0.13) < 1e-9);

  assert.ok(Math.abs(resolvePlacementShiftY('high', 1000) - (-100)) < 1e-6);
  assert.equal(resolvePlacementShiftY('center', 1000), 0);
  assert.ok(Math.abs(resolvePlacementShiftY('low', 1000) - 130) < 1e-6);
  assert.equal(resolvePlacementShiftY('high', 0), 0);
});

test('letter morph stagger and exit direction drive the track handoff', () => {
  assert.equal(resolveLetterMorphStagger(0), 0);
  assert.equal(resolveLetterMorphStagger(3), 3 * WM_MORPH_STAGGER_MS);
  assert.equal(resolveLetterMorphStagger(-1), 0);

  // 下翻旧字上抛（负 Y），上翻旧字下沉（正 Y）
  assert.equal(resolveLetterExitY(1), -WM_LETTER_EXIT_Y);
  assert.equal(resolveLetterExitY(-1), WM_LETTER_EXIT_Y);
  assert.equal(resolveLetterExitY(0), -WM_LETTER_EXIT_Y);
  assert.equal(resolveLetterExitY(Number.NaN), -WM_LETTER_EXIT_Y);
});

test('every track declares watermark copy and a placement anchor', () => {
  assert.equal(TRACKS.length, 5);
  for (const track of TRACKS) {
    assert.ok(track.watermark.length > 0);
    assert.match(track.caption, /^TRACK 0\d · /);
    assert.ok(['high', 'center', 'low'].includes(track.placement));
  }
  // 与历史 HomeView 硬编码一致的高低节奏：高·低·高·低·中
  assert.deepEqual(TRACKS.map((t) => t.placement), ['high', 'low', 'high', 'low', 'center']);
  assert.equal(resolveTrackConfig(99).slug, 'chronicle');
  assert.equal(resolveTrackConfig(-3).slug, 'welcome');
});
