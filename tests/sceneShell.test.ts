import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveSceneMode } from '../src/utils/sceneMode.ts';

test('explicit route scene metadata takes precedence over path inference', () => {
  assert.equal(resolveSceneMode({ path: '/', meta: { scene: 'admin' } }), 'admin');
});

test('the admin login branch resolves to the auth scene', () => {
  assert.equal(resolveSceneMode({ path: '/admin-guanli/login' }), 'auth');
  assert.equal(resolveSceneMode({ path: '/admin-guanli/login/recovery' }), 'auth');
});

test('authenticated admin paths resolve to the admin scene', () => {
  assert.equal(resolveSceneMode({ path: '/admin-guanli' }), 'admin');
  assert.equal(resolveSceneMode({ path: '/admin-guanli/blog/new' }), 'admin');
});

test('non-root application paths fall back to the public scene', () => {
  assert.equal(resolveSceneMode({ path: '/blog' }), 'public');
  assert.equal(resolveSceneMode({ path: '/missing-page' }), 'public');
});

test('the root route falls back to the home scene', () => {
  assert.equal(resolveSceneMode({ path: '/' }), 'home');
});
