/**
 * 轨道巨型水印（活字）的接近度与形变数学。
 *
 * 抽成纯模块的理由与 cursorInteraction 相同：
 * 选择器外的几何权重需要可单测，DOM/rAF 只负责搬运数字。
 */

import type { WatermarkPlacement } from '../data/tracks';

/** placement → 视口高度比例（与历史 CSS top 值一致）。 */
export const WM_PLACEMENT_RATIO: Record<WatermarkPlacement, number> = {
  high: 0.4,
  center: 0.5,
  low: 0.63,
};

/** 单字退场/入场基础时长（ms）。 */
export const WM_MORPH_EXIT_MS = 280;
export const WM_MORPH_ENTER_MS = 420;
export const WM_MORPH_STAGGER_MS = 28;
/** 退场纵向抛出距离（px）。 */
export const WM_LETTER_EXIT_Y = 36;

/**
 * placement 相对视口中心（50%）的偏移比例。
 * 负值偏上（high），正值偏下（low）。
 */
export function resolvePlacementShiftRatio(placement: WatermarkPlacement): number {
  return WM_PLACEMENT_RATIO[placement] - 0.5;
}

/** placement → 相对视口中心的像素偏移。 */
export function resolvePlacementShiftY(
  placement: WatermarkPlacement,
  viewportHeight: number,
): number {
  if (!(viewportHeight > 0)) return 0;
  return resolvePlacementShiftRatio(placement) * viewportHeight;
}

/** 切轨字面重排：第 index 个字母的交错延迟（ms）。 */
export function resolveLetterMorphStagger(
  index: number,
  staggerMs: number = WM_MORPH_STAGGER_MS,
): number {
  if (!(index >= 0) || !(staggerMs >= 0)) return 0;
  return index * staggerMs;
}

/**
 * 字母退场位移方向：下翻（direction > 0）旧字上抛，上翻旧字下沉。
 * 返回 Y 像素（负值向上）。
 */
export function resolveLetterExitY(direction: number, amplitude = WM_LETTER_EXIT_Y): number {
  if (!Number.isFinite(direction) || direction === 0) return -amplitude;
  return direction > 0 ? -amplitude : amplitude;
}

/** 逐字抬升的作用半径 = 字高 × 该系数。 */
export const WM_LETTER_RADIUS_RATIO = 0.9;


/** 逐字最大抬升（px，translateZ）。 */
export const WM_MAX_LIFT_Z = 10;

/** 逐字最大上浮（px）。 */
export const WM_MAX_LIFT_Y = 3;

/** 整词绕 X 轴最大倾角（deg），指针偏下时抬头。 */
export const WM_MAX_TILT_X = 3;

/** 敐词绕 Y 轴最大倾角（deg），指针偏右时向右转。 */
export const WM_MAX_TILT_Y = 4;

/** 点击落版波：每像素水平距离的延迟（ms）。 */
export const WM_WAVE_MS_PER_PX = 0.35;

/** 点击落版波：单字脉冲时长（ms）。 */
export const WM_WAVE_PULSE_MS = 420;

/**
 * 归一化坐标（0–1）→ 整词微倾角。
 * 中心为 0；越靠边倾角越大，并在边界饱和。
 */
export function resolveWatermarkTilt(
  normalizedX: number,
  normalizedY: number,
): { rotateX: number; rotateY: number } {
  // 非有限输入直接回中，避免 NaN/Infinity 被 clamp 成边缘角
  if (!Number.isFinite(normalizedX) || !Number.isFinite(normalizedY)) {
    return { rotateX: 0, rotateY: 0 };
  }
  const nx = clamp01(normalizedX) - 0.5;
  const ny = clamp01(normalizedY) - 0.5;
  // +0 消除 -0：deepStrictEqual 会把 -0 与 0 判为不等
  return {
    rotateX: -ny * 2 * WM_MAX_TILT_X + 0,
    rotateY: nx * 2 * WM_MAX_TILT_Y + 0,
  };
}

/**
 * 字母中心到指针的距离 → 抬升权重 0–1。
 * radius ≤ 0 时视为无作用范围，恒为 0。
 */
export function resolveLetterWeight(distance: number, radius: number): number {
  if (!(radius > 0) || !(distance >= 0)) return 0;
  return clamp01(1 - distance / radius);
}

/** 由字高求接近半径。 */
export function resolveLetterRadius(letterHeight: number): number {
  if (!(letterHeight > 0)) return 0;
  return letterHeight * WM_LETTER_RADIUS_RATIO;
}

/**
 * 点击波延迟：离落点越远的字母越晚脉冲。
 * originX / letterX 取同一坐标系（视口 px 即可）。
 */
export function resolveWaveDelayMs(
  letterX: number,
  originX: number,
  msPerPx: number = WM_WAVE_MS_PER_PX,
): number {
  const span = Math.abs(letterX - originX);
  const rate = Number.isFinite(msPerPx) && msPerPx >= 0 ? msPerPx : WM_WAVE_MS_PER_PX;
  return span * rate;
}

/**
 * 指针权重插值目标：engaged 时用几何权重，离开后全部收回 0。
 * 供 rAF 循环做 lerp，不在这里碰 DOM。
 */
export function resolveLetterTargets(
  distances: readonly number[],
  radius: number,
  engaged: boolean,
): number[] {
  if (!engaged) return distances.map(() => 0);
  return distances.map(distance => resolveLetterWeight(distance, radius));
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}
