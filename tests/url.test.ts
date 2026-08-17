import assert from 'node:assert/strict';
import test from 'node:test';
import { getSafeLinkAttributes, isSafeUrl, normalizeUrl } from '../src/utils/url.ts';

test('normalizes supported absolute and relative links', () => {
  assert.deepEqual(normalizeUrl(' https://example.com/docs '), {
    href: 'https://example.com/docs',
    isExternal: true,
  });
  assert.deepEqual(normalizeUrl('mailto:hello@example.com'), {
    href: 'mailto:hello@example.com',
    isExternal: false,
  });
  assert.deepEqual(normalizeUrl('/blog/article#intro'), {
    href: '/blog/article#intro',
    isExternal: false,
  });
  assert.deepEqual(normalizeUrl('../notes'), { href: '../notes', isExternal: false });
  assert.deepEqual(normalizeUrl('#section'), { href: '#section', isExternal: false });
});

test('rejects executable, protocol-relative, whitespace, and malformed links', () => {
  for (const value of [
    'javascript:alert(1)',
    'data:text/html,unsafe',
    '//evil.example/path',
    '/\\evil.example/path',
    'https:\\evil.example/path',
    'example.com/path',
    'https://example.com/\nunsafe',
    null,
    42,
  ]) {
    assert.equal(normalizeUrl(value), null);
    assert.equal(isSafeUrl(value), false);
  }
});

test('only web external links receive new-window attributes', () => {
  assert.deepEqual(getSafeLinkAttributes('https://example.com'), {
    target: '_blank',
    rel: 'noopener noreferrer',
  });
  assert.deepEqual(getSafeLinkAttributes('/blog'), {});
  assert.deepEqual(getSafeLinkAttributes('#intro'), {});
  assert.deepEqual(getSafeLinkAttributes('mailto:hello@example.com'), {});
  assert.deepEqual(getSafeLinkAttributes('javascript:alert(1)'), {});
});
