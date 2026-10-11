import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { HOME_TRACK_LAYOUT } from '../src/utils/homeLayout.ts';
import { clampTrackIndex, resolveTrackIndex } from '../src/composables/useKineticScroll.ts';
import { TRACKS } from '../src/data/tracks.ts';
import { DEFAULT_PAGE_COPY } from '../src/data/pageCopy.ts';
import { resolveTopbarMessage } from '../src/utils/topbarMessage.ts';

const homeViewSource = readFileSync(fileURLToPath(new URL('../src/views/HomeView.vue', import.meta.url)), 'utf8');
const profileBannerSource = readFileSync(fileURLToPath(new URL('../src/components/home/ProfileBanner.vue', import.meta.url)), 'utf8');
const homeHighlightsSource = readFileSync(fileURLToPath(new URL('../src/components/home/HomeHighlights.vue', import.meta.url)), 'utf8');
const splashSource = readFileSync(fileURLToPath(new URL('../src/components/home/SplashScreen.vue', import.meta.url)), 'utf8');
const friendCapsuleSource = readFileSync(fileURLToPath(new URL('../src/components/home/FriendCapsule.vue', import.meta.url)), 'utf8');
const heroSectionSource = readFileSync(fileURLToPath(new URL('../src/components/home/HeroSection.vue', import.meta.url)), 'utf8');
const navPodSource = readFileSync(fileURLToPath(new URL('../src/components/home/FloatingNavPod.vue', import.meta.url)), 'utf8');

test('home track layout keeps the confirmed five-track composition', () => {
  assert.deepEqual(HOME_TRACK_LAYOUT, {
    hero: 'open-editorial',
    about: 'a1-a2',
    blog: '65-35',
    friends: 'relationship-network',
    chronicle: 'archive-entry',
  });
});

test('kinetic track helpers resolve hashes and clamp programmatic navigation', () => {
  assert.equal(resolveTrackIndex('#profile'), 1);
  assert.equal(resolveTrackIndex('chronicle'), 4);
  assert.equal(resolveTrackIndex('#unknown'), 0);
  assert.equal(clampTrackIndex(-1), 0);
  assert.equal(clampTrackIndex(3.8), 4);
  assert.equal(clampTrackIndex(99), 4);
});

test('home renders the hero title through the flying title only once', () => {
  assert.match(homeViewSource, /class="flying-hero-title"/);
  assert.match(homeViewSource, /<HeroSection[\s\S]*?:title="''"/);
});

test('about copy contract keeps exact empty values and highlights supporting text', () => {
  const copy = structuredClone(DEFAULT_PAGE_COPY);
  copy.about.supportingText = '';
  copy.about.highlightText = '交互';
  const context = resolveTopbarMessage({ path: '/', copy, homeTrackIndex: 1, homeReady: true, friendsCount: 0, detail: null });
  assert.equal(context?.poem, '');
  assert.equal(context?.highlight, '交互');
  assert.doesNotMatch(profileBannerSource, /class="profile-supporting"/);
  assert.match(profileBannerSource, /v-if="props\.copy\.statusText !== ''"/);
  assert.match(profileBannerSource, /class="profile-panel__email"/);
  assert.match(profileBannerSource, /props\.profile\.email/);
  assert.doesNotMatch(profileBannerSource, /class="profile-eyebrow">\{\{ props\.copy\.highlightText \}\}/);
  assert.doesNotMatch(profileBannerSource, /statusText \|\| props\.profile\.email/);
  assert.doesNotMatch(profileBannerSource, /highlightText \|\| 'signal \/ 01'/);
});

test('hero interactive listeners can be safely rebound after motion pauses', () => {
  assert.match(heroSectionSource, /function bindInteractiveListeners\(\)/);
  assert.match(heroSectionSource, /clearInteractiveListeners\(\);/);
  assert.match(heroSectionSource, /welcomeElement\.addEventListener\('mousemove'/);
  assert.match(heroSectionSource, /signatureIcon\.addEventListener\('mousemove'/);
  assert.match(heroSectionSource, /onUnmounted\(\(\) =>[\s\S]*clearInteractiveListeners\(\)/);
});

test('first-session track hint is Chinese, dismisses after leaving track 0, then reverts', () => {
  assert.match(heroSectionSource, /track_switch_hint_seen/);
  assert.match(heroSectionSource, /滚动 \/ 滑动 · 切换轨道/);
  assert.match(heroSectionSource, /showFirstTrackHint/);
  assert.match(heroSectionSource, /markTrackHintSeen/);
  assert.match(heroSectionSource, /SCROLL TO PLUCK/);
  assert.match(heroSectionSource, /hero-side__hint--first/);
});

test('splash copy keeps the kinetic string metaphor instead of vinyl language', () => {
  assert.match(splashSource, /琴弦/);
  assert.doesNotMatch(splashSource, /唱片/);
  // 逐字入场：标题与副标题都按字拆分，延迟由 --char-delay 驱动
  assert.match(splashSource, /splash-title__char/);
  assert.match(splashSource, /'--char-delay': titleDelay\(index\)/);
  assert.match(splashSource, /splash-subtitle__char/);
  // 「琴弦」二字带专属拨弦动画，与标题下的弦共用一个时刻
  assert.match(splashSource, /splash-subtitle__char--string/);
  assert.match(splashSource, /splash-string__line/);
});

test('friends track renders the capsule grid and a rail for overflow', () => {
  // 2026-09-11 用户确认：胶囊矩阵是友链的终态形态，SVG 关系网络不再回归。
  // 这条测试原先断言 be9fa90 的放射状 <line>/networkAnchor 实现，那套结构
  // 已在 f1a2280 被整体替换；此处改为描述现状 + 数量增长时的横向轨道。
  assert.match(homeHighlightsSource, /FriendCapsule/);
  assert.match(homeHighlightsSource, /class="friend-grid"/);
  assert.match(homeHighlightsSource, /friend-grid--rail/);
  assert.doesNotMatch(homeHighlightsSource, /friend-network__lines|networkAnchor/);
  // 容量判断：超过容量才切轨道态，少量友链渲染结果不变
  assert.match(homeHighlightsSource, /DESKTOP_CAPACITY/);
  assert.match(homeHighlightsSource, /railActive = computed/);
});

test('friend capsules normalize links before rendering anchors', () => {
  assert.match(friendCapsuleSource, /normalizeContactLink/);
  assert.match(friendCapsuleSource, /v-if="safeHref"/);
  assert.match(friendCapsuleSource, /getExternalLinkAttrs\(safeHref\)/);
});

test('every track ships a preview summary rendered by the nav pod', () => {
  assert.equal(TRACKS.length, 5);
  for (const track of TRACKS) {
    assert.ok(track.summary.trim().length > 0, `${track.slug} 缺少非空 summary`);
  }
  // 预览 = 主色点 + 标题 + 一行摘要，纯文本不预挂整轨 DOM
  assert.match(navPodSource, /nav-pod__item-dot/);
  assert.match(navPodSource, /nav-pod__item-summary/);
  assert.match(navPodSource, /\{\{ track\.summary \}\}/);
  // 悬停/聚焦预览时顺带触发该轨代码预取
  assert.match(navPodSource, /@mouseenter="emit\('prefetch', index\)"/);
  assert.match(homeViewSource, /@prefetch="prefetchTrack"/);
});
