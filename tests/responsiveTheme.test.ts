import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path: string) => readFileSync(`${root}/${path}`, 'utf8');

const tokens = read('src/styles/design-tokens.css');
const main = read('src/styles/main.css');
const blogList = read('src/views/blog/BlogListView.vue');
const blogDetail = read('src/views/blog/BlogDetailView.vue');
const tocSidebar = read('src/components/blog/BlogTocSidebar.vue');
const preview = read('src/components/home/BlogPreviewPanel.vue');
const highlights = read('src/components/home/HomeHighlights.vue');
const friendCapsule = read('src/components/home/FriendCapsule.vue');
const profileBanner = read('src/components/home/ProfileBanner.vue');
const scoreTimeline = read('src/components/chronicle/ScoreTimeline.vue');
const timelineDetail = read('src/components/chronicle/TimelineEventDetail.vue');
const notFound = read('src/views/NotFoundView.vue');
const hero = read('src/components/home/HeroSection.vue');
const hub = read('src/components/home/KineticString.vue');

test('home glass cards block the watermark under an opaque base and carry a refraction rim', () => {
  const home = read('src/views/HomeView.vue');
  // 半透实底：卡内大幅压低水印，仍有渗透；外缘晕圈再衰减一档
  assert.match(home, /--home-liquid-base:\s*rgb\([^)]+\/\s*0\./);
  assert.match(home, /0 0 36px 10px/);
  assert.match(home, /--home-liquid-rim:/);
  assert.match(home, /inset 0 1px 0 rgba\(255, 255, 255, 0\.78\)/);
  assert.match(home, /inset 0 -2px 0/);
  // 整轨壳保持透明：水印只在单块卡之间穿出
  assert.match(home, /background:\s*transparent !important/);
  // 博客堆叠卡 / 友链胶囊：实底 + 棱光 + 细折射环（轨内一块一块的卡）
  assert.match(preview, /\.blog-stack-item[\s\S]*home-liquid-base/);
  assert.match(preview, /\.blog-stack-item::after/);
  assert.match(preview, /mask-composite:\s*exclude/);
  assert.match(friendCapsule, /home-liquid-base/);
  assert.match(friendCapsule, /home-liquid-rim/);
  assert.match(friendCapsule, /mask-composite:\s*exclude/);
});

