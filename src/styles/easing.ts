/**
 * 标准缓动常量 — 与 design-tokens.css 中的 --ease-* 变量对齐。
 * 全站 GSAP 动画必须使用这些常量，不要散写 ease 字符串。
 *
 * CSS 变量 ↔ GSAP 映射：
 *   --ease-out-expo  ↔ EASE.outExpo  (入场：快进慢停)
 *   --ease-spring    ↔ EASE.spring   (交互：弹性回弹)
 *   --ease-standard  ↔ EASE.standard (滚动/通用)
 */
export const EASE = {
  outExpo: 'expo.out',
  spring: 'back.out(1.7)',
  standard: 'power2.inOut',
} as const;
