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

/* === 长按彩蛋：转满后继续按住触发 === */

/**
 * 彩蛋：转满（CURSOR_CHARGE_FULL_MS）后继续按住多久触发。
 * 取 600ms——比"再按一小会"稍长一点，避免手抖松手就误触。
 */
export const CURSOR_EGG_HOLD_MS = 600;

/**
 * 松开后蓄力弧转回 0 的时长。
 *
 * 此前是瞬时清零（endCharge 里直接 paintCharge(0)），根本没有回退过程，
 * 所以这段时长同时也是"颜文字能冒多久"的窗口。
 */
export const CURSOR_CHARGE_ROLLBACK_MS = 480;

/** 回退期间颜文字的发射间隔；满格松手时的个数 = 回退时长 ÷ 间隔。 */
export const CURSOR_KAOMOJI_GAP_MS = 80;

/** 松手进度低于此值不冒颜文字——短按不该甩出一串。 */
export const CURSOR_KAOMOJI_MIN_PROGRESS = 0.2;

/** 颜文字存活基线时长（飘散/彩蛋各处按比例取用）。 */
export const CURSOR_KAOMOJI_LIFE_MS = 1080;

/** 三种彩蛋形态，接进站内时随机取一种。 */
export type CursorEggKind = 'ring' | 'fountain' | 'ripple';

export const CURSOR_EGG_KINDS: readonly CursorEggKind[] = ['ring', 'fountain', 'ripple'];

/**
 * 回退期颜文字库。
 * 全部取自站内既有词汇：tracks 的轨道颜文字、FloatingNavPod 的导航舱状态颜文字、
 * HeroSection 的问候语颜文字——不另造一套，免得站内出现两种"说话方式"。
 */
export const CURSOR_KAOMOJI_POOL: readonly string[] = [
  // src/data/tracks.ts —— 五个轨道
  '(｡･ω･｡)', '(´・ω・`)', '(￣▽￣)', '(＾▽＾)', '(｡•̀ᴗ-)✧',
  // src/components/home/FloatingNavPod.vue —— 导航舱状态
  '( - ω -)', '(｡-ω) zzZ', '(＝ω＝;)', '( ˘ω˘ )💤', '( -ω-) zzZ', '( -ω-)↝',
  '( ⊙_⊙ )', '( ✧ω✧ )', '( ◕‿◕ )', '( °▽° )', '( ◕ᴗ◕ )', '( ✧‿✿ )',
  '( ◕‿◕✿ )', '( °◡° )', '( ◕‿◕ )♡', '( ✧◡✧ )', '( ◕‿◕☆ )', '( °∀° )',
  '( ;;ω;; )', '( >ω< )', '( ≧ω≦ )', '( >ω< )ﾉ', '( ＾ω＾ )ノ', '( ★ω★ )',
  '( ★ω★ )ﾉ', '( ◉ω◉ )', '( ✧Д✧ )', '( ⊙□⊙ )', '( °□° )', '( ♪ω♪ )',
  '( ◕‿◕ )♪', '♫( ＾ω＾ )', '(￣▽￣)～♪', '( ´∀｀)ρ♪', '♪(´ω｀●)',
  '(๑˃ᴗ˂)ﻭ♪', '(・∀・)ﾉ♪', '☆(ゝω・)○♪',
  // src/components/home/HeroSection.vue —— 问候语
  '(￣～￣)', '(・_・;)', '(¦3[______]', '(｡•́︿•̀｡)', '(=｀ω´=)', '(；一_一)',
];

/** 彩蛋专用：比日常一档更夸张，让"中了"有区别。 */
export const CURSOR_EGG_KAOMOJI_POOL: readonly string[] = [
  '( ✧Д✧ )', '( ⊙□⊙ )', '( ★ω★ )ﾉ', '☆(ゝω・)○♪', '(๑˃ᴗ˂)ﻭ♪', '( ≧ω≦ )', '( ✧ω✧ )', '( °∀° )',
];

/** 转满之后的彩蛋蓄势进度（0–1）。 */
export function resolveEggProgress(heldMs: number): number {
  if (heldMs <= CURSOR_CHARGE_FULL_MS) return 0;
  return Math.min(1, (heldMs - CURSOR_CHARGE_FULL_MS) / CURSOR_EGG_HOLD_MS);
}

/**
 * 回退时冒出的颜文字个数。
 *
 * 先按"回退时长 ÷ 间隔"算出满格时的数量，再按松手时的进度缩放：半格松手就只冒
 * 一半，短按（低于阈值）直接为 0。这样个数天然跟着时长走，改了回退时长不用另调。
 */
export function resolveKaomojiCount(
  releaseProgress: number,
  rollbackMs: number = CURSOR_CHARGE_ROLLBACK_MS,
  gapMs: number = CURSOR_KAOMOJI_GAP_MS,
): number {
  if (releaseProgress < CURSOR_KAOMOJI_MIN_PROGRESS) return 0;
  const fullCount = Math.floor(rollbackMs / gapMs);
  // 回退窗口短于一个间隔：没有可冒的余地。不在这里挡住的话，下面的 max(1, …)
  // 会在回退时长为 0（旧行为）时仍冒出一个——单测就是这么把它抓出来的。
  if (fullCount <= 0) return 0;
  return Math.max(1, Math.round(fullCount * releaseProgress));
}

/**
 * 随机挑一种彩蛋形态。
 *
 * 排除上一次那种：真随机会连撞，而连撞两次给人的观感就是"根本没随机"。
 */
export function pickEggKind(
  previous: CursorEggKind | null,
  random: () => number = Math.random,
): CursorEggKind {
  const pool = CURSOR_EGG_KINDS.filter(kind => kind !== previous);
  const source = pool.length > 0 ? pool : CURSOR_EGG_KINDS;
  return source[Math.min(source.length - 1, Math.floor(random() * source.length))] as CursorEggKind;
}
