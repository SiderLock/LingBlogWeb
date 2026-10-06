import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatTiltParallax,
  formatTiltRotate,
  PARALLAX_DEFAULT_MAX,
  resolveTiltSample,
  TILT_DEFAULT_MAX,
  type TiltRect,
} from '../src/utils/tilt.ts';

const card: TiltRect = { left: 100, top: 50, width: 200, height: 100 };
// 中心 = (200, 100)

test('tilt sample is neutral at the card center', () => {
  const s = resolveTiltSample(200, 100, card);
  assert.equal(s.rx, 0);
  assert.equal(s.ry, 0);
  assert.equal(s.px, 0);
  assert.equal(s.py, 0);
});

test('tilt leans toward the pointer edge and parallax runs opposite', () => {
  const s = resolveTiltSample(300, 100, card); // 右缘
  assert.ok(s.ry > 0, 'right edge should rotateY positive');
  assert.equal(s.rx, 0);
  assert.ok(s.px < 0, 'cover drifts opposite to pointer');

  const down = resolveTiltSample(200, 150, card); // 下缘
  assert.ok(down.rx < 0, 'bottom edge should rotateX negative');
  assert.ok(down.py < 0);
});

test('tilt angle clamps to maxTilt and parallax to maxParallax', () => {
  const far = resolveTiltSample(5000, -5000, card);
  assert.equal(far.ry, TILT_DEFAULT_MAX);
  assert.equal(far.rx, TILT_DEFAULT_MAX);
  assert.ok(Math.abs(far.px) <= PARALLAX_DEFAULT_MAX + 1e-9);
  assert.ok(Math.abs(far.py) <= PARALLAX_DEFAULT_MAX + 1e-9);

  const custom = resolveTiltSample(400, 200, card, {
    maxTilt: 2,
    maxParallax: 3,
    parallaxDepth: 1,
  });
  assert.equal(custom.ry, 2);
  assert.equal(custom.rx, -2);
  assert.ok(Math.abs(custom.px) <= 3 + 1e-9);
});

test('zero-size rect does not produce NaN', () => {
  const s = resolveTiltSample(10, 10, { left: 0, top: 0, width: 0, height: 0 }, { maxTilt: 4, maxParallax: 2 });
  assert.equal(Number.isFinite(s.rx), true);
  assert.equal(Number.isFinite(s.ry), true);
  assert.equal(Number.isFinite(s.px), true);
  assert.equal(Number.isFinite(s.py), true);
});

test('formatters emit CSS angle and length literals', () => {
  const s = resolveTiltSample(300, 150, card, { maxTilt: 6, maxParallax: 10, parallaxDepth: 0.2 });
  const rot = formatTiltRotate(s);
  const par = formatTiltParallax(s);
  assert.match(rot.rx, /^-?\d+\.\d{2}deg$/);
  assert.match(rot.ry, /^-?\d+\.\d{2}deg$/);
  assert.match(par.x, /^-?\d+\.\d{2}px$/);
  assert.match(par.y, /^-?\d+\.\d{2}px$/);
});
