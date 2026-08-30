import MarkdownIt from 'markdown-it';
import DOMPurify from 'dompurify';
import { getSafeLinkAttributes, normalizeUrl } from '../utils/url';
import { makeMarkdownLinkInert } from '../utils/markdownLinks';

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

const markdown: MarkdownIt = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
  highlight: function (str: string, lang: string): string {
    // Mermaid: output container for post-render processing (not hljs)
    if (lang === 'mermaid') {
      return `<div class="mermaid">${markdown.utils.escapeHtml(str)}</div>`;
    }
    if (lang && highlighter?.getLanguage(lang)) {
      try {
        const highlighted = highlighter.highlight(str, { language: lang }).value;
        return `<div class="code-block-wrapper">
  <div class="code-block-header">
    <div class="code-dots"><span class="dot dot--red"></span><span class="dot dot--yellow"></span><span class="dot dot--green"></span></div>
    <span class="code-lang">${lang}</span>
    <button class="copy-code-btn" data-code="${encodeURIComponent(str)}">复制</button>
  </div>
  <pre class="hljs"><code class="hljs language-${lang}">${highlighted}</code></pre>
</div>`;
      } catch {
        // 忽略错误
      }
    }
    return `<pre class="hljs"><code>${markdown.utils.escapeHtml(str)}</code></pre>`;
  },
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
markdown.renderer.rules.link_open = (tokens, idx, options, env, self) => {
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
};

const defaultImageRender = markdown.renderer.rules.image;
markdown.renderer.rules.image = (tokens, idx, options, env, self) => {
  tokens[idx]?.attrSet('loading', 'lazy');
  tokens[idx]?.attrSet('decoding', 'async');
  return defaultImageRender
    ? defaultImageRender(tokens, idx, options, env, self)
    : self.renderToken(tokens, idx, options);
};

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

/** markdown → HTML，含 DOMPurify 白名单清洗（ADD_ATTR 清单与原实现一致）。 */
export function renderMarkdown(content: string): string {
  return DOMPurify.sanitize(markdown.render(content), {
    ADD_ATTR: ['target', 'rel', 'aria-label', 'aria-disabled', 'tabindex', 'data-code', 'data-external-link', 'data-link-invalid', 'style', 'data-rn'],
  });
}
