import assert from 'node:assert/strict';
import test from 'node:test';
import {
  validatePageCopy,
  validateProfilePayload,
} from '../server/validation/page-copy.js';

test('server page-copy validation trims edges and preserves explicit empty optional values', () => {
  const result = validatePageCopy({
    about: {
      supportingText: '  第一行\n第二行  ',
      statusText: '',
    },
    blog: { title: '  第一行\n第二行  ' },
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.value, {
    about: { supportingText: '第一行\n第二行', statusText: '' },
    blog: { title: '第一行\n第二行' },
  });
});

test('server page-copy validation rejects malformed sections, non-text values and unsupported markup', () => {
  assert.equal(validatePageCopy(null).ok, false);
  assert.equal(validatePageCopy({ blog: [] }).ok, false);
  assert.equal(validatePageCopy({ blog: { title: 42 } }).ok, false);
  assert.equal(validatePageCopy({ blog: { title: '<strong>标题</strong>' } }).ok, false);
  assert.equal(validatePageCopy({ blog: { title: '   ' } }).ok, false);
  assert.equal(validatePageCopy({ blog: { title: 'a\nb\nc\nd' } }).ok, false);
  assert.equal(validatePageCopy({ about: { highlightText: 'a\nb' } }).ok, false);
  assert.equal(validatePageCopy({ blog: { title: 'x'.repeat(121) } }).ok, false);
  assert.equal(validatePageCopy({ blog: { unknown: 'value' } }).ok, false);
});

test('profile validation checks contacts while keeping ordinary socials untouched', () => {
  const result = validateProfilePayload({
    displayName: ' 测试用户 ',
    contacts: [
      { label: ' GitHub ', icon: 'pi pi-github', url: 'https://example.com' },
    ],
    socials: [
      { label: 'Legacy', icon: 'pi pi-video', url: 'https://legacy.example.com' },
    ],
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.value?.contacts, [
    { label: ' GitHub ', icon: 'pi pi-github', url: 'https://example.com' },
  ]);
  assert.deepEqual(result.value?.socials, [
    { label: 'Legacy', icon: 'pi pi-video', url: 'https://legacy.example.com' },
  ]);
});

test('profile validation only removes socials when the explicit merge request is set', () => {
  const result = validateProfilePayload({
    contacts: [
      { label: 'Canonical', icon: 'github', url: 'https://example.com' },
    ],
    socials: [
      { label: 'Legacy', icon: 'pi pi-video', url: 'https://legacy.example.com' },
      { label: 'Duplicate', icon: 'mail', url: 'https://example.com/' },
    ],
    mergeLegacySocials: true,
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.value?.contacts, [
    { label: 'Canonical', icon: 'github', url: 'https://example.com/' },
    { label: 'Legacy', icon: 'message-circle', url: 'https://legacy.example.com/' },
  ]);
  assert.equal(Object.prototype.hasOwnProperty.call(result.value ?? {}, 'socials'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(result.value ?? {}, 'mergeLegacySocials'), false);
});

test('profile validation rejects unsafe social URLs without mutating the input', () => {
  const payload = {
    contacts: [{ label: 'Bad', icon: 'mail', url: 'javascript:alert(1)' }],
  };

  const result = validateProfilePayload(payload);
  assert.equal(result.ok, false);
  assert.equal(payload.contacts[0].url, 'javascript:alert(1)');
});