test('display typography is scoped to editorial content while body stays sans-serif', () => {
  assert.match(tokens, /--font-family-display-serif:\s*Georgia,[^;]+serif;/);
  assert.match(main, /\.display-title,[\s\S]*\.display-quote[\s\S]*font-family:\s*var\(--font-family-display-serif\)/);
  assert.match(main, /h1,\s*\.page-title,\s*\.display-title\s*\{\s*font-family:\s*var\(--font-family-title\)/);
  assert.match(blogList, /\.blog-card__title[\s\S]*font-family:\s*var\(--font-family-display-serif\)/);
  assert.match(blogDetail, /\.blog-hero__title[\s\S]*font-family:\s*var\(--font-family-display-serif\)/);
  /* 正文样式自 v5.10 起由 scoped :deep 穿透改为全局 .blog-detail__body 命名空间 */
  assert.match(blogDetail, /\.blog-detail__body blockquote[\s\S]*font-family:\s*var\(--font-family-display-serif\)/);
  assert.match(preview, /\.blog-bento__heading h2[\s\S]*var\(--font-family-display-serif\)/);
  assert.match(highlights, /\.friend-section__heading h2[\s\S]*var\(--font-family-display-serif\)/);
  assert.match(main, /body\s*\{[\s\S]*font-family:\s*var\(--font-family-body\)/);
  assert.match(notFound, /\.not-found__title[\s\S]*font-family:\s*var\(--font-family-display-serif\)/);
  // 品牌展示层：Palatino 档 + Hero/弦上中枢共用同一令牌
  assert.match(tokens, /--font-family-display-serif:[^;]*Palatino/);
  assert.match(hero, /\.hero__welcome \{[^}]*font-family:\s*var\(--font-family-display-serif\)/);
  assert.match(hub, /\.hub__text \{[^}]*font-family:\s*var\(--font-family-display-serif\)/);
  // 中枢轨名/序号随视口缩放，且字号上限低于原 19px（8% 弦与 14% 内容列只余 ~6%）
  assert.match(hub, /\.hub__text \{[^}]*font-size:\s*clamp\(/);
  assert.match(hub, /\.hub__index \{[^}]*font-size:\s*clamp\(/);
  assert.match(hub, /max-width:\s*calc\(14vw/);
  assert.match(hub, /\.hub__copy/);
  // 切轨：意图轨驱动 + 中枢点亮 + 强度联动缩放
  assert.match(hub, /targetTrack/);
  assert.match(hub, /kinetic-string__hub--lit/);
  assert.match(hub, /--hub-scale/);
});

test('public surfaces have paired warm light and dark tokens', () => {
  for (const name of ['--public-page-bg', '--public-surface', '--public-border', '--public-link', '--public-link-hover', '--public-focus-ring']) {
    assert.match(tokens, new RegExp(`${name}:`));
    assert.match(tokens, new RegExp(`\\[data-theme="dark"\\], \\.dark-theme[\\s\\S]*${name}:`));
  }
  assert.match(tokens, /--public-page-bg:\s*var\(--scene-background-base/);
  // 场景底双层交叉淡化依赖的固定渐变令牌
  assert.match(tokens, /--scene-bg-warm-light:/);
  assert.match(tokens, /--scene-bg-home-light:/);
  assert.match(tokens, /--scene-bg-deep-dark:/);
  assert.match(tokens, /--public-page-bg:\s*linear-gradient\([^;]+#0b0807/);
  assert.doesNotMatch(blogList, /color:\s*#fff\b/);
  assert.doesNotMatch(blogDetail, /color:\s*#fff\b/);
});

test('public layouts close empty space at each supported viewport tier', () => {
  assert.match(blogList, /\.blog-list-view[\s\S]*padding:\s*clamp\(/);
  assert.match(blogList, /\.blog-grid[\s\S]*grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(min\(100%,\s*320px\)/);
  assert.match(blogList, /@media \(max-width: 768px\)[\s\S]*\.blog-grid[\s\S]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(blogDetail, /\.blog-detail__layout[\s\S]*max-width:\s*min\(/);
  /* 侧栏桌面断点：1023px 中间档已废弃，侧栏在 BlogTocSidebar 内 ≥900px 显示 */
  assert.match(tocSidebar, /@media \(min-width: 900px\)/);
  assert.match(blogDetail, /@media \(max-width: 768px\)/);
  /* 正文行长：52em，比早期 44em 放宽，仍限制在可读字数内 */
  assert.match(blogDetail, /--reading-measure:\s*52em/);
  /* 顶/底溶解只盖正文列：deep 档与 bottom-fade 共用实测 inset */
  const sceneShell = read('src/components/layout/SceneShell.vue');
  assert.match(sceneShell, /data-scrim-tier='deep'[\s\S]*--blog-column-inset-left/);
  assert.match(blogDetail, /blog-detail__bottom-fade[\s\S]*--blog-column-inset-left/);
  assert.match(blogDetail, /syncColumnScrimInsets\(\)/);
  assert.match(blogDetail, /clearColumnScrimInsets\(\)/);
});

test('friends overflow into a horizontally browsable rail on mobile', () => {
  // 友链的终态是胶囊矩阵；数量超过一屏容量时切横向轨道（.friend-grid--rail）。
  // 方向必须是横向：首页轨道引擎会拦截竖向滚轮（HomeView 的 scrollWithinTrack），
  // 轨道内部的竖向滚动区永远拿不到滚轮。
  assert.match(highlights, /\.friend-grid--rail \{[\s\S]*overflow-x:\s*auto/);
  assert.match(highlights, /\.friend-grid--rail \{[\s\S]*grid-auto-flow:\s*column/);
  // 列宽必须固定：用 1fr 会随列数摊薄，列数再多也不会溢出
  assert.match(highlights, /\.friend-grid--rail \{[\s\S]*grid-auto-columns:\s*320px/);
  assert.match(highlights, /friend-grid--rail--scrollable[\s\S]*mask-image:\s*var\(--edge-fade-x\)/);
  assert.match(highlights, /@media \(max-width: 768px\)[\s\S]*friend-grid--rail[\s\S]*scroll-snap-type:\s*x\s*mandatory/);
  // grid 子项默认 min-width:auto 会被轨道顶穿容器，必须显式约束
  assert.match(highlights, /\.highlights \{[\s\S]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(friendCapsule, /\.capsule:focus-visible/);
});

test('chronicle month rails stay usable on narrow tablets and compact on phones', () => {
  assert.match(scoreTimeline, /@media \(max-width: 1279px\)[\s\S]*score-timeline__stage[\s\S]*overflow-x:\s*auto/);
  assert.match(scoreTimeline, /@media \(max-width: 1279px\)[\s\S]*grid-template-columns:\s*repeat\(5,\s*minmax\(/);
  assert.match(scoreTimeline, /@media \(max-width: 768px\)[\s\S]*grid-template-columns:\s*repeat\(3,\s*minmax\(/);
  assert.match(timelineDetail, /@media \(max-width: 1023px\)[\s\S]*overflow-x:\s*auto/);
  assert.match(timelineDetail, /@media \(max-width: 768px\)[\s\S]*flex-basis:\s*calc\(/);
  assert.match(timelineDetail, /@media \(min-width: 1024px\)[\s\S]*grid-template-columns:\s*240px/);
});

test('about layout follows the confirmed 1280/1024/768/390 responsive matrix', () => {
  assert.match(profileBanner, /@media \(min-width: 1200px\)[\s\S]*grid-template-columns:\s*minmax\(0, 68fr\)\s+minmax\(0, 32fr\)/);
  assert.match(profileBanner, /@media \(min-width: 769px\) and \(max-width: 1199px\)[\s\S]*grid-template-columns:\s*minmax\(0, 60fr\)\s+minmax\(0, 40fr\)/);
  assert.match(profileBanner, /@media \(max-width: 768px\)[\s\S]*profile-panel__identity-details[\s\S]*display:\s*grid/);
  assert.match(profileBanner, /profile-panel__title,[\s\S]*profile-panel__email[\s\S]*white-space:\s*normal/);
  assert.match(profileBanner, /@media \(max-width: 390px\)/);
  assert.match(notFound, /@media \(max-width: 390px\)[\s\S]*not-found__content/);
});
