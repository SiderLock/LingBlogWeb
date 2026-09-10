/**
 * 跨路由滚动位置记忆。
 *
 * 背景：`router.scrollBehavior` 只在浏览器 popstate 时拿到 `savedPosition`。
 * 站点内的"返回"按钮走的是 `router.push`（例如博客详情 → 列表、编年史详情 →
 * 列表），此时没有任何恢复位置的信息，用户每次返回列表都被弹回顶部——长列表
 * 里这是最刺眼的体验断点。
 *
 * 这里维护一张"路由 fullPath → 离开时的 scrollY"的小表：
 * - 每次导航成功前记下 from 的位置；
 * - scrollBehavior 在没有 savedPosition 时查表恢复。
 *
 * 纯函数实现（不碰 window/DOM），便于单测；容量上限用 LRU 式"最新的排前面 +
 * 截断"实现，避免长时间浏览后无限增长。
 */

export interface RouteScrollEntry {
  key: string;
  y: number;
}

/** 记忆表容量上限：足够覆盖一次典型浏览会话，又不会无限增长。 */
export const ROUTE_SCROLL_MEMORY_LIMIT = 48;

/**
 * 小于该阈值的滚动不记：顶部附近的抖动（如路由切换时的瞬时 0→8px）不值得
 * 恢复，否则"返回顶部"反而会被一个 3px 的旧位置劫持。
 */
export const ROUTE_SCROLL_MIN_THRESHOLD = 12;

/** 归一化滚动值：非有限数、负数、NaN 一律归 0，其余四舍五入。 */
export function normalizeScrollY(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return Math.round(value);
}

/**
 * 写入一条路由滚动位置。同 key 覆盖并提升到队首；超出容量丢弃最旧的一条。
 * 低于阈值的滚动会**移除**已有记录（用户主动回到了顶部，旧位置已失效）。
 */
export function rememberRouteScroll(
  entries: readonly RouteScrollEntry[],
  key: string,
  y: number,
  limit: number = ROUTE_SCROLL_MEMORY_LIMIT,
): RouteScrollEntry[] {
  if (!key) return [...entries];
  const rest = entries.filter(entry => entry.key !== key);
  const normalized = normalizeScrollY(y);
  if (normalized < ROUTE_SCROLL_MIN_THRESHOLD) {
    return rest.slice(0, Math.max(0, limit));
  }
  return [{ key, y: normalized }, ...rest].slice(0, Math.max(0, limit));
}

/** 读取路由滚动位置；从未记录过时返回 null（与"记录为 0"区分开）。 */
export function findRouteScroll(
  entries: readonly RouteScrollEntry[],
  key: string,
): number | null {
  if (!key) return null;
  const found = entries.find(entry => entry.key === key);
  return found ? found.y : null;
}

/**
 * 决定一次导航的落点。
 * `savedPosition` 优先（浏览器后退的权威位置），其次记忆表，最后回顶。
 * 返回 null 表示"不干预滚动"（首页轨道 hash 由 Lenis 接管）。
 */
export function resolveScrollTarget(
  entries: readonly RouteScrollEntry[],
  targetKey: string,
  savedY: number | null,
): number | null {
  if (savedY !== null) return normalizeScrollY(savedY);
  const remembered = findRouteScroll(entries, targetKey);
  if (remembered !== null) return remembered;
  return 0;
}
