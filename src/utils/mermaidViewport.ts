/**
 * Mermaid 图表视口的缩放/平移纯计算。
 * 与 tilt/magnetic 同风格：数学可单测，组件侧只负责事件与 DOM。
 */

export interface ViewportState {
  /** 缩放倍率 */
  scale: number;
  /** 画布平移（px，相对舞台中心的偏移在组件侧换算） */
  x: number;
  y: number;
}

export const VIEWPORT_MIN_SCALE = 0.35;
export const VIEWPORT_MAX_SCALE = 5;
export const VIEWPORT_DEFAULT_SCALE = 1;

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** 滚轮步进缩放：向下一档 / 向上一档，结果夹在 [min, max] */
export function zoomByStep(
  current: number,
  direction: 1 | -1,
  step = 0.18,
  min = VIEWPORT_MIN_SCALE,
  max = VIEWPORT_MAX_SCALE,
): number {
  const next = current * (direction > 0 ? 1 + step : 1 / (1 + step));
  return clamp(Number(next.toFixed(4)), min, max);
}

/** 拖拽平移后的状态；scale 不变 */
export function panBy(
  state: ViewportState,
  dx: number,
  dy: number,
): ViewportState {
  return {
    scale: state.scale,
    x: state.x + (Number.isFinite(dx) ? dx : 0),
    y: state.y + (Number.isFinite(dy) ? dy : 0),
  };
}

/**
 * 以指针位置为锚点缩放：锚点在缩放前后的屏幕坐标保持不动。
 * stageW/H 为舞台尺寸，用于把「平移」理解为相对舞台中心的偏移。
 */
export function zoomAtPointer(
  state: ViewportState,
  nextScale: number,
  pointerX: number,
  pointerY: number,
  stageW: number,
  stageH: number,
): ViewportState {
  const scale = clamp(nextScale, VIEWPORT_MIN_SCALE, VIEWPORT_MAX_SCALE);
  if (scale === state.scale) return state;
  const cx = stageW / 2;
  const cy = stageH / 2;
  // 指针相对舞台中心
  const px = pointerX - cx;
  const py = pointerY - cy;
  // 缩放前指针下的画布点（相对画布中心）
  const bx = (px - state.x) / state.scale;
  const by = (py - state.y) / state.scale;
  // 缩放后保持同一画布点落在指针下
  return {
    scale,
    x: px - bx * scale,
    y: py - by * scale,
  };
}

export function resetViewport(): ViewportState {
  return { scale: VIEWPORT_DEFAULT_SCALE, x: 0, y: 0 };
}

export function formatViewportTransform(state: ViewportState): string {
  return `translate(${state.x.toFixed(2)}px, ${state.y.toFixed(2)}px) scale(${state.scale.toFixed(4)})`;
}
