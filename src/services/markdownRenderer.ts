import MarkdownIt from 'markdown-it';
import type { MarkdownIt as MarkdownItInstance, RendererRule } from 'markdown-it';
import DOMPurify from 'dompurify';
import { getSafeLinkAttributes, normalizeUrl } from '../utils/url';
import { makeMarkdownLinkInert } from '../utils/markdownLinks';
import { registerCodeSnippet } from '../utils/codeSnippets';

/**
 * 博客详情页专属的 markdown 渲染管线。
 *
 * 全仓只有博客详情消费 markdown-it（管理后台编辑器走 Tiptap，列表页不渲染正文），
 * 因此管线独立成模块而不是挂在 utils 里供多处复用。从 BlogDetailView 原样搬移，
 * 渲染结果与原实现逐字节一致。
 */

type HighlightCore = typeof import('highlight.js/lib/core').default;
type LanguageDefinition = Parameters<HighlightCore['registerLanguage']>[1];

interface HighlightLanguageDefinition {
  aliases: readonly string[];
  load: () => Promise<{ default: LanguageDefinition }>;
}

let highlighter: HighlightCore | null = null;

/**
 * hljs 语言注册表：规范语言名 → 别名 + 动态加载器。
 * 新增语言只需在这里加一行（原先类型、加载器、别名三处分散，容易漏改）。
 */
const HIGHLIGHT_LANGUAGES: Record<string, HighlightLanguageDefinition> = {
  javascript: {
    aliases: ['js', 'jsx'],
    load: () => import('highlight.js/lib/languages/javascript'),
  },
  typescript: {
    aliases: ['ts', 'tsx'],
    load: () => import('highlight.js/lib/languages/typescript'),
  },
  python: {
    aliases: ['py'],
    load: () => import('highlight.js/lib/languages/python'),
  },
  java: {
    aliases: [],
    load: () => import('highlight.js/lib/languages/java'),
  },
  css: {
    aliases: [],
    load: () => import('highlight.js/lib/languages/css'),
  },
  xml: {
    aliases: ['html', 'vue'],
    load: () => import('highlight.js/lib/languages/xml'),
  },
};

// 别名 → 规范语言名（含语言名自身），由注册表推导
const HIGHLIGHT_LANGUAGE_ALIASES: Record<string, string> = Object.fromEntries(
  Object.entries(HIGHLIGHT_LANGUAGES).flatMap(([language, definition]) => [
    [language, language] as const,
    ...definition.aliases.map((alias) => [alias, language] as const),
  ]),
);

const markdown: MarkdownItInstance = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
  // 注意：highlight 只能返回 <pre><code> 的**内部内容**——markdown-it 的默认 fence
  // 规则会把它原样塞进 <pre><code> 里。代码块外壳（标题栏 / 复制按钮 / 内层 pre）
  // 由下面的 renderer.rules.fence 整体替换掉默认结构，不能在这里返回块级元素。
  highlight: function (str: string, lang: string): string {
    // Mermaid 的容器由 fence 规则产出，这里只给转义后的源码
    if (lang === 'mermaid') {
      return markdown.utils.escapeHtml(str);
    }
    if (lang && highlighter?.getLanguage(lang)) {
      try {
        return highlighter.highlight(str, { language: lang }).value;
      } catch {
        // 高亮失败退化为转义源码，结构仍完整
      }
    }
    return markdown.utils.escapeHtml(str);
  },
});

/**
 * 任务列表（`- [ ]` / `- [x]`）。
 *
 * markdown-it 默认不认这个语法，会原样输出 `[x] 文案`——作者在 Tiptap 里写下的
 * 待办清单到了详情页就变成一串方括号。这里把它转成真正禁用的 checkbox：
 * 阅读态不可勾选（内容以源码为准），但语义、对齐与勾选态都可读。
 */
const TASK_MARKER = /^\[([ xX])\]\s+/;

