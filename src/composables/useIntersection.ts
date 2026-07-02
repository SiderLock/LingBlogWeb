import { ref, watch, onUnmounted, type Ref } from 'vue';

/**
 * 监听元素是否在视口内，返回响应式 isIntersecting ref。
 * 可用于按需暂停 JS 高频计算（如 mousemove、requestAnimationFrame）。
 *
 * @param target - 要监听的元素 ref
 * @param options - IntersectionObserver 选项（threshold 默认 0.1）
 * @returns isIntersecting 响应式 ref
 */
export function useIntersection(
  target: Ref<HTMLElement | null>,
  options: IntersectionObserverInit = {}
) {
  const isIntersecting = ref(false);
  let observer: IntersectionObserver | null = null;

  function cleanup() {
    observer?.disconnect();
    observer = null;
  }

  function observe(el: HTMLElement) {
    cleanup();
    observer = new IntersectionObserver(
      ([entry]) => {
        isIntersecting.value = entry.isIntersecting;
      },
      { threshold: 0.1, ...options }
    );
    observer.observe(el);
  }

  // 监听 target 变化，自动挂载/卸载 observer
  const stopWatch = watch(
    target,
    (el) => {
      if (el) observe(el);
      else cleanup();
    },
    { immediate: true }
  );

  onUnmounted(() => {
    stopWatch();
    cleanup();
  });

  return { isIntersecting };
}
