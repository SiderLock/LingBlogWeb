import { onUnmounted, watch, type Ref } from 'vue';

/**
 * Mermaid 图表渲染机（从 BlogDetailView 原样搬移）。
 *
 * 渲染策略（勿改，均为实测踩坑后的设计）：
 * - 首次渲染处理全部未处理图；主题切换重绘只画视口内的图，其余交给
 *   IntersectionObserver 在接近视口时再画，图表之间让出一帧避免阻塞主线程。
 * - 主题切换等转场结束 + 120ms 防抖后才重绘，切换瞬间不得重绘整篇文章。
 * - 每一步都带 stale 卫语句： disposed / 页面隐藏 / 代际过期 三者任一成立即放弃，
 *   收敛到 isStale() 一个函数（页面隐藏的 watch 本身也会推换代际，双保险）。
 */

export interface MermaidRendererOptions {
  /** 文章正文根元素（.mermaid 容器的查询范围） */
  articleRef: Ref<HTMLElement | null>;
  /** 暗色主题：mermaid.initialize 按它切换调色板 */
  isDark: Ref<boolean>;
  /** 主题转场进行中：getter，转场结束才允许重绘 */
  isThemeTransitioning: () => boolean;
  /** 页面可见性（标签页隐藏时取消挂起任务） */
  documentVisible: Ref<boolean>;
  /** 文章内容是否已在 DOM（恢复可见时判断是否需要重绘） */
  hasContent: () => boolean;
  /** 图表渲染完成后回调（视图用于刷新滚动度量） */
  onRendered?: () => void;
}

// 模块级缓存：mermaid 体积大，跨组件实例复用加载 Promise
let mermaidModulePromise: Promise<typeof import('mermaid')> | undefined;

// 主题切换重绘的防抖窗口：等转场动画基本结束
const MERMAID_THEME_RERENDER_DEBOUNCE_MS = 120;

/** 图表卡片的横向滚动层：卡片留背景与边框，滚动与两端渐隐在这里 */
const MERMAID_SCROLL_CLASS = 'mermaid__scroll';

/**
 * 把 mermaid 默认的「缩放塞进容器」改写成自然尺寸。
 *
 * mermaid 渲染完会给 SVG 写 `width="100%"` + 内联 `max-width: <自然宽>px`，于是图形永远
 * 摊满容器宽度：一张自然宽 9000px 的流程图在 326px 的窄屏上被压到 3%，节点文字实测只剩
 * 0.5px——图还在，字没人看得见，而且因为不产生溢出，容器连横滑都滑不动。
 *
 * 这里直接把宽高写回 viewBox 的尺寸（viewBox 就是自然像素尺寸）：图上文字始终按 100%
 * 渲染，放得下就居中、放不下就交给容器的横向滚动，滚动手感与代码块、表格一致。
 * 用内联样式而不是只改属性：站点样式表里的任何 width/max-width 规则都不该再把图压回去。
 */
function applyNaturalSvgSize(element: HTMLElement) {
  const svg = element.querySelector('svg');
  const viewBox = svg?.viewBox?.baseVal;
  if (!svg || !viewBox || !viewBox.width || !viewBox.height) return;
  const width = Math.round(viewBox.width);
  svg.style.maxWidth = 'none';
  svg.style.width = `${width}px`;
  svg.style.height = 'auto';

  // 横向滚动与两端渐隐放在内层滚动层上，卡片自己保留背景与边框：
  // 把 mask 直接打在卡片上会连卡片的边框一起溶掉。
  const first = element.firstElementChild;
  const scroller = first instanceof HTMLElement && first.classList.contains(MERMAID_SCROLL_CLASS)
    ? first
    : element.appendChild(Object.assign(document.createElement('div'), { className: MERMAID_SCROLL_CLASS }));
  if (svg.parentElement !== scroller) scroller.appendChild(svg);
}

