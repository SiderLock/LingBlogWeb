import { onMounted, onBeforeUnmount, type Ref } from 'vue';
import Lenis from 'lenis';

/**
 * Lenis 滚动物理引擎封装
 *
 * Lenis 使用原生 scrollTop（非 transform），原生 scroll 事件正常触发。
 * 本 composable 仅管理 Lenis 生命周期 + rAF 循环。
 *
 * 重要：prevent: () => true 禁止 Lenis 监听 wheel/touch 事件，
 * Lenis 仅作为程序化 scrollTo 的物理执行器（lerp 阻尼插值），
 * 滚轮/触摸由 HomeView 的离散轨道引擎 handleDiscreteWheel 劫持。
 *
 * @param scrollContainerRef 滚动容器元素 ref（必须保持 overflow-y: scroll/auto）
 * @param lenisRef 外部 ref，用于跨 composable 共享 Lenis 实例
 * @param onRaf 每帧回调，接收 Lenis 的物理滚动值（instance.scroll），
 *             用于收拢滚动数据源，替代 @vueuse/core 的 useScroll
 */
export function useLenis(
  scrollContainerRef: Ref<HTMLElement | null>,
  lenisRef: Ref<Lenis | null>,
  onRaf?: (scroll: number) => void,
) {
  let rafId: number | null = null;
  let instance: Lenis | null = null;

  function startRaf() {
    if (!instance || rafId !== null) return;
    rafId = requestAnimationFrame(raf);
  }

  function raf(time: number) {
    if (!instance) {
      rafId = null;
      return;
    }

    instance.raf(time);
    onRaf?.(instance.scroll);

    // 首页只用 Lenis 执行程序化切轨。动画结束后停止常驻 rAF，
    // 下一次 scrollTo 前由调用方重新唤醒，保留阻尼同时消除空转。
    if (instance.isScrolling) {
      rafId = requestAnimationFrame(raf);
    } else {
      rafId = null;
    }
  }

  onMounted(() => {
    if (!scrollContainerRef.value) return;

    instance = new Lenis({
      wrapper: scrollContainerRef.value,
      content: scrollContainerRef.value,
      lerp: 0.08, // 核心阻尼参数 — 0.08 漂浮感，0.1 适中
      wheelMultiplier: 1.2,
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: true,
      syncTouch: true,
      // 关键：禁止 Lenis 监听 wheel/touch 事件
      // Lenis 仅作为 scrollTo() 的物理执行器，滚轮/触摸由离散轨道引擎劫持
      prevent: () => true,
    });

    lenisRef.value = instance;
    onRaf?.(instance.scroll);
  });

  onBeforeUnmount(() => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    instance?.destroy();
    instance = null;
    lenisRef.value = null;
  });

  return { startRaf };
}
