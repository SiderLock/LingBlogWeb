/**
 * 首页轨道几何：滚动位置 ⇄ 轨道序号的纯函数。
 *
 * 这块逻辑的每一条规则都对应一个线上现象，改动前先读下面的注释：
 * 判定错轨不会报错、不会崩，只会让"视图在某一轨、标签却写着另一轨"，
 * 而且只在移动端地址栏收放或几何漂移时才现形。
 */

export interface TrackGeometry {
  top: number;
  bottom: number;
  height: number;
}

/** 判定容差：轨道顶附近的亚像素落位（Lenis 落点、dvh 小数高度）仍算本轨 */
export const TRACK_INDEX_TOLERANCE = 2;

/** 落点漂移阈值：小于它的偏差不值得再补一段动画 */
export const TRACK_REALIGN_THRESHOLD = 8;

/**
 * 轨道 i 与 i+1 的分界线（轨道 i 的归属上界）。
 *
 * - 高轨（内容高于视口）：分界取下一轨顶。它整段都是可滚区，滚到自己的底端
 *   仍然属于自己——用中点会让"底端翻开内容"的那一刻被判成下一轨。
 * - 短轨：分界取两轨中点。视口中心越过中点，画面上多数内容已经是下一轨。
 */
function boundaryAfter(bounds: TrackGeometry[], index: number, viewport: number): number {
  const next = bounds[index + 1];
  const isTall = bounds[index].height > viewport + 1;
  return isTall ? next.top : (bounds[index].top + next.top) / 2;
}

/**
 * 把滚动位置映射到轨道序号，几何未就绪时返回 null（调用方沿用上一次判定）。
 *
 * 归属区间必须构成**无缝分区**：每条轨道拥有「上一条分界 → 本条分界」，
 * 而不是各自独立判断 `[top, 分界)`。旧实现用的是后者，短轨与下一轨之间会
 * 留下一段无人认领的缝隙（中点之后、下一轨顶之前），缝隙里的滚动位置
 * 一路落到最后的兜底分支，于是：
 *
 *   - 移动端地址栏收起会改 `dvh`，各轨顶随之下移，而切轨落点在起飞前就测好了；
 *     落点停在缝隙里 → 判定写成最后一轨（编年史），视图明明已经在博客轨；
 *   - 桌面切轨飞行的中段也会经过缝隙，中枢文字与 hash 一闪成"编年史"。
 *
 * 分界线单调不减（中点必然早于下一轨顶），因此"取最后一个 start ≤ scrollY
 * 的轨道"就是分区反查，不需要再兜底到最后一轨。
 */
export function resolveTrackIndexFromScroll(
  bounds: TrackGeometry[] | null,
  viewport: number,
  scrollY: number,
  tolerance = TRACK_INDEX_TOLERANCE,
): number | null {
  if (!bounds || !bounds.length) return null;
  const safeViewport = viewport > 0 ? viewport : 0;
  let index = 0;
  for (let i = 1; i < bounds.length; i += 1) {
    const start = boundaryAfter(bounds, i - 1, safeViewport);
    if (scrollY >= start - tolerance) index = i;
    else break; // 分界线单调不减，后面只会更晚
  }
  return index;
}

/**
 * 切轨落点是否需要按现测几何补齐。
 *
 * 目标值在起飞前测得，而飞行途中几何可能变化（移动端地址栏收起/展开改 dvh，
 * 各轨顶整体下移）。落点于是停在目标轨顶上方——视口中心已经进轨、判定与
 * 标签也对得上，但轨道内的水印与卡片会露出上一轨的一截。返回补齐目标
 * （现测轨道顶），偏差小于阈值时返回 null 表示不需要补。
 */
export function trackRealignTarget(
  trackTop: number,
  scrollY: number,
  threshold = TRACK_REALIGN_THRESHOLD,
): number | null {
  return Math.abs(trackTop - scrollY) >= threshold ? trackTop : null;
}
