// 启动 npm run dev 后运行：node scripts/verify-home-ui.mjs [URL] [输出目录]
// 使用仓库公开 JSON 作为接口快照；音乐/Steam 不连接真实服务，不测试后台登录。
import assert from 'node:assert/strict';
import { readFile, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const baseURL = process.argv[2] ?? 'http://127.0.0.1:5173';
const output = process.argv[3] ?? await mkdtemp(join(tmpdir(), 'home-ui-'));
await mkdir(output, { recursive: true });
const data = Object.fromEntries(await Promise.all(['config', 'profile', 'posts', 'timeline'].map(async name =>
  [name, JSON.parse(await readFile(join(root, 'data', `${name}.json`), 'utf8'))],
)));
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
    : { channel: 'chrome' }),
});
const failures = [];
const results = [];
const sizes = process.env.UI_AUDIT_INTERACTIONS_ONLY === '1' ? [] : [[320, 568], [360, 740], [390, 844], [768, 1024], [820, 1180], [1024, 768], [844, 390], [1366, 600], [1920, 1080], [2560, 1080]];
const slugs = ['welcome', 'profile', 'blog', 'friends', 'chronicle'];
const headings = ['.hero__greeting', '.profile-identity', '.blog-bento__heading', '.friend-section__heading', '.home-chronicle__masthead'];

async function makePage(viewport, theme = 'light', reducedMotion = 'no-preference') {
  const context = await browser.newContext({ viewport, reducedMotion, deviceScaleFactor: 1 });
  await context.addInitScript(theme => {
    localStorage.setItem('splash_last_seen', String(Date.now()));
    localStorage.setItem('track_switch_hint_seen', '1');
    localStorage.setItem('theme', theme);
  }, theme);
  await context.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/', '');
    if (Object.hasOwn(data, path)) return route.fulfill({ json: data[path] });
    if (path.startsWith('posts/')) {
      const slug = decodeURIComponent(path.slice(6));
      const post = data.posts.find(post => post.slug === slug);
      if (post) return route.fulfill({ json: { ...post, content: await readFile(join(root, 'content', `${slug}.md`), 'utf8') } });
    }
    if (path === 'status') return route.fulfill({ json: { ok: true } });
    return route.fulfill({ status: 503, json: { error: 'External service excluded from UI audit' } });
  });
  const page = await context.newPage();
  page.on('pageerror', error => failures.push(`pageerror: ${error.message}`));
  return { page, context };
}

function check(condition, message) {
  if (!condition) failures.push(message);
}

async function settled(page, index) {
  if (index > 0) await page.waitForFunction(slug => location.hash === `#${slug}`, slugs[index]);
  await page.waitForFunction(() => !document.documentElement.classList.contains('home-moving'));
  await page.waitForTimeout(550);
}

