import assert from 'node:assert/strict';
import test from 'node:test';
import { HOME_TRACK_LAYOUT } from '../src/utils/homeLayout.ts';
import { clampTrackIndex, resolveTrackIndex } from '../src/composables/useKineticScroll.ts';

test('home track layout keeps the confirmed five-track composition', () => {
  assert.deepEqual(HOME_TRACK_LAYOUT, {
    hero: 'open-editorial',
    about: 'a1-a2',
    blog: '65-35',
    friends: 'relationship-network',
    chronicle: 'archive-entry',
  });
});

test('kinetic track helpers resolve hashes and clamp programmatic navigation', () => {
  assert.equal(resolveTrackIndex('#profile'), 1);
  assert.equal(resolveTrackIndex('chronicle'), 4);
  assert.equal(resolveTrackIndex('#unknown'), 0);
  assert.equal(clampTrackIndex(-1), 0);
  assert.equal(clampTrackIndex(3.8), 4);
  assert.equal(clampTrackIndex(99), 4);
});
