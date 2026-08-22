import { onMounted, onBeforeUnmount, watch, type Ref } from 'vue';
import Lenis from 'lenis';
import { useMotionLifecycle } from './useMotionLifecycle';

/**
 * Lenis 滚动物理引擎封装
 *
 * Lenis 使用原生 scrollTop（非 transform），原生 scroll 事件正常触发。
 * 本 composable 仅管理 Lenis 生命周期 + rAF 循环。
 *
 * 重要：创建后立即 stop()——Lenis 的 wheel/touch 监听全部失效，
 * 它只作为程序化 scrollTo 的物理执行器（lerp 阻尼插值）。
 * 滚轮/触摸由 HomeView 的离散轨道引擎全权接管。
 * 注意：stop() 之后所有程序化 scrollTo 必须带 { force: true }，
 * 否则会被 isStopped 守卫静默丢弃（见 lenis 源码 scrollTo 入口）。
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
  const lifecycle = useMotionLifecycle();
  lifecycle.start();
  let rafId: number | null = null;
  let instance: Lenis | null = null;

  function stopRaf() {
    if (rafId === null) return;
    cancelAnimationFrame(rafId);
    rafId = null;
  }

  function settleWithoutMotion() {
    if (!instance || !lifecycle.reducedMotion.value) return;
    // reduced-motion 保留目标状态，但跳过 Lenis 的连续插值帧。
    instance.scrollTo(instance.targetScroll, { immediate: true, force: true });
    onRaf?.(instance.scroll);
  }

  function startRaf() {
    if (!instance || rafId !== null) return;
    if (!lifecycle.documentVisible.value) return;
    if (lifecycle.reducedMotion.value) {
      settleWithoutMotion();
      return;
    }
    rafId = requestAnimationFrame(raf);
  }

  function raf(time: number) {
    if (!instance) {
      rafId = null;
      return;
    }

    if (!lifecycle.documentVisible.value) {
      stopRaf();
      return;
    }
    if (lifecycle.reducedMotion.value) {
      settleWithoutMotion();
      stopRaf();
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
    });

    // 彻底停用 Lenis 的原生气输入消费：stop() 后其 wheel/touch 监听
    // 在入口处直接返回，不再与离散轨道引擎抢方向盘。
    instance.stop();

    lenisRef.value = instance;
    onRaf?.(instance.scroll);
  });

  watch(
    [lifecycle.documentVisible, lifecycle.reducedMotion],
    ([visible, reduced]) => {
      if (!visible || reduced) {
        if (reduced) settleWithoutMotion();
        stopRaf();
      } else if (instance?.isScrolling) {
        startRaf();
      }
    },
  );

  lifecycle.registerCleanup(stopRaf);

  onBeforeUnmount(() => {
    stopRaf();
    instance?.destroy();
    instance = null;
    lenisRef.value = null;
    lifecycle.stop();
  });

  return { startRaf, stopRaf };
}
