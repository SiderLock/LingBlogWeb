import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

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
  assert.match(popover, /getAttributes\(props\.mode\)/);
  assert.match(popover, /unsetLink\(\)/);
  assert.match(popover, /clipboard/);
  assert.match(popover, /keydown\.esc/);
  assert.match(popover, /aria-invalid/);
  assert.match(popover, /role="alert"/);
});
