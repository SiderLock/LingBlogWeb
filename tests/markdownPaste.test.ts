import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  containsMarkdownSyntax,
  containsMarkdownTable,
  hasSemanticBlockHtml,
  isBarePreWrapper,
  shouldParsePastedMarkdown,
} from '../src/utils/markdownPaste.ts';

const richEditor = readFileSync(new URL('../src/components/admin/RichEditor.vue', import.meta.url), 'utf8');
const bubbleMenu = readFileSync(new URL('../src/components/admin/EditorBubbleMenu.vue', import.meta.url), 'utf8');
const blogDetail = readFileSync(new URL('../src/views/blog/BlogDetailView.vue', import.meta.url), 'utf8');

test('markdown syntax detection covers block and inline markers', () => {
  for (const sample of [
    '# 标题',
    '## 标题',
    '> 引用',
    '- 列表项',
    '* 列表项',
    '+ 列表项',
    '1. 有序项',
    '1) 有序项',
    '```js',
    '~~~',
    '---',
    '***',
    '正文含 **粗体**',
    '正文含 __粗体__',
    '正文含 `行内代码`',
    '正文含 [链接](https://example.com)',
  ]) {
    assert.equal(containsMarkdownSyntax(sample), true, sample);
  }

  for (const sample of [
    '就是一段普通文字。',
    '带标点的句子，比如 A-B 和 C*D。',
    '价格是 100 元',
    '负号 - 出现在行中',
  ]) {
    assert.equal(containsMarkdownSyntax(sample), false, sample);
  }
});

test('semantic block html detection ignores degenerate line-break markup', () => {
  assert.equal(hasSemanticBlockHtml('<h1>标题</h1>'), true);
  assert.equal(hasSemanticBlockHtml('<ul><li>项</li></ul>'), true);
  assert.equal(hasSemanticBlockHtml('<pre><code>x</code></pre>'), true);
  assert.equal(hasSemanticBlockHtml('<table><tr><td>1</td></tr></table>'), true);
  // 文本编辑器复制源码时常见的退化形态：只有 <br> 和 <span>，没有块级语义。
  assert.equal(hasSemanticBlockHtml('# 标题<br>&nbsp;<br>正文'), false);
  assert.equal(hasSemanticBlockHtml('<span>**粗体**</span>'), false);
});

test('pasted markdown is parsed when html is only degenerate line breaks', () => {
  // 用户报告的核心场景：从编辑器复制写好的 markdown 文件，剪贴板同时带退化 HTML。
  assert.equal(shouldParsePastedMarkdown({
    text: '# 标题\n\n正文 **粗体**',
    html: '# 标题<br>&nbsp;<br>正文 <strong>粗体</strong>',
  }), true);
});

test('plain-text-only clipboard is left to the markdown extension default path', () => {
  // 只有纯文本时 ProseMirror 本来就走 clipboardTextParser，由 tiptap-markdown 的
  // transformPastedText 解析，这里返回 false 是为了不重复接管。
  assert.equal(shouldParsePastedMarkdown({ text: '- 列表项', html: '' }), false);
});

test('rich html from a rendered page is never downgraded to markdown', () => {
  // 从网页复制的真实富文本必须保持 HTML 解析，否则会丢失原有格式。
  assert.equal(shouldParsePastedMarkdown({
    text: '标题 正文',
    html: '<h1>标题</h1><p>正文</p>',
  }), false);
  assert.equal(shouldParsePastedMarkdown({
    text: '# 标题',
    html: '<h1>标题</h1>',
  }), false);
});

test('plain text paste and non-markdown content are left to the default path', () => {
  // Shift 粘贴是用户明确的「粘贴为纯文本」意图。
  assert.equal(shouldParsePastedMarkdown({ text: '# 标题', html: '<br>', plainText: true }), false);
  assert.equal(shouldParsePastedMarkdown({ text: '就是普通文字', html: '<br>' }), false);
  assert.equal(shouldParsePastedMarkdown({ text: '   ', html: '<br>' }), false);
  assert.equal(shouldParsePastedMarkdown({ text: '', html: '<br>' }), false);
});

