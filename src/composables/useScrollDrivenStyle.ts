import { type Ref, watch } from 'vue';
import { useScroll } from '@vueuse/core';

/**
 * 通过原生 DOM 操作传递滚动位置，绕过 Vue 响应式系统，
 * 避免每帧触发 VNode diff 和重绘。
 *
 * 适用于滚动驱动的动画（transform、opacity 等），
 * 当 Vue 的 computed → :style 管线开销过大时使用。
 */
export function useScrollDrivenStyle(
  container: Ref<HTMLElement | null>,
  callback: (scrollTop: number) => void
) {
  const { y } = useScroll(container);
  watch(y, (val) => callback(val), { flush: 'sync' });
}
