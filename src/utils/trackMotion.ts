/**
 * 轨道落版节奏表：每轨「入场性格」的唯一真源。
 *
 * 切轨时长、spring 刚度、stagger 间隔原先散落在 HomeView 的
 * executeTrackSwitch / playTrackTransition 与 TrackWatermark / KineticString
 * 各自的常量里，改一轨动效要在三处对拍。这里收成表，WAAPI 与水印/hub
 * 同窗参数从表读出。
 */

export interface TrackMotionProfile {
  /** 入场 y 位移（px，向下为正） */
  enterY: number;
  /** 入场 scale 起点 */
  enterScale: number;
  /** 退场 y 位移 */
  exitY: number;
  /** 退场 scale 终点 */
  exitScale: number;
  /** WAAPI spring 刚度（内容落座） */
  springStiffness: number;
  /** WAAPI spring 阻尼 */
  springDamping: number;
  /** 子元素交错间隔（ms） */
  staggerMs: number;
  /** 落定后中枢点亮时长（ms），与水印 FLIP 同窗 */
  settleLitMs: number;
  /** 一句话性格注释，给测试与文档读 */
  character: 'settle' | 'pop' | 'converge' | 'lift';
}

/** 与 HomeView playTrackTransition 原实现对齐的默认参数。 */
const DEFAULT_MOTION: Omit<TrackMotionProfile, 'character'> = {
  enterY: 56,
  enterScale: 0.97,
  exitY: -34,
  exitScale: 0.985,
  springStiffness: 220,
  springDamping: 24,
  staggerMs: 70,
  settleLitMs: 720,
};

/**
 * 五轨性格：
 * 0 欢迎 — 沉降（大位移、软着陆）
 * 1 档案 — 沉降偏稳
 * 2 博客 — 落座（内容从下方坐进画面）
 * 3 友链 — 弹跳（最弹的入场）
 * 4 编年史 — 合拢（左右向中间合）
 */
export const TRACK_MOTION: TrackMotionProfile[] = [
  { ...DEFAULT_MOTION, enterY: 48, enterScale: 0.98, character: 'settle' },
  { ...DEFAULT_MOTION, enterY: 52, enterScale: 0.975, character: 'settle' },
  { ...DEFAULT_MOTION, enterY: 56, enterScale: 0.97, character: 'lift' },
  {
    ...DEFAULT_MOTION,
    enterY: 40,
    enterScale: 0.96,
    exitY: -28,
    springStiffness: 320,
    springDamping: 17,
    staggerMs: 50,
    character: 'pop',
  },
  {
    ...DEFAULT_MOTION,
    enterY: 36,
    enterScale: 0.985,
    exitY: -26,
    staggerMs: 60,
    character: 'converge',
  },
];

export function resolveTrackMotion(index: number): TrackMotionProfile {
  const safe = Math.min(Math.max(Math.round(index), 0), TRACK_MOTION.length - 1);
  return TRACK_MOTION[safe] ?? TRACK_MOTION[0]!;
}

/** 切轨飞行时长（秒）：上翻更迅捷，下翻更有沉降重量。 */
export function resolveTrackSwitchDuration(direction: -1 | 0 | 1, distance = 1): number {
  const base = direction < 0 ? 0.76 : direction > 0 ? 0.94 : 0.86;
  return Math.min(1.08, base + Math.max(0, distance - 1) * 0.1);
}
