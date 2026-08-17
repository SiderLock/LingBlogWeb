import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  copyEditorUrl,
  applyLinkEditorResolution,
  copyUrlWithTextareaFallback,
  readEditorUrl,
  resolveLinkEditorInput,
  restoreEditorFocus,
} from '../src/utils/linkEditor.ts';
import { makeMarkdownLinkInert } from '../src/utils/markdownLinks.ts';

const popover = readFileSync(new URL('../src/components/admin/LinkEditorPopover.vue', import.meta.url), 'utf8');
const linkEditorUtils = readFileSync(new URL('../src/utils/linkEditor.ts', import.meta.url), 'utf8');
const toolbar = readFileSync(new URL('../src/components/admin/EditorToolbar.vue', import.meta.url), 'utf8');
const bubbleMenu = readFileSync(new URL('../src/components/admin/EditorBubbleMenu.vue', import.meta.url), 'utf8');

test('toolbar and bubble menu share the accessible link editor panel', () => {
  assert.match(toolbar, /LinkEditorPopover/);
  assert.match(bubbleMenu, /LinkEditorPopover/);
  assert.doesNotMatch(toolbar, /window\.prompt/);
  assert.doesNotMatch(bubbleMenu, /window\.prompt/);
});

test('link editor contract includes selection editing, removal, copy, and keyboard error handling', () => {
  assert.match(popover, /readEditorUrl/);
  assert.match(linkEditorUtils, /unsetLink\(\)/);
  assert.match(popover, /clipboard/);
  assert.match(popover, /keydown\.esc/);
  assert.match(popover, /aria-invalid/);
  assert.match(popover, /role="alert"/);
  assert.match(popover, /@mousedown\.prevent/);
  assert.match(popover, /restoreEditorFocus/);
  assert.match(popover, /copyUrlWithTextareaFallback/);
});

test('empty existing link input resolves to removal without an error', () => {
  assert.deepEqual(resolveLinkEditorInput('   ', 'link', true), { kind: 'remove' });
  assert.deepEqual(resolveLinkEditorInput('', 'link', false), { kind: 'noop' });
  assert.deepEqual(resolveLinkEditorInput('', 'image', true), { kind: 'noop' });
});

test('insert and edit inputs normalize to safe hrefs', () => {
  assert.deepEqual(resolveLinkEditorInput('/blog/intro', 'link', false), {
    kind: 'set',
    href: '/blog/intro',
  });
  assert.deepEqual(resolveLinkEditorInput(' https://example.com/docs ', 'link', true), {
    kind: 'set',
    href: 'https://example.com/docs',
  });
  assert.equal(resolveLinkEditorInput('javascript:alert(1)', 'link', false).kind, 'error');
});

test('image editing reads src and remains compatible with href fallback', () => {
  const editor = {
    getAttributes: (name: string) => name === 'image' ? { src: '/uploads/image.png' } : {},
  };
  assert.equal(readEditorUrl(editor, 'image'), '/uploads/image.png');
  assert.equal(readEditorUrl({ getAttributes: () => ({ href: 'https://example.com/image.png' }) }, 'image'), 'https://example.com/image.png');
});

test('Tiptap image selection updates attrs instead of inserting a second image', async () => {
  const { Editor } = await import('@tiptap/core');
  const { default: StarterKit } = await import('@tiptap/starter-kit');
  const { default: Image } = await import('@tiptap/extension-image');
  const editor = new Editor({
    element: null,
    extensions: [StarterKit.configure({ link: false }), Image],
    content: {
      type: 'doc',
      content: [{ type: 'image', attrs: { src: '/old.png', alt: null, title: null, width: null, height: null } }],
    },
  });
  let imagePosition = -1;
  editor.state.doc.descendants((node, position) => {
    if (node.type.name === 'image') imagePosition = position;
  });
  editor.commands.setNodeSelection(imagePosition);
  applyLinkEditorResolution(editor, 'image', { kind: 'set', href: '/new.png' });
  const images = editor.getJSON().content?.filter((node) => node.type === 'image') ?? [];
  assert.equal(images.length, 1);
  assert.equal(images[0]?.attrs?.src, '/new.png');
  editor.destroy();
});

test('link commands apply and remove the mark through Tiptap transactions', async () => {
  const { Editor } = await import('@tiptap/core');
  const { default: StarterKit } = await import('@tiptap/starter-kit');
  const { default: Link } = await import('@tiptap/extension-link');
  const editor = new Editor({
    element: null,
    extensions: [StarterKit.configure({ link: false }), Link.configure({ openOnClick: false })],
    content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hello' }] }] },
  });
  editor.commands.setTextSelection({ from: 1, to: 6 });
  applyLinkEditorResolution(editor, 'link', { kind: 'set', href: '/blog' });
  assert.equal(editor.getJSON().content?.[0]?.content?.[0]?.marks?.[0]?.attrs?.href, '/blog');
  applyLinkEditorResolution(editor, 'link', { kind: 'remove' });
  assert.equal(editor.getJSON().content?.[0]?.content?.[0]?.marks, undefined);
  editor.destroy();
});

test('escape focus restoration and clipboard failure are testable without a browser harness', async () => {
  let focused = 0;
  restoreEditorFocus({ commands: { focus: () => { focused += 1; } } });
  assert.equal(focused, 1);
  assert.equal(await copyEditorUrl('https://example.com', async () => { throw new Error('denied'); }), false);
  assert.equal(await copyEditorUrl('', async () => undefined), false);

  let removed = false;
  const textarea = {
    value: '',
    style: { position: '', opacity: '' },
    setAttribute: () => undefined,
    select: () => undefined,
    remove: () => { removed = true; },
  };
  assert.equal(copyUrlWithTextareaFallback('https://example.com', {
    createElement: () => textarea,
    body: { appendChild: () => undefined },
    execCommand: () => { throw new Error('denied'); },
  }), false);
  assert.equal(removed, true);
});

test('unsafe Markdown links render as inert spans without changing the URL hash', async () => {
  const MarkdownIt = (await import('markdown-it')).default;
  const markdown = new MarkdownIt();
  const originalLinkOpen = markdown.renderer.rules.link_open;
  markdown.renderer.rules.link_open = (tokens, index, options, env, self) => {
    makeMarkdownLinkInert(tokens, index);
    return originalLinkOpen
      ? originalLinkOpen(tokens, index, options, env, self)
      : self.renderToken(tokens, index, options);
  };
  const rendered = markdown.render('[unsafe](/\\evil.example/path)');
  assert.match(rendered, /<span[^>]*data-link-invalid="true"/);
  assert.doesNotMatch(rendered, /href=/);
  assert.doesNotMatch(rendered, /href="#"/);
});
