import { nextTick, onUnmounted, ref, watch } from 'vue';
import { createHeadingIds } from '../utils/articleSlug';

/**
 * 文章目录（TOC）：生成、活跃章节追踪、弹簧指示器、锚点跳转。
 * 从 BlogDetailView 原样搬移；追踪与指示器策略勿改：
 * - 活跃章节由 IntersectionObserver 判定带（视口顶部 30%）决定；
 * - 首尾锚定由滚动位置直接归位（anchorToScrollEdges），修的是
 *   「判定带内无标题导致高亮滞留」的 bug，不是冗余逻辑；
 * - 指示器用 CSS 弹簧过渡（420ms var(--ease-spring)），静止时没有 JS 帧循环。
 */

export interface TocItem {
  id: string;
  text: string;
  level: number;
}

/** CSS 或顶栏尚不可测时的回退；正常落点复用标题的 scroll-margin-top。 */
const SCROLL_ANCHOR_OFFSET = 80;
/** 视口贴顶/贴底判定的容差（px） */
const SCROLL_EDGE_TOLERANCE = 4;
/** 活跃章节判定带：顶部让过 80px，底部让出 70% 视口 */
const ACTIVE_SECTION_ROOT_MARGIN = '-80px 0px -70% 0px';

export function useArticleToc() {
  const tocItems = ref<TocItem[]>([]);
  const activeSectionId = ref('');
  let activeSectionObserver: IntersectionObserver | undefined;
  let disposed = false;

  /**
   * 更新 TOC 弹簧指示器位置 - 基于当前活跃章节。
   * 指示器元素在 BlogTocSidebar 内渲染（全文档仅此一份），直接查询。
   */
  function updateIndicator() {
    if (disposed) return;
    const indicator = document.querySelector<HTMLElement>('.blog-detail__toc-sidebar .toc-indicator');
    if (!indicator) return;
    const nav = indicator.parentElement;
    if (!nav) return;
    const activeLink = nav.querySelector<HTMLElement>(
      `a[href="#${activeSectionId.value}"]`,
    );
    if (!activeLink) return;
    indicator.style.transform = `translate3d(0, ${activeLink.offsetTop}px, 0)`;
    indicator.style.height = `${activeLink.offsetHeight}px`;
    indicator.style.opacity = '1';
  }

  // TOC 弹簧指示器：活跃章节变化时滑动到新位置
  watch(activeSectionId, () => {
    nextTick(updateIndicator);
  });

  /** 从正文提取 h2/h3 生成目录，并启动活跃章节追踪。 */
  function setupTracking(article: HTMLElement) {
    activeSectionObserver?.disconnect();
    activeSectionObserver = undefined;

    const headings = Array.from(article.querySelectorAll<HTMLHeadingElement>('h2, h3'));
    // 语义化锚点：slug 取自标题文本（保留中文），作者已写 id 的标题优先沿用。
    // 旧实现的 section-N 既不可读也不可分享，见 utils/articleSlug。
    const ids = createHeadingIds(headings.map(heading => ({
      id: heading.id,
      text: heading.textContent?.trim() ?? '',
    })));
    tocItems.value = headings.map((heading, index) => {
      const id = ids[index] || `section-${index + 1}`;
      heading.id = id;
      return {
        id,
        text: heading.textContent?.trim() || `章节 ${index + 1}`,
        level: Number(heading.tagName.slice(1)),
      };
    });
    if (!tocItems.value.length) return;

    const headingEls = tocItems.value
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null);
    if (!headingEls.length) return;

    activeSectionObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);

        if (visible.length > 0) {
          activeSectionId.value = visible[0].target.id;
        }
      },
      {
        rootMargin: ACTIVE_SECTION_ROOT_MARGIN,
        threshold: 0,
      },
    );

    headingEls.forEach((el) => activeSectionObserver!.observe(el));

    // 指示器初始定位（等目录链接渲染完成）
    nextTick(updateIndicator);
  }

  /** 文章元素缺失时清空目录（保持与原实现一致：只清 items，不动活跃章节与观察器）。 */
  function clear() {
    tocItems.value = [];
  }

  /**
   * TOC 首尾锚定：视口贴住文章顶部/底部时，IntersectionObserver 的判定带内
   * 往往没有任何标题，活跃章节会停留在旧值——表现为「目录高亮和当前阅读
   * 位置不匹配」。这两个边界情形由滚动位置直接归位，中段仍交给 IO 追踪。
   */
  function anchorToScrollEdges(currentY: number) {
    if (!tocItems.value.length) return;
    const atTop = currentY <= SCROLL_EDGE_TOLERANCE;
    const atBottom = window.innerHeight + currentY >= document.documentElement.scrollHeight - SCROLL_EDGE_TOLERANCE;
    if (atTop) {
      const firstId = tocItems.value[0].id;
      if (activeSectionId.value !== firstId) activeSectionId.value = firstId;
    } else if (atBottom) {
      const lastId = tocItems.value[tocItems.value.length - 1].id;
      if (activeSectionId.value !== lastId) activeSectionId.value = lastId;
    }
  }

  function scrollToHeading(id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    const cssOffset = Number.parseFloat(getComputedStyle(el).scrollMarginTop) || SCROLL_ANCHOR_OFFSET;
    const topbar = document.querySelector('.site-topbar:not(.site-topbar--focused) .site-topbar__frame');
    const offset = Math.max(cssOffset, topbar ? topbar.getBoundingClientRect().bottom + 12 : 0);
    const top = el.getBoundingClientRect().top + window.scrollY - offset;
    scrollToPosition(top);
  }

  function scrollToPosition(top: number) {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top, behavior: reducedMotion ? 'auto' : 'smooth' });
  }

  onUnmounted(() => {
    disposed = true;
    activeSectionObserver?.disconnect();
    activeSectionObserver = undefined;
  });

  return {
    tocItems,
    activeSectionId,
    setupTracking,
    clear,
    anchorToScrollEdges,
    scrollToHeading,
    scrollToPosition,
    updateIndicator,
  };
}
