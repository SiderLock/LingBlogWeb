import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canonicalizeFriendLinksForPersistence,
  canonicalizeFriendUrl,
  getExternalLinkAttrs,
  mergeContactLinksForPersistence,
  normalizeContactLink,
  resolveContactLinks,
} from '../src/utils/contactLinks.ts';
import type { ContactLink, ProfileInfo } from '../src/types/models.ts';

const baseProfile: ProfileInfo = {
  displayName: '测试用户',
  title: '开发者',
  bio: '',
  avatar: '',
  contacts: [],
  friendLinks: [],
};

test('resolveContactLinks preserves contact order and appends only unique legacy socials', () => {
  const profile: ProfileInfo = {
    ...baseProfile,
    contacts: [
      { label: 'GitHub', icon: 'github', url: 'HTTPS://Example.com/A' },
      { label: '邮箱', icon: 'mail', url: 'mailto:hello@example.com' },
    ],
    socials: [
      { label: '重复 GitHub', icon: 'pi pi-github', url: 'https://example.com/A' },
      { label: '旧站点', icon: 'pi pi-video', url: 'https://video.example.com' },
      { label: '重复邮箱', icon: 'mail', url: 'mailto:hello@example.com' },
    ],
  };

  assert.deepEqual(resolveContactLinks(profile), [
    { label: 'GitHub', icon: 'github', url: 'https://example.com/A' },
    { label: '邮箱', icon: 'mail', url: 'mailto:hello@example.com' },
    { label: '旧站点', icon: 'video', url: 'https://video.example.com/' },
  ]);
  assert.equal(profile.contacts[0]?.url, 'HTTPS://Example.com/A');
  assert.equal(profile.socials?.length, 3);
});

test('resolveContactLinks de-duplicates links without URLs by case-insensitive label and icon', () => {
  const links = resolveContactLinks({
    ...baseProfile,
    contacts: [
      { label: 'Community', icon: 'message-circle', url: '' },
      { label: 'Forum', icon: 'github', url: '' },
    ],
    socials: [
      { label: 'community', icon: 'PI PI-COMMENTS', url: '' },
      { label: 'forum', icon: 'GITHUB', url: '' },
    ],
  });

  assert.deepEqual(links, [
    { label: 'Community', icon: 'message-circle', url: '' },
    { label: 'Forum', icon: 'github', url: '' },
  ]);
});

test('normalizeContactLink maps PrimeIcons and falls back to external-link for unknown icons', () => {
  const cases: Array<[string, string]> = [
    ['pi-github', 'github'],
    ['pi-video', 'video'],
    ['pi-comments', 'message-circle'],
    ['pi-comment', 'message-circle'],
    ['pi-envelope', 'mail'],
    ['pi-steam', 'gamepad-2'],
  ];

  for (const [icon, expectedIcon] of cases) {
    assert.deepEqual(normalizeContactLink({ label: icon, icon: `pi ${icon}`, url: 'https://example.com' }), {
      label: icon,
      icon: expectedIcon,
      url: 'https://example.com/',
    });
  }

  assert.deepEqual(normalizeContactLink({ label: '未知', icon: 'pi-discord', url: 'https://example.com/path' }), {
    label: '未知',
    icon: 'external-link',
    url: 'https://example.com/path',
  });
});

test('normalizeContactLink rejects unsafe URLs and external link attributes only apply to web URLs', () => {
  const rejectedUrls = [
    'javascript:alert(1)',
    'data:text/html,unsafe',
    'example.com/path',
    'https://example.com/\nunsafe',
    '\n',
    '\t',
    ' \r\n ',
  ];

  for (const url of rejectedUrls) {
    assert.equal(normalizeContactLink({ label: '不安全', icon: 'mail', url }), null);
  }

  assert.deepEqual(normalizeContactLink({ label: '邮件', icon: 'mail', url: ' mailto:hello@example.com ' }), {
    label: '邮件',
    icon: 'mail',
    url: 'mailto:hello@example.com',
  });
  assert.deepEqual(getExternalLinkAttrs('https://example.com'), {
    target: '_blank',
    rel: 'noopener noreferrer',
  });
  assert.deepEqual(getExternalLinkAttrs('http://example.com'), {
    target: '_blank',
    rel: 'noopener noreferrer',
  });
  assert.deepEqual(getExternalLinkAttrs('mailto:hello@example.com'), {});
  assert.deepEqual(getExternalLinkAttrs('javascript:alert(1)'), {});
});

