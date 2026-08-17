import assert from 'node:assert/strict';
import test from 'node:test';
import { createPinia, setActivePinia } from 'pinia';
import { useMotionLifecycle } from '../src/composables/useMotionLifecycle.ts';
import { useSceneStore } from '../src/stores/scene.ts';

function createSceneStore() {
  setActivePinia(createPinia());
  return useSceneStore();
}

test('scene starts in the home scene with an idle transition', () => {
  const scene = createSceneStore();

  assert.equal(scene.mode, 'home');
  assert.equal(scene.transitionPhase, 'idle');
  assert.equal(scene.fromMode, null);
  assert.equal(scene.toMode, null);
  assert.equal(scene.targetRoute, null);
  assert.equal(scene.generation, 0);
});

test('scene transitions advance monotonically and reject stale updates', () => {
  const scene = createSceneStore();
  const firstGeneration = scene.beginTransition('public', '/blog');
  const secondGeneration = scene.beginTransition('admin', '/admin-guanli');

  assert.equal(firstGeneration, 1);
  assert.equal(secondGeneration, 2);
  assert.equal(scene.fromMode, 'home');
  assert.equal(scene.toMode, 'admin');
  assert.equal(scene.targetRoute, '/admin-guanli');
  assert.equal(scene.transitionPhase, 'exiting');
  assert.equal(scene.setTransitionPhase('swapping', firstGeneration), false);
  assert.equal(scene.transitionPhase, 'exiting');
  assert.equal(scene.setTransitionPhase('swapping', secondGeneration), true);
  assert.equal(scene.setTransitionPhase('entering', secondGeneration), true);
  assert.equal(scene.completeTransition(secondGeneration), true);
  assert.equal(scene.mode, 'admin');
  assert.equal(scene.transitionPhase, 'idle');
  assert.equal(scene.fromMode, null);
  assert.equal(scene.toMode, null);
  assert.equal(scene.targetRoute, null);
});

test('scene records document environment signals independently of transitions', () => {
  const scene = createSceneStore();

  scene.setDocumentVisible(false);
  scene.setReducedMotion(true);

  assert.equal(scene.documentVisible, false);
  assert.equal(scene.reducedMotion, true);
});

test('motion lifecycle runs registered cleanup callbacks once when stopped', () => {
  const lifecycle = useMotionLifecycle();
  let cleanupCount = 0;

  lifecycle.registerCleanup(() => {
    cleanupCount += 1;
  });
  lifecycle.stop();
  lifecycle.stop();

  assert.equal(cleanupCount, 1);
});
