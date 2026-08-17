import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cancelTransitionGeneration,
  classifyTransitionRequest,
  isActiveTransitionGeneration,
  resolveSceneTransitionPlan,
  type ActiveTransitionGeneration,
} from '../src/utils/sceneTransition.ts';

test('home and public scenes use the full pluck, retract, merge, and settle timeline', () => {
  const plan = resolveSceneTransitionPlan({
    fromMode: 'home',
    toMode: 'public',
  });

  assert.deepEqual(plan, {
    kind: 'home-public',
    immediate: false,
    decorativeString: true,
    pluckEndMs: 100,
    retractStartMs: 100,
    glassStartMs: 180,
    swapAtMs: 360,
    glassEndMs: 520,
    settleAtMs: 520,
    totalMs: 620,
  });
  assert.equal(resolveSceneTransitionPlan({
    fromMode: 'public',
    toMode: 'home',
  }).kind, 'home-public');
});

test('public routes cross-fade at 80ms and finish at 160ms', () => {
  const plan = resolveSceneTransitionPlan({
    fromMode: 'public',
    toMode: 'public',
  });

  assert.equal(plan.kind, 'public-public');
  assert.equal(plan.decorativeString, false);
  assert.equal(plan.swapAtMs, 80);
  assert.equal(plan.totalMs, 160);
});

test('admin routes use a restrained 120ms internal fade', () => {
  const plan = resolveSceneTransitionPlan({
    fromMode: 'admin',
    toMode: 'admin',
  });

  assert.equal(plan.kind, 'admin-internal');
  assert.equal(plan.decorativeString, false);
  assert.equal(plan.swapAtMs, 60);
  assert.equal(plan.totalMs, 120);
});

test('auth, reduced-motion, hidden-document, and initial navigations commit immediately', () => {
  const cases = [
    resolveSceneTransitionPlan({ fromMode: 'auth', toMode: 'admin' }),
    resolveSceneTransitionPlan({ fromMode: 'public', toMode: 'auth' }),
    resolveSceneTransitionPlan({ fromMode: 'home', toMode: 'public', reducedMotion: true }),
    resolveSceneTransitionPlan({ fromMode: 'home', toMode: 'public', documentVisible: false }),
    resolveSceneTransitionPlan({ fromMode: 'home', toMode: 'public', initial: true }),
  ];

  for (const plan of cases) {
    assert.equal(plan.kind, 'immediate');
    assert.equal(plan.immediate, true);
    assert.equal(plan.decorativeString, false);
    assert.equal(plan.swapAtMs, 0);
    assert.equal(plan.totalMs, 0);
  }
});

test('the latest pre-swap target replaces pending work without restarting the exit', () => {
  const active: ActiveTransitionGeneration = {
    generation: 4,
    targetRoute: '/blog',
    swapped: false,
  };

  assert.equal(classifyTransitionRequest(null, '/blog'), 'start');
  assert.equal(classifyTransitionRequest(active, '/blog'), 'duplicate');
  assert.equal(classifyTransitionRequest(active, '/timeline'), 'replace');
  assert.equal(classifyTransitionRequest({ ...active, swapped: true }, '/timeline'), 'restart');
});

test('stale callbacks and stale cancellation cannot affect the latest generation', () => {
  const active: ActiveTransitionGeneration = {
    generation: 7,
    targetRoute: '/timeline',
    swapped: false,
  };

  assert.equal(isActiveTransitionGeneration(active, 6), false);
  assert.equal(isActiveTransitionGeneration(active, 7), true);
  assert.equal(cancelTransitionGeneration(active, 6), active);
  assert.equal(cancelTransitionGeneration(active, 7), null);
});
