import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CODE_SNIPPET_LIMIT,
  readCodeSnippet,
  registerCodeSnippet,
  resetCodeSnippets,
} from '../src/utils/codeSnippets.ts';

test('registered snippets round-trip through a short content-addressed id', () => {
  resetCodeSnippets();
  const code = 'const answer = 42;\nconsole.log(answer);';
  const id = registerCodeSnippet(code);

  assert.ok(id.length > 0 && id.length <= 8, `id should stay short, got "${id}"`);
  assert.equal(readCodeSnippet(id), code);
  // 短 id 才是这套寄存的意义所在：原实现会把整段源码编码进 DOM 属性
  assert.ok(id.length < code.length);
});

test('identical code reuses one slot while different code stays distinct', () => {
  resetCodeSnippets();
  const first = registerCodeSnippet('same();');
  const second = registerCodeSnippet('same();');
  const other = registerCodeSnippet('other();');

  assert.equal(first, second);
  assert.notEqual(first, other);
  assert.equal(readCodeSnippet(other), 'other();');
});

test('unknown ids resolve to null so callers can degrade instead of throwing', () => {
  resetCodeSnippets();
  assert.equal(readCodeSnippet('missing'), null);
  assert.equal(readCodeSnippet(undefined), null);
  assert.equal(readCodeSnippet(null), null);
  assert.equal(readCodeSnippet(''), null);
});

test('the registry is bounded and evicts the least recently registered snippet', () => {
  resetCodeSnippets();
  const firstId = registerCodeSnippet('snippet-0');
  for (let index = 1; index <= CODE_SNIPPET_LIMIT; index += 1) {
    registerCodeSnippet(`snippet-${index}`);
  }

  assert.equal(readCodeSnippet(firstId), null, 'the oldest entry should be evicted');
  assert.equal(readCodeSnippet(registerCodeSnippet(`snippet-${CODE_SNIPPET_LIMIT}`)), `snippet-${CODE_SNIPPET_LIMIT}`);
});

test('re-registering a snippet keeps it alive across evictions', () => {
  resetCodeSnippets();
  const keptId = registerCodeSnippet('kept();');
  registerCodeSnippet('kept();');
  for (let index = 0; index < CODE_SNIPPET_LIMIT - 1; index += 1) {
    registerCodeSnippet(`filler-${index}`);
  }

  assert.equal(readCodeSnippet(keptId), 'kept();');
});
