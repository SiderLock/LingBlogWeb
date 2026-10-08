import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clamp,
  formatViewportTransform,
  panBy,
  resetViewport,
  VIEWPORT_DEFAULT_SCALE,
  VIEWPORT_MAX_SCALE,
  VIEWPORT_MIN_SCALE,
  zoomAtPointer,
  zoomByStep,
  type ViewportState,
} from '../src/utils/mermaidViewport.ts';

test('zoom steps stay inside min/max and round-trip approximately', () => {
  let scale = VIEWPORT_DEFAULT_SCALE;
  for (let i = 0; i < 40; i += 1) scale = zoomByStep(scale, 1);
  assert.equal(scale, VIEWPORT_MAX_SCALE);

  scale = VIEWPORT_DEFAULT_SCALE;
  for (let i = 0; i < 40; i += 1) scale = zoomByStep(scale, -1);
  assert.equal(scale, VIEWPORT_MIN_SCALE);

  const up = zoomByStep(1, 1);
  const back = zoomByStep(up, -1);
  assert.ok(Math.abs(back - 1) < 1e-6);
});

test('panBy accumulates translation without touching scale', () => {
  const state: ViewportState = { scale: 1.5, x: 10, y: -4 };
  const next = panBy(state, 5, 6);
  assert.equal(next.scale, 1.5);
  assert.equal(next.x, 15);
  assert.equal(next.y, 2);
});

test('zoomAtPointer keeps the point under the cursor fixed', () => {
  const state: ViewportState = { scale: 1, x: 0, y: 0 };
  const stageW = 800;
  const stageH = 600;
  const pointerX = 600;
  const pointerY = 200;
  const next = zoomAtPointer(state, 2, pointerX, pointerY, stageW, stageH);

  const cx = stageW / 2;
  const cy = stageH / 2;
  const before = {
    x: (pointerX - cx - state.x) / state.scale,
    y: (pointerY - cy - state.y) / state.scale,
  };
  const after = {
    x: (pointerX - cx - next.x) / next.scale,
    y: (pointerY - cy - next.y) / next.scale,
  };
  assert.ok(Math.abs(before.x - after.x) < 1e-6);
  assert.ok(Math.abs(before.y - after.y) < 1e-6);
  assert.equal(next.scale, 2);
});

test('clamp rejects NaN and resetViewport returns identity', () => {
  assert.equal(clamp(Number.NaN, 0, 10), 0);
  assert.deepEqual(resetViewport(), { scale: VIEWPORT_DEFAULT_SCALE, x: 0, y: 0 });
});

test('formatViewportTransform emits a CSS transform literal', () => {
  const text = formatViewportTransform({ scale: 1.25, x: -12.345, y: 6 });
  assert.match(text, /^translate\(-12\.35px, 6\.00px\) scale\(1\.2500\)$/);
});
