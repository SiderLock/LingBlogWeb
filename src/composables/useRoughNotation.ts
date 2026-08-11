import { onUnmounted, type Ref } from 'vue';

type AnnotationType = 'underline' | 'box' | 'circle' | 'highlight' | 'strike-through' | 'crossed-off' | 'bracket';

const VALID_TYPES: readonly string[] = [
  'underline', 'box', 'circle', 'highlight',
  'strike-through', 'crossed-off', 'bracket',
] as const;

/**
 * RoughNotation 手绘风动态高亮 composable
 *
 * 扫描文章容器内 [data-rn] 标记的元素，在进入视口时
 * 以手绘动画绘制高亮/下划线/框选等标注效果。
 *
 * 用法：在 Markdown 中写 <mark data-rn="highlight">文本</mark>
 * 支持 type: highlight | underline | box | circle | bracket
 *
 * 与 motion inView 的 scroll-reveal 协调：
 * scroll-reveal 使用 rootMargin -10%，本 composable 使用 -15%，
 * 并附加 400ms 延迟，确保标注在元素淡入动画完成后才绘制。
 */
export function useRoughNotation(articleRef: Ref<HTMLElement | null>) {
  type AnnotationHandle = { isShowing: () => boolean; show: () => void; remove: () => void };
  type AnnotationItem = { annotation: AnnotationHandle; el: HTMLElement };
  let items: AnnotationItem[] = [];
  let observer: IntersectionObserver | null = null;
  let setupGeneration = 0;
  const showTimers = new Set<number>();

  // 日照金山色板 + 深色模式适配
  const isDark = () => document.documentElement.getAttribute('data-theme') === 'dark';

  function getColor(type: string): string {
    const dark = isDark();
    const palette: Record<string, [string, string]> = {
      highlight: ['rgba(255, 200, 80, 0.35)', 'rgba(255, 200, 80, 0.25)'],
      underline: ['rgba(245, 158, 66, 0.9)', 'rgba(255, 180, 80, 0.95)'],
      box: ['rgba(100, 180, 255, 0.7)', 'rgba(120, 200, 255, 0.8)'],
      circle: ['rgba(150, 100, 255, 0.7)', 'rgba(170, 130, 255, 0.8)'],
      bracket: ['rgba(255, 138, 128, 0.8)', 'rgba(255, 160, 150, 0.9)'],
    };
    const colors = palette[type] || palette.highlight;
    return dark ? colors[1] : colors[0];
  }

  async function setup() {
    if (!articleRef.value) return;

    const markers = articleRef.value.querySelectorAll<HTMLElement>('[data-rn]');
    if (markers.length === 0) {
      cleanup();
      return;
    }

    cleanup();
    const generation = setupGeneration;
    const { annotate } = await import('rough-notation');
    if (generation !== setupGeneration || !articleRef.value) return;
    items = [];

    for (const el of Array.from(markers)) {
      const rawType = el.dataset.rn || 'highlight';
      const type: AnnotationType = VALID_TYPES.includes(rawType)
        ? rawType as AnnotationType
        : 'highlight';
      const annotation = annotate(el, {
        type,
        color: getColor(type),
        strokeWidth: type === 'highlight' ? 0 : 2,
        padding: type === 'highlight' ? 2 : 5,
        animationDuration: 800,
        animate: true,
        iterations: 2,
        multiline: type === 'highlight' || type === 'underline',
      });
      items.push({ annotation, el });
    }

    // IntersectionObserver：元素进入视口后延迟 400ms 绘制
    // rootMargin -15% 比 scroll-reveal 的 -10% 更晚触发，
    // 确保元素淡入动画先完成
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const item = items.find((a) => a.el === entry.target);
            if (item && !item.annotation.isShowing()) {
              const timer = window.setTimeout(() => {
                showTimers.delete(timer);
                if (generation === setupGeneration) item.annotation.show();
              }, 400);
              showTimers.add(timer);
            }
            observer?.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -15% 0px', threshold: 0 }
    );

    items.forEach(({ el }) => observer?.observe(el));
  }

  function cleanup() {
    setupGeneration++;
    observer?.disconnect();
    observer = null;
    showTimers.forEach((timer) => window.clearTimeout(timer));
    showTimers.clear();
    items.forEach(({ annotation }) => {
      try {
        annotation.remove();
      } catch {
        /* 元素可能已被 v-html 清空 */
      }
    });
    items = [];
  }

  onUnmounted(cleanup);

  return { setup, cleanup };
}