test('contact link helpers fail closed for malformed API JSON values', () => {
  assert.equal(normalizeContactLink(null), null);
  assert.equal(normalizeContactLink({ label: '缺少链接', icon: 'mail' }), null);
  assert.equal(normalizeContactLink({ label: '图标不是字符串', icon: 1, url: 'https://example.com' }), null);
  assert.equal(normalizeContactLink({ label: '链接不是字符串', icon: 'mail', url: 1 }), null);

  assert.deepEqual(resolveContactLinks(null), []);
  assert.deepEqual(resolveContactLinks({ contacts: {}, socials: 'legacy social' }), []);
  assert.deepEqual(resolveContactLinks({
    contacts: [
      null,
      { label: '无效图标', icon: 1, url: 'https://example.com' },
      { label: '有效联系人', icon: 'mail', url: 'mailto:hello@example.com' },
    ],
    socials: [
      false,
      { label: '有效旧联系人', icon: 'pi pi-github', url: 'https://github.com/example' },
      { label: '错误链接', icon: 'github', url: { href: 'https://example.com' } },
    ],
  }), [
    { label: '有效联系人', icon: 'mail', url: 'mailto:hello@example.com' },
    { label: '有效旧联系人', icon: 'github', url: 'https://github.com/example' },
  ]);
});

test('getExternalLinkAttrs fails closed for non-string runtime values', () => {
  assert.deepEqual(getExternalLinkAttrs(null), {});
  assert.deepEqual(getExternalLinkAttrs(undefined), {});
  assert.deepEqual(getExternalLinkAttrs(1), {});
  assert.deepEqual(getExternalLinkAttrs({ href: 'https://example.com' }), {});
  assert.deepEqual(getExternalLinkAttrs(Symbol('url')), {});
});

test('normalizeContactLink preserves safe URLs while normalizing the icon', () => {
  const link: ContactLink = { label: '站点', icon: 'unexpected', url: 'https://example.com' };

  assert.deepEqual(normalizeContactLink(link), {
    label: '站点',
    icon: 'external-link',
    url: 'https://example.com/',
  });
});

test('persistence merge does not silently drop malformed contact rows', () => {
  assert.throws(
    () => mergeContactLinksForPersistence({
      contacts: [{ label: '坏链接', icon: 'mail', url: 'javascript:alert(1)' }],
      socials: [],
    }),
    /无效字段或链接/,
  );

  assert.deepEqual(mergeContactLinksForPersistence({
    contacts: [{ label: '主链接', icon: 'github', url: 'https://example.com' }],
    socials: [{ label: '旧链接', icon: 'pi pi-video', url: 'https://legacy.example.com' }],
  }), [
    { label: '主链接', icon: 'github', url: 'https://example.com/' },
    { label: '旧链接', icon: 'video', url: 'https://legacy.example.com/' },
  ]);
});

test('canonicalizeFriendUrl repairs bare domains and fails closed on unrecognizable input', () => {
  // 可修复：裸域名 / 协议相对 / 大小写混写 / punycode 域名
  assert.equal(canonicalizeFriendUrl('www.example.com'), 'https://www.example.com/');
  assert.equal(canonicalizeFriendUrl('example.com/posts'), 'https://example.com/posts');
  assert.equal(canonicalizeFriendUrl('//cdn.example.com/a'), 'https://cdn.example.com/a');
  assert.equal(canonicalizeFriendUrl('  HTTPS://Example.COM/A  '), 'https://example.com/A');
  assert.equal(canonicalizeFriendUrl('mailto:hello@example.com'), 'mailto:hello@example.com');
  assert.equal(canonicalizeFriendUrl('正常.example'), 'https://xn--rutz60a.example/');

  // 不可修复：这些正是主页 v-if 会静默丢弃的形态，必须在入口被拦下
  assert.equal(canonicalizeFriendUrl('https：//a.com'), null); // 全角冒号
  assert.equal(canonicalizeFriendUrl('https://a.com/x y'), null); // 内部空格
  assert.equal(canonicalizeFriendUrl('ftp://a.com'), null); // 白名单外协议
  assert.equal(canonicalizeFriendUrl('javascript:alert(1)'), null);
  assert.equal(canonicalizeFriendUrl('/friends'), null); // 相对地址补协议会吞路径
  assert.equal(canonicalizeFriendUrl(''), null);
  assert.equal(canonicalizeFriendUrl(42), null);
});

test('canonicalizeFriendLinksForPersistence repairs drafts and names the broken link', () => {
  const repaired = canonicalizeFriendLinksForPersistence({
    friendLinks: [
      { id: 'f1', name: ' 示例站 ', url: 'www.example.com', avatar: 'https://cdn.example/a.png', description: 'd' },
    ],
  });
  assert.equal(repaired[0].url, 'https://www.example.com/');
  assert.equal(repaired[0].name, '示例站');
  assert.equal(repaired[0].id, 'f1');
  assert.equal(repaired[0].description, 'd');

  assert.throws(
    () => canonicalizeFriendLinksForPersistence({
      friendLinks: [{ id: 'f2', name: '坏链接站', url: 'https://a.com/bad url' }],
    }),
    /友链「坏链接站」/,
  );
  assert.throws(
    () => canonicalizeFriendLinksForPersistence({ friendLinks: 'nope' }),
    /友链列表必须是数组/,
  );
});
