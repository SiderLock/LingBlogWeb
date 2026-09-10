import { readCodeSnippet } from '../utils/codeSnippets';

/**
 * 博客正文的 DOM 后处理（渲染管线之外的呈现增强）。
 *
 * 全部操作都在 DOMPurify 清洗**之后**的已净化 DOM 上进行，并且只用
 * createElement/textContent 组装新节点，不引入任何新的 innerHTML 注入面。
 *
 * 四件事：
 * 1. 标题锚点——TOC 之外再给每个 h2/h3 一个可复制、可深链的 `#`；
 * 2. 图片 figure 化——单独的图片包成 figure/figcaption，并标记为可放大；
 * 3. 表格包裹——超宽表格在窄屏改为容器内横向滚动，而不是把整页撑破；
 * 4. 首字下沉——首段有足够长度时放大首字，给长文一个明确的起点。
 */

/** 首字下沉的最小文本长度：短句放大首字只会显得突兀。 */
const DROPCAP_MIN_LENGTH = 34;

export interface ArticleDecorationOptions {
  /** 首字下沉开关（阅读偏好可关）。 */
  dropCap?: boolean;
}

/** h2/h3 的统一 scroll-margin 由 CSS 变量承担，这里只补锚点链接。 */
export function decorateHeadings(article: HTMLElement): void {
  article.querySelectorAll<HTMLHeadingElement>('h2[id], h3[id]').forEach((heading) => {
    if (heading.querySelector('.heading-anchor')) return;
    const anchor = document.createElement('a');
    anchor.className = 'heading-anchor';
    anchor.href = `#${heading.id}`;
    anchor.setAttribute('aria-label', `本节链接：${heading.textContent?.trim() ?? ''}`);
    anchor.setAttribute('data-cursor-label', '#');
    anchor.textContent = '#';
    heading.appendChild(anchor);
  });
}

/**
 * 图片 figure 化。
 * 只处理"段落里只有这一张图"的经典 markdown 图片；作者手写的混排图文保持原样。
 */
export function decorateImages(article: HTMLElement): void {
  article.querySelectorAll<HTMLImageElement>('p > img').forEach((img) => {
    const paragraph = img.parentElement;
    if (!paragraph || paragraph.tagName !== 'P') return;
    if (paragraph.childNodes.length !== 1) return;
    const host = paragraph.parentElement;
    if (!host) return;

    const figure = document.createElement('figure');
    figure.className = 'article-figure';
    const caption = (img.getAttribute('alt') ?? '').trim();

    // 图片本身变成按钮的语义载体：键盘可聚焦、可回车放大
    img.setAttribute('data-lightbox', 'true');
    img.setAttribute('tabindex', '0');
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', caption ? `放大图片：${caption}` : '放大图片');
    if (caption) img.setAttribute('data-cursor-label', '放大');

    // 整段替换（而不是把 figure 塞进 <p>）：figure 不能作为 <p> 的子元素
    host.replaceChild(figure, paragraph);
    figure.appendChild(img);

    if (caption) {
      const figcaption = document.createElement('figcaption');
      figcaption.className = 'article-figure__caption';
      figcaption.textContent = caption;
      figure.appendChild(figcaption);
    }
  });
}

/** 超宽表格在窄屏改为容器内横向滚动（表格本身保留 table 布局语义）。 */
export function decorateTables(article: HTMLElement): void {
  article.querySelectorAll<HTMLTableElement>('table').forEach((table) => {
    const parent = table.parentElement;
    if (parent?.classList.contains('article-table-scroll')) return;
    const wrapper = document.createElement('div');
    wrapper.className = 'article-table-scroll';
    wrapper.setAttribute('tabindex', '0');
    wrapper.setAttribute('role', 'region');
    wrapper.setAttribute('aria-label', '可横向滚动的表格');
    table.replaceWith(wrapper);
    wrapper.appendChild(table);
  });
}

function isPlainParagraph(node: Element): node is HTMLParagraphElement {
  if (node.tagName !== 'P') return false;
  // 含图/图表/公式的段落不适合下沉首字
  if (node.querySelector('img, .mermaid, .katex-display, .math-block, figure')) return false;
  return true;
}

/** 首字下沉：正文首段足够长时放大首字。 */
export function decorateDropCap(article: HTMLElement): void {
  if (article.querySelector('[data-dropcap]')) return;
  const first = Array.from(article.children).find(isPlainParagraph);
  if (!first) return;
  const text = first.textContent?.trim() ?? '';
  if (text.length < DROPCAP_MIN_LENGTH) return;
  first.setAttribute('data-dropcap', 'true');
}

/**
 * 复制按钮的源码解析：优先读寄存表，失效时退回同容器内的 <code> 文本。
 * 返回 null 表示这块代码不可复制（调用方给出失败提示）。
 */
export function resolveCopySource(button: HTMLButtonElement): string | null {
  const fromRegistry = readCodeSnippet(button.dataset.codeId);
  if (fromRegistry !== null) return fromRegistry;
  const wrapper = button.closest('.code-block-wrapper');
  const code = wrapper?.querySelector('code');
  return code?.textContent ?? null;
}

/** 一次性执行全部正文装饰。 */
export function decorateArticleContent(
  article: HTMLElement,
  options: ArticleDecorationOptions = {},
): void {
  decorateHeadings(article);
  decorateImages(article);
  decorateTables(article);
  if (options.dropCap !== false) decorateDropCap(article);
}
