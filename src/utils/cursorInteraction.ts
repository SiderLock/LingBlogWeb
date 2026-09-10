/**
 * 自定义光标的状态判定与形变数学。
 *
 * 抽成纯模块的理由：
 * 1. 选择器语义是"光标语言"的唯一真源，散在组件里时改一处忘一处；
 * 2. 状态判定与速度形变可以直接单测（组件内是 rAF + DOM 写入，测不动）。
 */

export type CursorState = 'default' | 'hover' | 'text' | 'spotlight';

/** 点击语义：决定落点特效的强度与形态。 */
export type CursorClickKind = 'action' | 'surface' | 'text' | 'blank';

/* === 选择器语义 === */

/** 真正可操作的控件：点击 = 触发动作，给最强反馈。 */
export const CURSOR_INTERACTIVE_SELECTOR = [
  'a[href]',
  'button:not(:disabled)',
  'select:not(:disabled)',
  'summary',
  '[role="button"]',
  '[role="link"]',
  '[role="tab"]',
  '[role="switch"]',
  '[tabindex]:not([tabindex="-1"])',
  'label',
  '.bento-card',
  '.capsule',
  // 歌单抽屉的可点行：点击=播放/暂停，不能因为它是 <li> 就落进文本态
  // （文本态会隐藏圆点与拖尾环，看起来像"光标在歌单位置不显示"）
  '.music-daily-track',
].join(',');

/** 可承载文本选择与输入的区域。 */
export const CURSOR_TEXT_SELECTOR = [
  'input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"])',
  'textarea',
  '[contenteditable="true"]',
  '.ProseMirror',
  'p',
  'li',
  'blockquote',
  'pre',
  'code',
  'h1',
  'h2',
  'h3',
  'h4',
].join(',');

/** 跟随鼠标发光的卡片：点得到但语义上不是"动作按钮"。 */
export const CURSOR_SPOTLIGHT_SELECTOR = '.spotlight-card';

/** 禁用态一律退回默认光标，不给"可点"的错觉。 */
export const CURSOR_DISABLED_SELECTOR = '[disabled], [aria-disabled="true"]';

/** 只依赖 closest 的最小接口，便于用假对象做单测。 */
export interface ClosestCapable {
  closest(selector: string): Element | null;
}

export function classifyCursorTarget(target: ClosestCapable | null): CursorState {
  if (!target) return 'default';
  if (target.closest(CURSOR_DISABLED_SELECTOR)) return 'default';
  if (target.closest(CURSOR_INTERACTIVE_SELECTOR)) return 'hover';
  if (target.closest(CURSOR_SPOTLIGHT_SELECTOR)) return 'spotlight';
  if (target.closest(CURSOR_TEXT_SELECTOR)) return 'text';
  return 'default';
}

/** 点击语义：聚光卡片按"表面"处理（中等强度），只有真正的空白区算空点击。 */
export function resolveClickKind(state: CursorState): CursorClickKind {
  switch (state) {
    case 'hover': return 'action';
    case 'text': return 'text';
    case 'spotlight': return 'surface';
    default: return 'blank';
  }
}

/* === 速度形变：环沿运动方向拉伸，静止时回到正圆 === */

export interface CursorShape {
  /** 拉伸方向（度），0 = 水平向右。 */
  angle: number;
  /** 附加拉伸量 0–1，0 表示正圆。 */
  stretch: number;
  /** 速度标量（px/帧），供调用方做其它派生（如点滞后）。 */
  speed: number;
}

export const CURSOR_SHAPE_SPEED_CEILING = 52;
export const CURSOR_SHAPE_MAX_STRETCH = 0.34;

/** 由每帧位移求环的形变；速度越大越扁，方向跟随位移方向。 */
export function resolveCursorShape(
  deltaX: number,
  deltaY: number,
  maxStretch: number = CURSOR_SHAPE_MAX_STRETCH,
): CursorShape {
  const speed = Math.hypot(deltaX, deltaY);
  if (speed < 0.01) return { angle: 0, stretch: 0, speed: 0 };
  // 开方压缩：低速就有可感知的形变，高速不至于拉成一根线
  const ratio = Math.min(1, Math.sqrt(speed / CURSOR_SHAPE_SPEED_CEILING));
  return {
    angle: (Math.atan2(deltaY, deltaX) * 180) / Math.PI,
    stretch: ratio * maxStretch,
    speed,
  };
}

/**
 * 长按蓄力：按下后停留超过阈值即进入 charging，松开时按蓄力时长放大反馈。
 * 返回 0–1 的蓄力进度，调用方据此决定涟漪规模。
 */
export const CURSOR_CHARGE_START_MS = 260;
export const CURSOR_CHARGE_FULL_MS = 1100;

export function resolveChargeProgress(heldMs: number): number {
  if (heldMs <= CURSOR_CHARGE_START_MS) return 0;
  const span = CURSOR_CHARGE_FULL_MS - CURSOR_CHARGE_START_MS;
  return Math.min(1, (heldMs - CURSOR_CHARGE_START_MS) / span);
}

/** 空闲呼吸：静止超过该时长后圆环转为缓慢呼吸，提示指针仍在。 */
export const CURSOR_IDLE_BREATH_MS = 2400;

export function isCursorIdle(idleMs: number): boolean {
  return idleMs >= CURSOR_IDLE_BREATH_MS;
}

/**
 * 文本拖选判定：在文本态按下并移动超过阈值即视为"正在选择"，
 * 此时隐藏涟漪、把圆环收成细长条，避免拖选过程中特效乱飞。
 */
export const CURSOR_SELECT_DRAG_THRESHOLD = 6;

export function isSelectionDrag(state: CursorState, pressed: boolean, travel: number): boolean {
  return pressed && state === 'text' && travel >= CURSOR_SELECT_DRAG_THRESHOLD;
}
