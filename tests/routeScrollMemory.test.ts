import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findRouteScroll,
  normalizeScrollY,
  rememberRouteScroll,
  resolveScrollTarget,
  ROUTE_SCROLL_MIN_THRESHOLD,
} from '../src/utils/routeScrollMemory.ts';

test('scroll positions are normalized and reject unusable values', () => {
  assert.equal(normalizeScrollY(128.7), 129);
  assert.equal(normalizeScrollY(-40), 0);
  assert.equal(normalizeScrollY(Number.NaN), 0);
  assert.equal(normalizeScrollY(Number.POSITIVE_INFINITY), 0);
  assert.equal(normalizeScrollY('320'), 0);
});

test('remembering keeps the newest first and refreshes existing keys', () => {
  let entries = rememberRouteScroll([], '/blog', 640);
  entries = rememberRouteScroll(entries, '/timeline', 1200);
  entries = rememberRouteScroll(entries, '/blog', 700);

  assert.deepEqual(entries.map(entry => entry.key), ['/blog', '/timeline']);
  assert.equal(findRouteScroll(entries, '/blog'), 700);
  assert.equal(findRouteScroll(entries, '/timeline'), 1200);
  assert.equal(findRouteScroll(entries, '/missing'), null);
});

test('scrolling back to the top invalidates a stale entry', () => {
  const entries = rememberRouteScroll(
    rememberRouteScroll([], '/blog', 900),
    '/blog',
    ROUTE_SCROLL_MIN_THRESHOLD - 1,
  );
  assert.equal(findRouteScroll(entries, '/blog'), null);
  assert.deepEqual(entries, []);
});

test('the memory table is bounded and drops the oldest routes', () => {
  let entries = rememberRouteScroll([], '/keep', 500, 3);
  entries = rememberRouteScroll(entries, '/a', 100, 3);
  entries = rememberRouteScroll(entries, '/b', 100, 3);
  entries = rememberRouteScroll(entries, '/c', 100, 3);

  assert.equal(entries.length, 3);
  assert.deepEqual(entries.map(entry => entry.key), ['/c', '/b', '/a']);
  assert.equal(findRouteScroll(entries, '/keep'), null);
});

test('an empty key never enters the table', () => {
  assert.deepEqual(rememberRouteScroll([], '', 400), []);
});

test('target resolution prefers the browser position, then memory, then the top', () => {
  const entries = rememberRouteScroll([], '/blog', 512);

  assert.equal(resolveScrollTarget(entries, '/blog', 980), 980);
  assert.equal(resolveScrollTarget(entries, '/blog', null), 512);
  assert.equal(resolveScrollTarget(entries, '/timeline', null), 0);
});
