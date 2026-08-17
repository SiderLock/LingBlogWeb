import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const source = (file: string) => readFileSync(resolve(root, file), 'utf8');

test('motion owners stop idle work when their scene or component ends', () => {
  const lenis = source('src/composables/useLenis.ts');
  const observer = source('src/composables/useAnimationObserver.ts');
  const spotlight = source('src/composables/useSpotlight.ts');
  const sound = source('src/composables/useSound.ts');

  assert.match(lenis, /stopRaf\(\)/);
  assert.match(lenis, /registerCleanup\(stopRaf\)/);
  assert.match(observer, /observer\?\.disconnect\(\)/);
  assert.match(observer, /function initObserver[\s\S]*disconnectObserver\(\)/);
  assert.match(spotlight, /registerCleanup\(resetSpotlight\)/);
  assert.match(spotlight, /clearTimeout\(leaveTimer\)/);
  assert.match(sound, /onUnmounted/);
  assert.match(sound, /playGeneration/);
});

test('high-frequency visual work is paused at the actual animated node', () => {
  const kinetic = source('src/components/home/KineticString.vue');
  const cursor = source('src/components/common/CustomCursor.vue');

  assert.match(kinetic, /kinetic-string__vibration--paused/);
  assert.match(kinetic, /kinetic-string__vibration--active/);
  assert.match(kinetic, /vibration--paused[\s\S]*vibration-core/);
  assert.match(kinetic, /\.kinetic-string__vibration-core \{[\s\S]*animation: none/);
  assert.match(cursor, /scheduleStateRefresh/);
  assert.match(cursor, /cancelAnimationFrame\(stateRefreshRafId\)/);
});

test('long-page work remains generation guarded and cancels pending frames', () => {
  const blog = source('src/views/blog/BlogDetailView.vue');
  const timeline = source('src/views/TimelineView.vue');

  assert.match(blog, /\+\+postLoadGeneration/);
  assert.match(blog, /mermaidRenderGeneration\s*\+= 1/);
  assert.match(blog, /nextFrame\(generation/);
  assert.match(blog, /cancelAnimationFrame\(scrollEffectsRafId\)/);
  assert.match(timeline, /useMotionLifecycle/);
  assert.match(timeline, /onUnmounted[\s\S]*clearTransitionTimer/);
});

test('scene background avoids an always-running JavaScript animation and trims mobile-only cost', () => {
  const background = source('src/components/layout/SceneBackground.vue');
  assert.doesNotMatch(background, /requestAnimationFrame|setInterval|setTimeout/);
  assert.match(background, /contain: strict/);
  assert.match(background, /@media \(max-width: 768px\)/);
  assert.match(background, /scene-background__noise[\s\S]*display: none/);
});
