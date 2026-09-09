/**
 * 粘贴内容的格式判定：剪贴板同时带 text/html 时，ProseMirror 会优先按 HTML 解析，
 * 于是从编辑器复制的 markdown 源码（HTML 只是 `<br>` 拼起来的退化形态）会被当纯文本，
 * `#`、`**`、``` 等语法原样留下，排版全丢。
 *
 * 这里给出一个保守判据：只有「文本确实像 markdown」且「HTML 没有块级语义」时才改走
 * markdown 解析。从网页/富文本复制的真实 HTML 仍按 HTML 处理，不破坏原有行为。
 */

// 块级 markdown 标记：标题、引用、列表、围栏代码块、分割线。
const BLOCK_MARKER_PATTERN = /^(?:#{1,6}[ \t]|>[ \t]?|[-*+][ \t]|\d+[.)][ \t]|`{3,}|~{3,}|(?:-{3,}|\*{3,}|_{3,})[ \t]*$)/m;
// 行内 markdown 标记：加粗、行内代码、链接。
const INLINE_MARKER_PATTERN = /(?:\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\[[^\]\n]+\]\([^)\n]+\))/;
// 具有块级语义的 HTML 标签：出现任一即认为 HTML 是可信的富内容。
const SEMANTIC_HTML_PATTERN = /<(?:h[1-6]|ul|ol|li|pre|blockquote|table|thead|tbody|tr|td|th|hr|img|figure|dl|dt|dd)\b/i;

export function containsMarkdownSyntax(text: string): boolean {
  return BLOCK_MARKER_PATTERN.test(text) || INLINE_MARKER_PATTERN.test(text);
}

export function hasSemanticBlockHtml(html: string): boolean {
  return SEMANTIC_HTML_PATTERN.test(html);
}

export interface PastedContentDecision {
  text: string;
  html: string;
  /** 用户按住 Shift 粘贴（浏览器约定的「粘贴为纯文本」）。 */
  plainText?: boolean;
}

/**
 * 是否应把本次粘贴的纯文本按 markdown 解析。
 *
 * - Shift 粘贴：尊重用户意图，按字面文本插入；
 * - 只有纯文本、没有 HTML：交给编辑器默认的文本粘贴路径（tiptap-markdown 已接管）；
 * - 文本不含 markdown 语法：按 HTML 处理；
 * - HTML 含块级语义标签：按 HTML 处理，保留原始富格式。
 */
export function shouldParsePastedMarkdown({
  text,
  html,
  plainText = false,
}: PastedContentDecision): boolean {
  if (plainText) return false;
  if (typeof text !== 'string' || text.trim() === '') return false;
  if (typeof html !== 'string' || html.trim() === '') return false;
  if (!containsMarkdownSyntax(text)) return false;
  return !hasSemanticBlockHtml(html);
}
