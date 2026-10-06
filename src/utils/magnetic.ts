/**
 * 磁吸位移的纯计算。抽成纯模块与 cursorInteraction 同理：
 * 数学可单测，组件侧只负责 rAF 合并写 CSS 变量。
 */

export interface MagneticRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface MagneticOptions {
  /** 指针偏移换算成位移的比例，0–1 */
  strength?: number;
  /** 位移上限（px），防止大按钮被拉飞 */
  maxPull?: number;
}

export interface MagneticPull {
  x: number;
  y: number;
}

export const MAGNETIC_DEFAULT_STRENGTH = 0.28;
export const MAGNETIC_DEFAULT_MAX_PULL = 7;

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(max, Math.max(min, value));
}

/** 指针相对元素中心的偏移 × strength，夹到 ±maxPull。中心点位移为 0。 */
export function resolveMagneticPull(
  pointerX: number,
  pointerY: number,
  rect: MagneticRect,
  options: MagneticOptions = {},
): MagneticPull {
  const strength = options.strength ?? MAGNETIC_DEFAULT_STRENGTH;
  const maxPull = options.maxPull ?? MAGNETIC_DEFAULT_MAX_PULL;
  const safeStrength = clamp(strength, 0, 1);
  const safeMax = Math.max(0, maxPull);
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  return {
    x: clamp((pointerX - cx) * safeStrength, -safeMax, safeMax),
    y: clamp((pointerY - cy) * safeStrength, -safeMax, safeMax),
  };
}

/** 写入 CSS `translate` 双轴的字面量。 */
export function formatMagneticTranslate(pull: MagneticPull): string {
  return `${pull.x.toFixed(2)}px ${pull.y.toFixed(2)}px`;
}
