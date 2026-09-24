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

  assert.match(lenis, /stopRaf\(\)/);
  assert.match(lenis, /registerCleanup\(stopRaf\)/);
  assert.match(observer, /observer\?\.disconnect\(\)/);
  assert.match(observer, /function initObserver[\s\S]*disconnectObserver\(\)/);
  assert.match(spotlight, /registerCleanup\(resetSpotlight\)/);
  assert.match(spotlight, /clearTimeout\(leaveTimer\)/);
});

test('high-frequency visual work is paused at the actual animated node', () => {
  const kinetic = source('src/components/home/KineticString.vue');
  const cursor = source('src/components/common/CustomCursor.vue');

  assert.match(kinetic, /kinetic-string__vibration--paused/);
  assert.match(kinetic, /kinetic-string__vibration--active/);
  assert.match(kinetic, /vibration--paused[\s\S]*vibration-core/);
  assert.match(kinetic, /\.kinetic-string__vibration-core \{[\s\S]*animation: none/);
  // 中枢：意图轨与水印同拍点亮，强度驱动字面缩放，蜕变可被打断
  assert.match(kinetic, /targetTrack/);
  assert.match(kinetic, /pulseHubLit\(/);
  assert.match(kinetic, /clearLitTimer\(\)/);
  assert.match(kinetic, /writeMotionVars\(/);
  assert.match(kinetic, /kinetic-string__hub--lit/);
  // 光标：rAF 合并、静止后自停、卸载时取消待处理帧
  assert.match(cursor, /rafId = requestAnimationFrame\(frame\)/);
  assert.match(cursor, /cancelAnimationFrame\(rafId\)/);
  assert.match(cursor, /if \(settled && !pointerDirty\)/);
  // 四类点击特效共用一块节点池，不在点击时增删 DOM
  assert.match(cursor, /RIPPLE_SLOTS/);
  assert.match(cursor, /cursor-ripple--blank/);
});

test('long-page work remains generation guarded and cancels pending frames', () => {
  const blog = source('src/views/blog/BlogDetailView.vue');
  const timeline = source('src/views/TimelineView.vue');
  const mermaid = source('src/composables/useMermaidRenderer.ts');

  assert.match(blog, /\+\+postLoadGeneration/);
  assert.match(blog, /cancelAnimationFrame\(scrollEffectsRafId\)/);
  // mermaid 的批次与帧调度已下沉到 composable：代际守卫与帧取消必须都在
  assert.match(mermaid, /renderGeneration \+= 1/);
  assert.match(mermaid, /nextFrame\(generation/);
  assert.match(mermaid, /cancelAnimationFrame\(frameId\)/);
  assert.match(timeline, /useMotionLifecycle/);
  assert.match(timeline, /onUnmounted[\s\S]*clearTransitionTimer/);
});

test('track watermark drops the live-type pointer layer and keeps morph + global light', () => {
  const watermark = source('src/components/home/TrackWatermark.vue');
  const home = source('src/views/HomeView.vue');
  const pointerLight = source('src/composables/usePointerLight.ts');
  // 已删除活字指针：无点击落波 / 无 cursor-label 活字 / 无 soft-light 压暗块
  assert.doesNotMatch(watermark, /data-cursor-label="活字"/);
  assert.doesNotMatch(watermark, /onPointerEnter/);
  assert.doesNotMatch(watermark, /clearPulses\(/);
  assert.doesNotMatch(watermark, /mix-blend-mode:\s*soft-light/);
  assert.doesNotMatch(watermark, /wm-coverage-mask/);
  // 全局指针光点 + 水印接光
  assert.match(pointerLight, /--lx/);
  assert.match(pointerLight, /requestAnimationFrame\(flush\)/);
  assert.match(watermark, /useGlobalPointerLight/);
  assert.match(watermark, /track-watermark__light/);
  // 小投影光点，不是全屏光场
  assert.doesNotMatch(watermark, /circle min\(38vw/);
  // depth 必须相对 letter/pulse 定位，否则各字厚度叠在首字母上
  assert.match(watermark, /\.track-watermark__letter \{[^}]*position:\s*relative/);
  assert.match(watermark, /\.track-watermark__pulse \{[^}]*position:\s*relative/);
  // 保留：单实例 FLIP + 字面重排
  assert.match(home, /<TrackWatermark[\s\S]*?:track-index="targetTrackIndex"/);
  assert.equal((home.match(/<TrackWatermark\b/g) ?? []).length, 1);
  assert.match(watermark, /flipPlacement\(/);
  assert.match(watermark, /morphLetters\(/);
  assert.match(watermark, /prefers-reduced-motion/);
});

test('scene background avoids an always-running JavaScript animation and trims mobile-only cost', () => {
  const background = source('src/components/layout/SceneBackground.vue');
  assert.doesNotMatch(background, /requestAnimationFrame|setInterval|setTimeout/);
  assert.match(background, /contain: strict/);
  assert.match(background, /@media \(max-width: 768px\)/);
  assert.match(background, /scene-background__noise[\s\S]*display: none/);
  // 浅色主页冷瓷 / 公共页暖金：双层底按控制器 mode 对倒 opacity，避免 swap 硬切
  assert.match(background, /scene-background__base--home/);
  assert.match(background, /scene-background__base--public/);
  assert.match(background, /html\[data-scene-mode='home'\][\s\S]*base--home/);
  assert.match(background, /html\[data-scene-mode='public'\][\s\S]*base--public/);
  assert.match(background, /scene-bg-home-light/);
  assert.match(background, /scene-bg-warm-light/);
});
