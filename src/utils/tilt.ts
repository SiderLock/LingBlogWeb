/**
 * 卡片 2.5D 倾斜与封面视差的纯计算。
 * 与 magnetic 同风格：数学可单测，组件侧只负责 rAF 合并写 CSS 变量。
 */

export interface TiltRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface TiltOptions {
  /** 最大倾角（deg） */
  maxTilt?: number;
  /** 封面视差位移上限（px） */
  maxParallax?: number;
  /** 位移 = 指针偏移 × depth（0–1），方向与指针相反 */
  parallaxDepth?: number;
}

export interface TiltSample {
  /** rotateX：正值表示卡片上缘后仰（指针在下半区） */
  rx: number;
  /** rotateY：正值表示卡片右缘后仰（指针在左半区时为负） */
  ry: number;
  /** 封面平移 x，与指针偏移反向 */
  px: number;
  /** 封面平移 y，与指针偏移反向 */
  py: number;
}

export const TILT_DEFAULT_MAX = 6;
export const TILT_SOFT_MAX = 3;
export const PARALLAX_DEFAULT_MAX = 10;
export const PARALLAX_LIGHT_MAX = 6;
export const PARALLAX_DEFAULT_DEPTH = 0.12;

function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(max, Math.max(min, value));
}

/** 消掉 -0，避免断言与 CSS 字面量出现 "0" / "-0" 分叉 */
function neutralizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

/**
 * 指针相对卡片中心的归一化偏移 → 倾角 + 反向封面位移。
 * 中心点全部为 0；越靠边越倾，封面向指针相反方向漂。
 */
export function resolveTiltSample(
  pointerX: number,
  pointerY: number,
  rect: TiltRect,
  options: TiltOptions = {},
): TiltSample {
  const maxTilt = Math.max(0, options.maxTilt ?? TILT_DEFAULT_MAX);
  const maxParallax = Math.max(0, options.maxParallax ?? PARALLAX_DEFAULT_MAX);
  const depth = clamp(options.parallaxDepth ?? PARALLAX_DEFAULT_DEPTH, 0, 1);

  const w = rect.width > 0 ? rect.width : 1;
  const h = rect.height > 0 ? rect.height : 1;
  const cx = rect.left + w / 2;
  const cy = rect.top + h / 2;

  // -1（左/上边缘）… +1（右/下边缘）
  const nx = clamp((pointerX - cx) / (w / 2), -1, 1);
  const ny = clamp((pointerY - cy) / (h / 2), -1, 1);

  return {
    // 指针在下缘 → 卡片下缘靠近观察者 → rotateX 为负（上缘后仰）
    rx: neutralizeZero(clamp(-ny * maxTilt, -maxTilt, maxTilt)),
    // 指针在右缘 → 卡片右缘靠近 → rotateY 为正
    ry: neutralizeZero(clamp(nx * maxTilt, -maxTilt, maxTilt)),
    // 封面与指针反向，制造景深
    px: neutralizeZero(clamp(-nx * w * depth, -maxParallax, maxParallax)),
    py: neutralizeZero(clamp(-ny * h * depth, -maxParallax, maxParallax)),
  };
}

export function formatTiltRotate(sample: TiltSample): { rx: string; ry: string } {
  return {
    rx: `${sample.rx.toFixed(2)}deg`,
    ry: `${sample.ry.toFixed(2)}deg`,
  };
}

export function formatTiltParallax(sample: TiltSample): { x: string; y: string } {
  return {
    x: `${sample.px.toFixed(2)}px`,
    y: `${sample.py.toFixed(2)}px`,
  };
}