try {
  for (const [width, height] of sizes) {
    const { page, context } = await makePage({ width, height });
    await page.goto(baseURL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);
    const row = { width, height, tracks: [] };
    for (let index = 0; index < 5; index++) {
      if (index) await page.keyboard.press('PageDown');
      await settled(page, index);
      const state = await page.evaluate(({ index, heading }) => {
        const sections = [...document.querySelectorAll('.snap-section:not(.dummy-loop-section)')];
        const section = sections[index];
        const sectionRect = section.getBoundingClientRect();
        const title = section.querySelector(heading).getBoundingClientRect();
        const topbar = document.querySelector('.site-topbar__frame').getBoundingClientRect();
        const offscreenAnimations = document.getAnimations().filter(animation => {
          if (animation.playState !== 'running') return false;
          const owner = animation.effect?.target?.closest?.('.snap-section');
          if (!owner) return false;
          const rect = owner.getBoundingClientRect();
          return rect.bottom <= 0 || rect.top >= innerHeight;
        }).map(animation => animation.animationName ?? animation.constructor.name);
        const overflow = [...section.querySelectorAll('a,button,h1,h2,h3,p')].filter(element => {
          const rect = element.getBoundingClientRect();
          if (!rect.width || getComputedStyle(element).visibility === 'hidden') return false;
          if (rect.left >= -1 && rect.right <= innerWidth + 1) return false;
          // 轨内横向列表允许内容位于屏外，但必须能原生横滑访问。
          for (let parent = element.parentElement; parent && parent !== section; parent = parent.parentElement) {
            if (/(auto|scroll)/.test(getComputedStyle(parent).overflowX) && parent.scrollWidth > parent.clientWidth) return false;
          }
          return true;
        }).map(element => element.className || element.tagName);
        return { top: title.top, topbarBottom: topbar.bottom, sectionTop: sectionRect.top, sectionHeight: sectionRect.height, documentWidth: document.documentElement.scrollWidth, offscreenAnimations, overflow };
      }, { index, heading: headings[index] });
      row.tracks.push(state);
      check(Math.abs(state.sectionTop) <= 2, `${width}x${height} ${slugs[index]}: track landing ${state.sectionTop}`);
      check(state.top >= state.topbarBottom - 1, `${width}x${height} ${slugs[index]}: heading hidden by topbar (${state.top} < ${state.topbarBottom})`);
      check(state.documentWidth <= width + 1, `${width}x${height}: document overflow`);
      check(state.overflow.length === 0, `${width}x${height} ${slugs[index]}: content overflow ${state.overflow}`);
      check(state.offscreenAnimations.length === 0, `${width}x${height} ${slugs[index]}: hidden animations ${state.offscreenAnimations}`);
      await page.screenshot({ path: join(output, `${width}x${height}-${slugs[index]}.png`) });
    }
    results.push(row);
    console.log(`${width}x${height}: five tracks checked`);
    await context.close();
  }

  const { page, context } = await makePage({ width: 390, height: 844 });
  await page.goto(`${baseURL}/#profile`, { waitUntil: 'networkidle' });
  await settled(page, 1);
  await page.evaluate(() => {
    window.__signatureMutations = 0;
    new MutationObserver(() => window.__signatureMutations++).observe(document.querySelector('.hero__signature'), { childList: true, characterData: true, subtree: true, attributes: true });
  });
  await page.waitForTimeout(7000);
  check(await page.evaluate(() => window.__signatureMutations === 0), 'Hidden hero signature keeps updating');
  await page.keyboard.press('Home');
  await settled(page, 0);
  await page.waitForTimeout(900);
  const initialSignature = await page.locator('.hero__signature-index').textContent();
  await page.waitForTimeout(6200);
  check(await page.locator('.hero__signature-index').textContent() !== initialSignature, 'Hero signature does not resume');

  await page.keyboard.press('End');
  await settled(page, 4);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(1200);
  const rotation = await page.evaluate(() => ({ hash: location.hash, top: document.querySelector('.history-section').getBoundingClientRect().top }));
  check(rotation.hash === '#chronicle' && Math.abs(rotation.top) <= 2, `Rotation loses current track: ${JSON.stringify(rotation)}`);
  results.push({ rotation });
  await page.mouse.move(500, 260);
  await page.mouse.wheel(0, 80);
  await page.waitForTimeout(300);
  const offset = await page.evaluate(() => -document.querySelector('.history-section').getBoundingClientRect().top);
  check(offset > 50 && new URL(page.url()).hash === '#chronicle', 'Short viewport cannot scroll within the track');
  await page.setViewportSize({ width: 768, height: 600 });
  await page.waitForTimeout(700);
  const resizedReading = await page.evaluate(() => {
    const rect = document.querySelector('.history-section').getBoundingClientRect();
    return { hash: location.hash, offset: -rect.top, maxOffset: Math.max(0, rect.height - innerHeight) };
  });
  check(resizedReading.hash === '#chronicle' && Math.abs(resizedReading.offset - Math.min(offset, resizedReading.maxOffset)) <= 2, `Resize loses reading position: ${JSON.stringify(resizedReading)}`);
  // 飞行途中旋转，不应留下输入锁、错轨或旧标题几何。
  await page.keyboard.press('Home');
  await page.waitForTimeout(80);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.waitForTimeout(1200);
  check(await page.evaluate(() => location.hash === '#welcome' && !document.documentElement.classList.contains('home-moving') && document.querySelector('.scroll-container').scrollTop <= 2), 'Resize interrupts navigation without settling the target');
  await page.keyboard.press('PageDown');
  await settled(page, 1);
  await context.close();

  // 在打字尚未结束时离开首页，异步收尾不能重建已经清除的轮换定时器。
  const leaving = await makePage({ width: 1366, height: 768 });
  const longSignature = '保持热爱，认真记录每一次探索。'.repeat(10);
  await leaving.context.route('**/api/config', route => route.fulfill({ json: { ...data.config, homeSignatures: [longSignature, '继续记录'] } }));
  await leaving.context.addInitScript(() => {
    window.__signatureIntervals = new Set();
    const start = window.setInterval.bind(window);
    const stop = window.clearInterval.bind(window);
    window.setInterval = (callback, delay, ...args) => {
      const id = start(callback, delay, ...args);
      if (delay === 6000) window.__signatureIntervals.add(id);
      return id;
    };
    window.clearInterval = id => { window.__signatureIntervals.delete(id); stop(id); };
  });
  await leaving.page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  await leaving.page.locator('.hero__quicknav-chip').first().waitFor();
  await leaving.page.waitForFunction(length => {
    const typed = document.querySelector('.hero__signature-text')?.textContent.length ?? 0;
    return typed > 0 && typed < length;
  }, longSignature.length);
  await leaving.page.locator('.hero__quicknav-chip').first().evaluate(element => element.click());
  await leaving.page.waitForURL('**/blog');
  await leaving.page.waitForTimeout(1800);
  check(await leaving.page.evaluate(() => window.__signatureIntervals.size === 0), 'Leaving home restarts a signature timer');
  await leaving.context.close();

  for (const theme of ['light', 'dark']) {
    const { page, context } = await makePage({ width: 390, height: 844 }, theme, 'reduce');
    await page.goto(baseURL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    await page.keyboard.press('End');
    await settled(page, 4);
    check((await page.locator('.home-chronicle').innerText()).length > 20, `${theme}: reduced motion leaves content blank`);
    await page.screenshot({ path: join(output, `${theme}-reduced-motion.png`) });
    for (const path of ['/blog', '/timeline', `/blog/${data.posts.find(post => post.published).slug}`]) {
      await page.goto(`${baseURL}${path}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(700);
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${theme} ${path}: document overflow`);
      check((await page.locator('h1').first().innerText()).length > 0, `${theme} ${path}: missing title`);
      await page.screenshot({ path: join(output, `${theme}-${path.split('/')[1]}${path.split('/')[2] ? '-detail' : ''}.png`) });
    }
    await context.close();
  }
} finally {
  await browser.close();
  await writeFile(join(output, 'result.json'), JSON.stringify({ results, failures }, null, 2));
  console.log(`Evidence: ${output}`);
}
assert.equal(failures.length, 0, failures.join('\n'));
console.log('PASS: layout, hidden animation lifecycle, rotation, reduced motion, public routes');
