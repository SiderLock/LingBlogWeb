import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  copyEditorUrl,
  readEditorUrl,
  resolveLinkEditorInput,
  restoreEditorFocus,
} from '../src/utils/linkEditor.ts';

const popover = readFileSync(new URL('../src/components/admin/LinkEditorPopover.vue', import.meta.url), 'utf8');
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
  assert.match(popover, /unsetLink\(\)/);
  assert.match(popover, /clipboard/);
  assert.match(popover, /keydown\.esc/);
  assert.match(popover, /aria-invalid/);
  assert.match(popover, /role="alert"/);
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

test('escape focus restoration and clipboard failure are testable without a browser harness', async () => {
  let focused = 0;
  restoreEditorFocus({ commands: { focus: () => { focused += 1; } } });
  assert.equal(focused, 1);
  assert.equal(await copyEditorUrl('https://example.com', async () => { throw new Error('denied'); }), false);
  assert.equal(await copyEditorUrl('', async () => undefined), false);
});