markdown.core.ruler.after('inline', 'task-lists', (state: Parameters<Parameters<typeof markdown.core.ruler.after>[2]>[0]) => {
  const tokens = state.tokens;
  for (let index = 2; index < tokens.length; index += 1) {
    const inline = tokens[index];
    if (inline.type !== 'inline' || !inline.children?.length) continue;
    if (tokens[index - 1]?.type !== 'paragraph_open') continue;
    const listItem = tokens[index - 2];
    if (listItem?.type !== 'list_item_open') continue;

    const first = inline.children[0];
    if (first.type !== 'text') continue;
    const match = TASK_MARKER.exec(first.content);
    if (!match) continue;

    const checked = match[1].toLowerCase() === 'x';
    first.content = first.content.slice(match[0].length);
    const checkbox = new state.Token('html_inline', '', 0);
    checkbox.content = `<input class="task-list-checkbox" type="checkbox" disabled${checked ? ' checked' : ''}>`;
    inline.children.unshift(checkbox);
    listItem.attrJoin('class', 'task-list-item');
    if (checked) listItem.attrJoin('class', 'task-list-item--done');
  }
  return true;
});

// KaTeX 数学公式支持 — 按需动态加载
// 检测到内容含 $...$ 或 $$...$$ 时才拉取 katex 插件 + CSS（约 280KB）
let katexLoaded = false;
let katexLoadPromise: Promise<void> | null = null;

function hasMathContent(content: string): boolean {
  // 匹配 $...$ 或 $$...$$（排除 \$ 转义）
  return /(?<!\\)\$\$?.+?(?<!\\)\$\$?/m.test(content);
}

async function ensureKatexLoaded() {
  if (katexLoaded) return;
  if (katexLoadPromise) return katexLoadPromise;

  katexLoadPromise = (async () => {
    try {
      const [katexPluginModule] = await Promise.all([
        import('@traptitech/markdown-it-katex'),
        import('katex/dist/katex.min.css'),
      ]);
      markdown.use(katexPluginModule.default, {
        blockClass: 'math-block',
        throwOnError: false,
        errorColor: '#cc0000',
      });
      katexLoaded = true;
    } catch (err) {
      console.error('[blog] KaTeX 动态加载失败:', err);
    } finally {
      katexLoadPromise = null;
    }
  })();

  return katexLoadPromise;
}

function findHighlightLanguages(content: string): string[] {
  const languages = new Set<string>();
  const fencePattern = /^```([^\s`]+).*$/gm;
  for (const match of content.matchAll(fencePattern)) {
    const language = HIGHLIGHT_LANGUAGE_ALIASES[match[1]?.toLowerCase() ?? ''];
    if (language) languages.add(language);
  }
  return [...languages];
}

async function ensureHighlightLanguages(content: string) {
  const languages = findHighlightLanguages(content);
  if (languages.length === 0) return;

  try {
    const [{ default: core }] = await Promise.all([
      import('highlight.js/lib/core'),
      import('highlight.js/styles/atom-one-dark.css'),
    ]);
    highlighter = core;
    await Promise.all(languages.map(async (language) => {
      if (highlighter?.getLanguage(language)) return;
      const module = await HIGHLIGHT_LANGUAGES[language].load();
      highlighter?.registerLanguage(language, module.default);
    }));
  } catch (err) {
    console.error('[blog] 代码高亮动态加载失败:', err);
  }
}

const defaultLinkOpen = markdown.renderer.rules.link_open;
markdown.renderer.rules.link_open = ((tokens, idx, options, env, self) => {
  const token = tokens[idx];
  const normalized = normalizeUrl(token.attrGet('href'));
  if (!normalized) {
    // Keep the authored text visible while making unsafe destinations inert.
    makeMarkdownLinkInert(tokens, idx);
  } else {
    token.attrSet('href', normalized.href);
    const attributes = getSafeLinkAttributes(normalized.href);
    if (attributes.target) {
      token.attrSet('target', attributes.target);
      token.attrSet('rel', attributes.rel ?? 'noopener noreferrer');
      token.attrSet('data-external-link', 'true');
      const linkText = tokens[idx + 1]?.type === 'text'
        ? tokens[idx + 1]?.content.trim()
        : '';
      token.attrSet('aria-label', `${linkText || '外部链接'}（在新窗口打开）`);
    }
  }
  return defaultLinkOpen ? defaultLinkOpen(tokens, idx, options, env, self) : self.renderToken(tokens, idx, options);
}) satisfies RendererRule;

