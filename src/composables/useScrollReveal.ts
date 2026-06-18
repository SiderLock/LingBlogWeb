import { onMounted, onUnmounted, watch, type Ref } from 'vue';

interface ScrollRevealOptions {
  /** 视口交叉比例阈值，默认 0.15 */
  threshold?: number;
  /** root margin，默认 '0px 0px -10% 0px'（元素进入视口下方 10% 时触发） */
  rootMargin?: string;
  /** 是否只触发一次，默认 true */
  once?: boolean;
}

/**
 * 附加到元素上，当元素进入视口时添加 .is-revealed class。
 * 配合 CSS [data-reveal] / [data-reveal-stagger] 选择器使用。
 *
 * 用法：
 *   const target = ref<HTMLElement | null>(null);
 *   useScrollReveal(target);
 *   // <div ref="target" data-reveal>...</div>
 */
export function useScrollReveal(
  target: Ref<HTMLElement | null>,
  options?: ScrollRevealOptions,
): void {
  let observer: IntersectionObserver | null = null;

  const opts = {
    threshold: options?.threshold ?? 0.15,
    rootMargin: options?.rootMargin ?? '0px 0px -10% 0px',
    once: options?.once ?? true,
  };

  function startObserving(el: HTMLElement) {
    if (observer) observer.disconnect();

    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            if (opts.once && observer) {
              observer.unobserve(entry.target);
            }
          } else if (!opts.once) {
            entry.target.classList.remove('is-revealed');
          }
        }
      },
      {
        threshold: opts.threshold,
        rootMargin: opts.rootMargin,
      },
    );

    observer.observe(el);
  }

  onMounted(() => {
    if (target.value) {
      startObserving(target.value);
    }
  });

  // 如果 target 在 mounted 后才赋值（异步场景），watch 捕获
  watch(target, (el, oldEl) => {
    if (oldEl && observer) {
      observer.unobserve(oldEl);
    }
    if (el) {
      startObserving(el);
    }
  });

  onUnmounted(() => {
    observer?.disconnect();
    observer = null;
  });
}
