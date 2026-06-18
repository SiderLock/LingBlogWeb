import { onMounted, onUnmounted, ref, type Ref } from 'vue';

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
 *   const { target } = useScrollReveal();
 *   // <div ref="target" data-reveal>...</div>
 */
export function useScrollReveal(options?: ScrollRevealOptions): { target: Ref<HTMLElement | null> } {
  const target = ref<HTMLElement | null>(null);
  let observer: IntersectionObserver | null = null;

  const opts = {
    threshold: options?.threshold ?? 0.15,
    rootMargin: options?.rootMargin ?? '0px 0px -10% 0px',
    once: options?.once ?? true,
  };

  onMounted(() => {
    if (!target.value) return;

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

    observer.observe(target.value);
  });

  onUnmounted(() => {
    observer?.disconnect();
    observer = null;
  });

  return { target };
}