export function useMermaidRenderer(options: MermaidRendererOptions) {
  const { articleRef, isDark, isThemeTransitioning, documentVisible, hasContent, onRendered } = options;

  let disposed = false;
  let renderGeneration = 0;
  let themeRerenderTimer: number | undefined;
  let visibilityObserver: IntersectionObserver | undefined;
  const frameResolvers = new Map<number, (active: boolean) => void>();

  function isStale(generation: number): boolean {
    return disposed || !documentVisible.value || generation !== renderGeneration;
  }

  async function render(opts: { rerenderOnly?: boolean } = {}) {
    if (disposed || !documentVisible.value) return;
    const rerenderOnly = opts.rerenderOnly ?? false;
    const selector = rerenderOnly
      ? '.mermaid[data-mermaid-source], .mermaid:not([data-processed])'
      : '.mermaid:not([data-processed])';
    const candidates = articleRef.value?.querySelectorAll<HTMLElement>(selector);
    if (!candidates?.length) return;

    const generation = ++renderGeneration;
    visibilityObserver?.disconnect();
    visibilityObserver = undefined;

    const elements = [...candidates];
    elements.forEach((element) => {
      const source = element.dataset.mermaidSource || element.textContent?.trim() || '';
      element.dataset.mermaidSource = source;
    });

    let renderQueue = elements;
    if (rerenderOnly) {
      // 视口中心最近的图优先；只立即重绘当前视口内的图，
      // 其余交给 IntersectionObserver 在接近视口时再画，避免切换瞬间重绘整篇文章。
      const viewportMiddle = window.innerHeight / 2;
      elements.sort((a, b) => {
        const rectA = a.getBoundingClientRect();
        const rectB = b.getBoundingClientRect();
        return Math.abs(rectA.top + rectA.height / 2 - viewportMiddle)
          - Math.abs(rectB.top + rectB.height / 2 - viewportMiddle);
      });
      renderQueue = elements.filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.bottom >= 0 && rect.top <= window.innerHeight;
      });
    }

    mermaidModulePromise ??= import('mermaid');
    const { default: mermaid } = await mermaidModulePromise;
    if (isStale(generation)) return;
    const dark = isDark.value;

    mermaid.initialize({
      startOnLoad: false,
      theme: 'base',
      darkMode: dark,
      securityLevel: 'strict',
      themeVariables: dark ? {
        background: '#1a1612',
        primaryColor: '#3d342b',
        primaryTextColor: '#fff4e8',
        primaryBorderColor: '#ffb369',
        lineColor: '#d8b48e',
        secondaryColor: '#332820',
        tertiaryColor: '#27211d',
        textColor: '#fff4e8',
        mainBkg: '#2e2822',
        nodeBorder: '#ffb369',
        clusterBkg: '#241f1a',
        clusterBorder: '#705540',
        edgeLabelBackground: '#241f1a',
        fontFamily: 'Inter, HarmonyOS Sans SC, sans-serif',
      } : {
        background: '#fffcf8',
        primaryColor: '#fff0df',
        primaryTextColor: '#3d2f28',
        primaryBorderColor: '#e67e22',
        lineColor: '#806757',
        secondaryColor: '#f5e7f7',
        tertiaryColor: '#e8f5fb',
        textColor: '#3d2f28',
        mainBkg: '#fff8f0',
        nodeBorder: '#e67e22',
        clusterBkg: '#fff4e6',
        clusterBorder: '#d7b89f',
        edgeLabelBackground: '#fffcf8',
        fontFamily: 'Inter, HarmonyOS Sans SC, sans-serif',
      },
    });

    for (const element of renderQueue) {
      if (isStale(generation)) return; // 期间主题再次切换，放弃本轮
      element.dataset.mermaidTheme = dark ? 'dark' : 'light';
      if (rerenderOnly) {
        element.removeAttribute('data-processed');
        element.textContent = element.dataset.mermaidSource || '';
      }
      try {
        await mermaid.run({ nodes: [element], suppressErrors: true });
        if (isStale(generation)) return;
        applyNaturalSvgSize(element);
        element.setAttribute('data-processed', 'true');
        element.setAttribute('data-cursor-label', '缩放');
        element.setAttribute('tabindex', '0');
        element.setAttribute('role', 'img');
        if (!element.getAttribute('aria-label')) {
          element.setAttribute('aria-label', 'Mermaid 图表，点击打开缩放预览');
        }
      } catch (err) {
        if (isStale(generation)) return;
        console.error('[blog] mermaid render failed', err);
      }
      // 图表之间插入一帧，避免连续重绘多个图表时长时间阻塞主线程
      if (renderQueue.length > 1 && !(await nextFrame(generation))) return;
    }

    if (isStale(generation)) return;

    if (rerenderOnly) {
      const deferred = elements.filter((element) => !renderQueue.includes(element));
      if (deferred.length) {
        visibilityObserver = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              const target = entry.target as HTMLElement;
              visibilityObserver?.unobserve(target);
              void renderSingle(target, dark, mermaid, generation);
            }
          },
          { rootMargin: '120% 0px 120% 0px' },
        );
        deferred.forEach((element) => visibilityObserver?.observe(element));
      }
    }
    onRendered?.();
  }

  async function renderSingle(
    element: HTMLElement,
    dark: boolean,
    mermaid: typeof import('mermaid').default,
    generation: number,
  ) {
    if (isStale(generation)) return;
    element.dataset.mermaidTheme = dark ? 'dark' : 'light';
    element.removeAttribute('data-processed');
    element.textContent = element.dataset.mermaidSource || '';
    try {
      await mermaid.run({ nodes: [element], suppressErrors: true });
      if (isStale(generation)) return;
      applyNaturalSvgSize(element);
      element.setAttribute('data-processed', 'true');
      element.setAttribute('data-cursor-label', '缩放');
      element.setAttribute('tabindex', '0');
      element.setAttribute('role', 'img');
      if (!element.getAttribute('aria-label')) {
        element.setAttribute('aria-label', 'Mermaid 图表，点击打开缩放预览');
      }
      onRendered?.();
    } catch (err) {
      if (isStale(generation)) return;
      console.error('[blog] mermaid render failed', err);
    }
  }

  function nextFrame(generation: number): Promise<boolean> {
    return new Promise((resolve) => {
      const frameId = window.requestAnimationFrame(() => {
        frameResolvers.delete(frameId);
        resolve(!isStale(generation));
      });
      frameResolvers.set(frameId, resolve);
    });
  }

  function cancelFrames() {
    frameResolvers.forEach((resolve, frameId) => {
      window.cancelAnimationFrame(frameId);
      resolve(false);
    });
    frameResolvers.clear();
  }

  // 主题切换时延后重绘：等待主题转场结束再渲染，且用防抖合并连续切换。
  function scheduleThemeRerender() {
    if (disposed || !documentVisible.value) return;
    if (themeRerenderTimer !== undefined) {
      window.clearTimeout(themeRerenderTimer);
    }
    themeRerenderTimer = window.setTimeout(() => {
      themeRerenderTimer = undefined;
      if (!disposed && documentVisible.value) void render({ rerenderOnly: true });
    }, MERMAID_THEME_RERENDER_DEBOUNCE_MS);
  }

  // 页面隐藏：取消全部挂起任务；恢复可见：只重绘视口内的图
  watch(documentVisible, (visible) => {
    if (disposed) return;
    if (!visible) {
      if (themeRerenderTimer !== undefined) {
        window.clearTimeout(themeRerenderTimer);
        themeRerenderTimer = undefined;
      }
      visibilityObserver?.disconnect();
      visibilityObserver = undefined;
      renderGeneration += 1;
      cancelFrames();
      return;
    }
    if (hasContent()) void render({ rerenderOnly: true });
  });

  // 主题切换：等转场结束后再重绘 mermaid；无转场（长页面瞬时切换）时立即调度。
  watch([isDark, isThemeTransitioning], ([, transitioning]) => {
    if (transitioning) return;
    scheduleThemeRerender();
  });

  onUnmounted(() => {
    disposed = true;
    renderGeneration += 1;
    if (themeRerenderTimer !== undefined) {
      window.clearTimeout(themeRerenderTimer);
      themeRerenderTimer = undefined;
    }
    visibilityObserver?.disconnect();
    visibilityObserver = undefined;
    cancelFrames();
  });

  return { render };
}
