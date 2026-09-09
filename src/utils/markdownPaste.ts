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
// GFM 表格的分隔行（第二行），与 markdown-it table 规则的判据一致：
// 首字符必须是 |、- 或 :，且整行只由这些字符和空白组成。
const TABLE_DELIMITER_ROW_PATTERN = /^[ \t]*[|:-][-:| \t]*$/;
// 具有块级语义的 HTML 标签：出现任一即认为 HTML 是可信的富内容。
const SEMANTIC_HTML_PATTERN = /<(?:h[1-6]|ul|ol|li|pre|blockquote|table|thead|tbody|tr|td|th|hr|img|figure|dl|dt|dd)\b/i;
// 裸 <pre> 包裹：代码编辑器把整段文本原样塞进 pre，HTML 里没有任何额外格式。
// 注意浏览器会在粘贴时补上 <html><head></head><body> 外壳，所以不能锚定 ^…$，
// 改为「剥掉外壳后，整个 body 只剩一个 pre」。
const BARE_PRE_WRAPPER_PATTERN = /^<pre(?:\s[^>]*)?>([\s\S]*)<\/pre>$/i;
const HTML_SHELL_PATTERN = /^\s*(?:<meta[^>]*>)?<html[^>]*>\s*<head[^>]*>[\s\S]*?<\/head>\s*<body[^>]*>([\s\S]*?)<\/body>\s*<\/html>\s*$/i;
// pre 内部仍有这些标签或内联样式，说明是渲染后的代码（带高亮/结构），不能当纯文本。
const PRE_INNER_FORMATTING_PATTERN = /<(?:code|span|div|p|table|thead|tbody|tr|td|th|h[1-6]|ul|ol|li|img|a|strong|em|b|i|br)\b|\sstyle\s*=/i;

export function containsMarkdownSyntax(text: string): boolean {
  return BLOCK_MARKER_PATTERN.test(text)
    || INLINE_MARKER_PATTERN.test(text)
    || containsMarkdownTable(text);
}

/**
 * 裸 <pre> 包裹的纯文本：等价于 <br> 退化形态，不算「富内容」。
 * 例如从代码编辑器复制 markdown 源码时，剪贴板 HTML 往往只是 `<pre>原文</pre>`，
 * 浏览器读取时又补上 <html><body> 外壳，因此先剥壳再判断。
 */
export function isBarePreWrapper(html: string): boolean {
  const trimmed = html.trim();
  const shell = HTML_SHELL_PATTERN.exec(trimmed);
  const inner = (shell ? shell[1] : trimmed).trim();
  const match = BARE_PRE_WRAPPER_PATTERN.exec(inner);
  return Boolean(match) && !PRE_INNER_FORMATTING_PATTERN.test(match![1]);
}

export function hasSemanticBlockHtml(html: string): boolean {
  return SEMANTIC_HTML_PATTERN.test(html);
}

/**
 * 文本是否含 GFM 表格：表头行含 `|`，紧随的下一行是合法分隔行。
 * 只认这两行，与 markdown-it 的 table 块规则一致，避免把普通竖线文本误判成表格。
 */
export function containsMarkdownTable(text: string): boolean {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i + 1 < lines.length; i += 1) {
    const header = lines[i];
    const delimiter = lines[i + 1];
    if (header.includes('|') && delimiter.includes('|') && TABLE_DELIMITER_ROW_PATTERN.test(delimiter)) {
      return true;
    }
  }
  return false;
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
 * - HTML 含块级语义标签：按 HTML 处理，保留原始富格式；
 * - HTML 只是裸 <pre> 包裹的原文：等价退化形态，按 markdown 解析。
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
  return isBarePreWrapper(html) || !hasSemanticBlockHtml(html);
}