const defaultImageRender = markdown.renderer.rules.image;
markdown.renderer.rules.image = ((tokens, idx, options, env, self) => {
  tokens[idx]?.attrSet('loading', 'lazy');
  tokens[idx]?.attrSet('decoding', 'async');
  return defaultImageRender
    ? defaultImageRender(tokens, idx, options, env, self)
    : self.renderToken(tokens, idx, options);
}) satisfies RendererRule;

/**
 * 代码块外壳：**替换** markdown-it 默认的 `<pre><code>`，而不是往里塞。
 *
 * 此前外壳是在 highlight() 里返回的，而 highlight 的返回值会被默认 fence 规则
 * 原样放进 `<pre><code>`——于是 DOM 变成
 *   <pre><code><div class="code-block-wrapper">…<pre class="hljs">…</pre></div></code></pre>
 * 即块级元素嵌在 pre 里、还套了一层 pre，属非法 HTML。渲染结果就是标题栏与代码
 * 之间多出一段空白、首行空行（线上文章实测如此）。改由 fence 规则整体接管后，
 * 这些块级结构直接替换掉默认外壳，不再嵌套。
 */
markdown.renderer.rules.fence = ((tokens, idx, options, _env, _self) => {
  const token = tokens[idx];
  const lang = token.info ? token.info.trim().split(/\s+/)[0] ?? '' : '';

  // Mermaid：只产出容器，图形由后处理渲染
  if (lang === 'mermaid') {
    return `<div class="mermaid">${markdown.utils.escapeHtml(token.content)}</div>`;
  }

  // 源码走 JS 侧寄存，DOM 里只留短 id：把整段代码写进 data 属性会让同一段代码在
  // DOM 里出现两次、体积膨胀 1.5–3 倍
  const snippetId = registerCodeSnippet(token.content);
  const safeLang = lang ? markdown.utils.escapeHtml(lang) : '';
  const languageClass = safeLang ? ` class="hljs language-${safeLang}"` : '';
  const body = options.highlight
    ? options.highlight(token.content, lang, '')
    : markdown.utils.escapeHtml(token.content);

  return `<div class="code-block-wrapper">
  <div class="code-block-header">
    <div class="code-dots"><span class="dot dot--red"></span><span class="dot dot--yellow"></span><span class="dot dot--green"></span></div>
    <span class="code-lang">${safeLang || 'text'}</span>
    <button type="button" class="copy-code-btn" data-code-id="${snippetId}" aria-label="复制这段${safeLang ? ` ${safeLang} ` : ''}代码">复制</button>
  </div>
  <pre class="hljs"><code${languageClass}>${body}</code></pre>
</div>`;
}) satisfies RendererRule;

/**
 * 渲染前确保本次内容所需的惰性资源（KaTeX / hljs 语言包）全部就绪。
 * 视图在写入文章状态前 await 它，保证 computed 首次求值时渲染管线完整。
 */
export async function ensureRenderersReady(content: string): Promise<void> {
  await Promise.all([
    hasMathContent(content) ? ensureKatexLoaded() : Promise.resolve(),
    ensureHighlightLanguages(content),
  ]);
}

/**
 * markdown → HTML，含 DOMPurify 白名单清洗。
 *
 * ADD_ATTR 说明：`target/rel/aria-label` 来自外链改写；`style` 供 KaTeX 定位；
 * `data-rn` 是手绘标注标记；`data-code-id` 是代码块复制按钮的源码寄存 id
 * （旧实现的 `data-code` 已下线——它把整段源码塞进属性里）。
 * `data-lightbox` / `data-heading-anchor` 由正文 DOM 后处理补写，不在渲染管线里。
 */
export function renderMarkdown(content: string): string {
  return DOMPurify.sanitize(markdown.render(content), {
    ADD_ATTR: [
      'target', 'rel', 'aria-label', 'aria-disabled', 'tabindex',
      'data-code-id', 'data-external-link', 'data-link-invalid', 'data-rn',
      'style',
    ],
  });
}
