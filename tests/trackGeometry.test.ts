import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TRACK_REALIGN_THRESHOLD,
  resolveTrackIndexFromScroll,
  trackRealignTarget,
  type TrackGeometry,
} from '../src/utils/trackGeometry.ts';

/** 五轨等高的常规几何：轨道 = 视口高 */
function uniformBounds(viewport: number, heights: number[] = []): TrackGeometry[] {
  let top = 0;
  return heights.map((height) => {
    const bounds = { top, bottom: top + height, height };
    top += height;
    return bounds;
  });
}

test('轨道判定覆盖每一个滚动位置：分区无缝、单调、不缺号', () => {
  // 2026-09 回归：旧实现按 [top, 中点) 与 [top, 下一轨顶) 各自独立判断，
  // 短轨与下一轨之间留缝，缝里一路落到兜底的最后一轨（编年史）。
  const viewport = 844;
  const bounds = uniformBounds(viewport, [844, 844, 844, 844, 847]);
  const seen = new Set<number>();
  let previous = 0;
  for (let scrollY = 0; scrollY <= 5000; scrollY += 7) {
    const index = resolveTrackIndexFromScroll(bounds, viewport, scrollY);
    assert.notEqual(index, null, `scrollY=${scrollY} 不能判不出轨道`);
    assert.ok(index! >= previous, `scrollY=${scrollY} 判定回退：${previous} → ${index}`);
    assert.ok(index! <= bounds.length - 1, `scrollY=${scrollY} 越界：${index}`);
    previous = index!;
    seen.add(index!);
  }
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3, 4]);
});

test('短轨的分界取两轨中点：越过中点即算进入下一轨', () => {
  const viewport = 844;
  const bounds = uniformBounds(viewport, [844, 844, 844, 844, 844]);
  // 轨道 1（profile）与轨道 2（blog）的中点 = (844 + 1688) / 2 = 1266。
  // 分界两侧各留出判定容差（2px）再断言，容差本身是给亚像素落位用的。
  assert.equal(resolveTrackIndexFromScroll(bounds, viewport, 1260), 1);
  assert.equal(resolveTrackIndexFromScroll(bounds, viewport, 1270), 2);
  assert.equal(resolveTrackIndexFromScroll(bounds, viewport, 1688), 2);
});

test('高轨的整段可滚区都算自己：不会在翻到自己的底端时被判成下一轨', () => {
  const viewport = 844;
  // 轨道 1 内容高于视口（861 > 844）：轨内可滚范围是 [844, 861]，
  // 翻到自己的底端（861）仍属自己，越过 861 才进入下一轨。
  const bounds = uniformBounds(viewport, [844, 861, 844, 844, 844]);
  assert.equal(resolveTrackIndexFromScroll(bounds, viewport, 844), 1);
  assert.equal(resolveTrackIndexFromScroll(bounds, viewport, 861), 1);
  assert.equal(resolveTrackIndexFromScroll(bounds, viewport, 1705), 2);
});

test('几何在切轨飞行中长高后，落点仍判为目标轨道（移动端地址栏收起）', () => {
  const viewport = 900;
  // 起飞前是 844 一档：轨道 2 的顶在 1688，落点 1688 落在旧实现的缝隙里，
  // 旧判定会一路落到最后一轨（编年史），于是"人已在博客轨、标签写成编年史"。
  const grown = uniformBounds(viewport, [900, 900, 900, 900, 900]);
  assert.equal(resolveTrackIndexFromScroll(grown, viewport, 1688), 2);
  assert.equal(resolveTrackIndexFromScroll(grown, viewport, 1800), 2);
  assert.equal(resolveTrackIndexFromScroll(grown, viewport, 2255), 3);
  assert.equal(resolveTrackIndexFromScroll(grown, viewport, 2700), 3);
});

test('几何未就绪时不判定轨道，交给调用方沿用上一次结果', () => {
  assert.equal(resolveTrackIndexFromScroll(null, 844, 1200), null);
  assert.equal(resolveTrackIndexFromScroll([], 844, 1200), null);
  // 视口高度尚未量出（0）时也不能崩，按 0 视口退化为轨道顶分区
  assert.equal(resolveTrackIndexFromScroll(uniformBounds(844, [844, 844, 844, 844, 844]), 0, 900), 1);
});

test('末尾回弹占位区归最后一轨，不会判成 undefined', () => {
  const viewport = 844;
  const bounds = uniformBounds(viewport, [844, 844, 844, 844, 844]);
  assert.equal(resolveTrackIndexFromScroll(bounds, viewport, 4220), 4);
});

test('切轨落点漂移超过阈值才补齐，微小偏差不补动画', () => {
  assert.equal(trackRealignTarget(900, 900), null);
  assert.equal(trackRealignTarget(900, 900 + TRACK_REALIGN_THRESHOLD - 1), null);
  assert.equal(trackRealignTarget(900, 844), 900);
  assert.equal(trackRealignTarget(900, 956), 900);
});