test('rich editor routes markdown-source pastes through the markdown parser', () => {
  assert.match(richEditor, /shouldParsePastedMarkdown/);
  assert.match(richEditor, /pasteHTML/);
  // 链接扩展必须经 StarterKit 配置，避免重复注册。
  assert.match(richEditor, /StarterKit\.configure\(/);
  assert.match(richEditor, /markdownLinks:\s*true/);
  assert.doesNotMatch(richEditor, /from '@tiptap\/extension-link'/);
});

test('markdown tables are detected as markdown syntax', () => {
  // 纯表格粘贴此前不含标题/列表/行内标记，判据为 false，于是走 HTML 路径被压平。
  const table = '| 模块 | 行数 |\n| --- | --- |\n| `a.py` | 1 |';
  assert.equal(containsMarkdownTable(table), true);
  assert.equal(containsMarkdownSyntax(table), true);
  // 无前导竖线、对齐分隔行也算表格。
  assert.equal(containsMarkdownTable('a | b\n--- | ---\n1 | 2'), true);
  assert.equal(containsMarkdownTable('| a | b |\n| :-: | ---: |\n| 1 | 2 |'), true);

  // 普通竖线文本不应误判：没有合法的分隔行。
  assert.equal(containsMarkdownTable('价格 100 | 数量 2'), false);
  assert.equal(containsMarkdownTable('a | b\n不是分隔行'), false);
  assert.equal(containsMarkdownSyntax('价格 100 | 数量 2'), false);
  // 单列表格 markdown-it 也认（分隔行含竖线即可）。
  assert.equal(containsMarkdownTable('| a |\n| --- |\n| 1 |'), true);
});

test('a markdown table paste with degenerate html routes to the markdown parser', () => {
  const text = '### 标题\n\n| 模块 | 行数 |\n| --- | --- |\n| `a.py` | 1 |';
  assert.equal(shouldParsePastedMarkdown({
    text,
    html: '标题<br>| 模块 | 行数 |<br>| --- | --- |<br>| a.py | 1 |',
  }), true);
});

test('rich editor registers table extensions so pasted tables survive the schema', () => {
  // 缺了表格节点，粘贴的 <table> 会被 schema 压平成一段纯文本（用户报告的乱码行）。
  assert.match(richEditor, /from '@tiptap\/extension-table'/);
  assert.match(richEditor, /TableKit\.configure\(/);
  assert.match(richEditor, /table:\s*\{\s*resizable:\s*false\s*\}/);
});

test('editor and article styles cover table layout', () => {
  assert.match(richEditor, /\.tableWrapper[\s\S]*overflow-x:\s*auto/);
  assert.match(richEditor, /\.tiptap table[\s\S]*border-collapse:\s*collapse/);
  assert.match(blogDetail, /\.blog-detail__body table[\s\S]*overflow-x:\s*auto/);
  assert.match(blogDetail, /\.blog-detail__body th[\s\S]*background:\s*var\(--color-surface-2\)/);
});

test('bare pre wrapper is treated as plain text, not rich html', () => {
  const md = '| 类别 | 包名 |\n| --- | --- |\n| **LLM** | `openai` |';
  // 代码编辑器把 markdown 源码整段塞进裸 <pre>：等价于 <br> 退化形态。
  assert.equal(isBarePreWrapper(`<pre>${md}</pre>`), true);
  assert.equal(isBarePreWrapper(`<pre class="x">${md}</pre>`), true);
  // 浏览器读取剪贴板时会补上 <html><head></head><body> 外壳，必须能剥壳识别。
  const shell = (body: string) => `<html><head></head><body>${body}</body></html>`;
  assert.equal(isBarePreWrapper(shell(`<pre>${md}</pre>`)), true);
  // 渲染后的代码（带高亮 span / code 标签 / 内联样式）不算裸 pre。
  assert.equal(isBarePreWrapper(`<pre><span style="color:red">${md}</span></pre>`), false);
  assert.equal(isBarePreWrapper(shell(`<pre><code>${md}</code></pre>`)), false);
  assert.equal(isBarePreWrapper(`<pre>${md.replace(/\n/g, '<br>')}</pre>`), false);
  assert.equal(isBarePreWrapper('<h1>标题</h1>'), false);
});

test('bare pre wrapped markdown source still routes to the markdown parser', () => {
  const md = '| 类别 | 包名 |\n| --- | --- |\n| **LLM** | `openai` |';
  const shell = (body: string) => `<html><head></head><body>${body}</body></html>`;
  assert.equal(shouldParsePastedMarkdown({ text: md, html: `<pre>${md}</pre>` }), true);
  assert.equal(shouldParsePastedMarkdown({ text: md, html: shell(`<pre>${md}</pre>`) }), true);
  // 渲染后的 <pre><code> 是真实代码块，必须保持 HTML 解析。
  assert.equal(shouldParsePastedMarkdown({ text: md, html: `<pre><code>${md}</code></pre>` }), false);
  assert.equal(shouldParsePastedMarkdown({ text: md, html: shell(`<pre><code>${md}</code></pre>`) }), false);
  // 真实 <table> 仍是富内容。
  assert.equal(shouldParsePastedMarkdown({ text: md, html: '<table><tr><td>x</td></tr></table>' }), false);
});

test('bubble menu imports the vue component rather than the prosemirror extension', () => {
  assert.match(bubbleMenu, /from '@tiptap\/vue-3\/menus'/);
  assert.doesNotMatch(bubbleMenu, /@tiptap\/extension-bubble-menu/);
  assert.doesNotMatch(bubbleMenu, /tippy-options/);
});
