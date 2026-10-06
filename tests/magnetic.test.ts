import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clamp,
  formatMagneticTranslate,
  MAGNETIC_DEFAULT_MAX_PULL,
  MAGNETIC_DEFAULT_STRENGTH,
  resolveMagneticPull,
  type MagneticRect,
} from '../src/utils/magnetic.ts';

const centered: MagneticRect = { left: 100, top: 50, width: 120, height: 40 };
// 中心 = (160, 70)

test('magnetic pull is zero at the element center', () => {
  const pull = resolveMagneticPull(160, 70, centered);
  assert.equal(pull.x, 0);
  assert.equal(pull.y, 0);
});

test('magnetic pull follows the pointer and uses default strength', () => {
  const pull = resolveMagneticPull(160 + 20, 70 + 10, centered);
  assert.ok(Math.abs(pull.x - 20 * MAGNETIC_DEFAULT_STRENGTH) < 1e-9);
  assert.ok(Math.abs(pull.y - 10 * MAGNETIC_DEFAULT_STRENGTH) < 1e-9);
});

test('magnetic pull clamps to maxPull on both axes', () => {
  const far = resolveMagneticPull(160 + 400, 70 - 400, centered);
  assert.equal(far.x, MAGNETIC_DEFAULT_MAX_PULL);
  assert.equal(far.y, -MAGNETIC_DEFAULT_MAX_PULL);

  const custom = resolveMagneticPull(160 + 400, 70 + 400, centered, { strength: 1, maxPull: 3 });
  assert.equal(custom.x, 3);
  assert.equal(custom.y, 3);
});

test('clamp rejects NaN and bounds ordinary values', () => {
  assert.equal(clamp(Number.NaN, -1, 1), 0);
  assert.equal(clamp(5, -1, 1), 1);
  assert.equal(clamp(-5, -1, 1), -1);
});

test('formatMagneticTranslate writes a CSS translate dual-axis literal', () => {
  assert.equal(formatMagneticTranslate({ x: 1.234, y: -2 }), '1.23px -2.00px');
});
