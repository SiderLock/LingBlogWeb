import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {
  ADMIN_WORKSPACE_NAV,
  CONTACT_ICON_VALUES,
  mergePageCopyGroup,
  validateAdminContactUrl,
} from '../src/utils/adminWorkspace.ts';
import type { SiteConfig } from '../src/types/models.ts';

const config: SiteConfig = {
  siteTitle: '测试站',
  backgroundImages: [],
  heroTitle: '首页',
  heroSubtitle: '副标题',
  splashTagline: 'tagline',
  splashEnabled: true,
  pageCopy: { blog: { title: '旧博客标题' }, friends: { intro: '保留友链草稿' } },
};

test('admin workspace navigation is scoped to content work and includes copy/profile commands', () => {
  assert.deepEqual(ADMIN_WORKSPACE_NAV.map((item) => item.id), [
    'home', 'profile', 'page-copy', 'timeline', 'blog', 'analytics', 'logout',
  ]);
  assert.equal(ADMIN_WORKSPACE_NAV.find((item) => item.id === 'page-copy')?.to?.name, 'AdminPageCopy');
  assert.equal(ADMIN_WORKSPACE_NAV.find((item) => item.id === 'timeline')?.to?.name, 'AdminTimeline');
  assert.equal(ADMIN_WORKSPACE_NAV.find((item) => item.id === 'profile')?.to?.query?.tab, 'profile');
});

test('command palette exposes independent profile and friends entry points', () => {
  const source = fs.readFileSync(new URL('../src/components/admin/CommandPalette.vue', import.meta.url), 'utf8');
  assert.match(source, /id: 'profile'/);
  assert.match(source, /id: 'friends'/);
  assert.match(source, /id: 'page-copy'/);
  assert.match(source, /navigateWithTransition/);
});

test('page-copy group save merges against latest config and preserves unrelated sections', () => {
  const saved = mergePageCopyGroup(config, 'about', { eyebrow: '关于', supportingText: '', statusText: '', highlightText: '' });
  assert.equal(saved.pageCopy?.about?.supportingText, '');
  assert.deepEqual(saved.pageCopy?.blog, config.pageCopy?.blog);
  assert.deepEqual(saved.pageCopy?.friends, config.pageCopy?.friends);
  assert.notStrictEqual(saved.pageCopy, config.pageCopy);
});

test('admin contact URL validation only accepts configured http(s)/mailto links', () => {
  assert.equal(validateAdminContactUrl('https://example.com'), null);
  assert.equal(validateAdminContactUrl('mailto:test@example.com'), null);
  assert.match(validateAdminContactUrl('javascript:alert(1)') ?? '', /仅支持/);
  assert.match(validateAdminContactUrl('') ?? '', /请输入/);
  assert.ok(CONTACT_ICON_VALUES.has('github'));
  assert.ok(!CONTACT_ICON_VALUES.has('pi-github'));
});

test('admin source keeps legacy socials out of the visible editor and uses the contact persistence action', () => {
  const source = fs.readFileSync(new URL('../src/views/admin/AdminDashboardView.vue', import.meta.url), 'utf8');
  assert.equal((source.match(/社交媒体/g) ?? []).length, 0);
  assert.match(source, /saveProfileContacts/);
  assert.match(source, /moveContact/);
  assert.match(source, /:key="contactKeys\[index\]"/);
  assert.doesNotMatch(source, /:key="contact\.label \+ index"/);
});

test('admin top bar source exposes the content-workbench nav instead of public links', () => {
  const source = fs.readFileSync(new URL('../src/components/layout/AdminTopBar.vue', import.meta.url), 'utf8');
  assert.match(source, /ADMIN_WORKSPACE_NAV/);
  assert.match(source, /item\.label/);
  assert.match(source, /:aria-label="item\.label"/);
  assert.match(source, /@media \(max-width: 900px\).*\.admin-topbar__link \{ min-width: 44px;/s);
  assert.match(source, /item\.id === 'logout'/);
  assert.doesNotMatch(source, /首页导航/);
});
