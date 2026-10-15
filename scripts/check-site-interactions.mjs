// 对隔离本地服务运行；不使用真实管理员账号，不向服务端写内容。
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const base = process.env.SITE_CHECK_URL ?? 'http://127.0.0.1:4000';
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname), '仅允许隔离本地服务');
const timelineResponse = await fetch(base + '/api/timeline');
assert.equal(timelineResponse.status, 200, '当前真实编年史必须可读取');
const timeline = await timelineResponse.json();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const sample = { slug: 'interaction-fixture', title: '阅读恢复验证', summary: '', cover: '', tags: [], published: true, createdAt: '2026-10-15T00:00:00Z', updatedAt: '2026-10-15T00:00:00Z',
  content: '## 开始\n\n![测试图片](/interaction-fixture.svg)\n\n' + Array.from({ length: 35 }, () => '验证正文阅读位置与导航。'.repeat(12)).join('\n\n') + '\n\n## 目标章节\n\n' + '后续内容。'.repeat(300) };
let passed = 0;
async function check(name, action, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  await context.route('**/*', route => ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  try { await action(page, context); passed++; console.log('PASS ' + name); }
  finally { await context.close(); }
}
async function fixture(context) {
  await context.route('**/api/posts/interaction-fixture', route => route.fulfill({ json: sample }));
  await context.route('**/interaction-fixture.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="#879aad"/></svg>' }));
}
try {
  await check('资料接口失败仍能阅读博客列表', async (page, context) => {
    await context.route('**/api/profile', route => route.fulfill({ status: 503, json: {} }));
    await page.goto(base + '/blog');
    await page.locator('.blog-card').first().waitFor();
    assert.equal(await page.locator('.blog-card-skeleton').count(), 0);
  });
  await check('列表失败不阻塞当前正文', async (page, context) => {
    await fixture(context);
    await context.route('**/api/posts', route => route.fulfill({ status: 503, json: {} }));
    await page.goto(base + '/blog/interaction-fixture');
    await page.locator('.article-content').waitFor();
    assert.equal(await page.locator('.blog-detail__error').count(), 0);
  });
  await check('文章临时失败提示及原地重试', async (page, context) => {
    let attempts = 0;
    await context.route('**/api/posts/interaction-fixture', route => ++attempts === 1 ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: sample }));
    await page.goto(base + '/blog/interaction-fixture');
    assert.match(await page.locator('.blog-detail__error').innerText(), /暂时加载失败/);
    assert.match(await page.locator('.site-topbar').innerText(), /文章加载失败/);
    await page.getByRole('button', { name: '重新加载文章', exact: true }).click();
    await page.locator('.article-content').waitFor();
    assert.equal(attempts, 2);
  });
  await check('编年史失败显示重试并恢复当前记录', async (page, context) => {
    let attempts = 0;
    await context.route('**/api/timeline', route => ++attempts === 1 ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: timeline }));
    await page.goto(base + '/timeline');
    await page.getByRole('button', { name: '重新加载', exact: true }).click();
    await page.locator('.classic-timeline__event').first().waitFor();
    assert.equal(attempts, 2);
  });
  for (const width of [1440, 390]) await check(`长文锚点及历史落点 ${width}px`, async (page, context) => {
    await fixture(context);
    await page.goto(base + '/blog/interaction-fixture#' + encodeURIComponent('目标章节'));
    await page.waitForFunction(() => scrollY > 1000);
    await page.waitForTimeout(500);
    const gap = await page.locator('.article-content h2').last().evaluate(el => el.getBoundingClientRect().top - (document.querySelector('.site-topbar__frame')?.getBoundingClientRect().bottom ?? 0));
    assert.ok(gap >= 10 && gap < 100, `标题应在顶栏之外，间距 ${gap}`);
    await page.evaluate(() => window.scrollTo(0, 1800));
    await page.waitForTimeout(100);
    await page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/blog'));
    await page.locator('.blog-card').first().waitFor();
    await page.goBack();
    await page.waitForFunction(() => Math.abs(scrollY - 1800) < 3);
  }, { width, height: width === 390 ? 844 : 900 });
  await check('图片预览关闭按钮支持回车', async (page, context) => {
    await fixture(context); await page.goto(base + '/blog/interaction-fixture');
    await page.locator('img[data-lightbox]').click();
    await page.getByRole('button', { name: '关闭预览' }).focus(); await page.keyboard.press('Enter');
    await page.locator('.article-lightbox').waitFor({ state: 'detached' });
  });
  await check('登录回车提交并恢复目标路由', async (page, context) => {
    let requests = 0;
    await context.route('**/api/auth/login', route => { requests++; return route.fulfill({ json: { token: 'local-browser-fixture' } }); });
    await page.goto(base + '/admin-guanli/blog/new');
    await page.getByPlaceholder('输入用户名').fill('fixture'); await page.getByPlaceholder('输入密码').fill('fixture');
    await page.getByPlaceholder('输入密码').press('Enter');
    await page.waitForURL('**/admin-guanli/blog/new'); assert.equal(requests, 1);
  });
  await check('博客链接支持 Ctrl 加点击新标签', async (page, context) => {
    await page.goto(base + '/blog');
    const popup = context.waitForEvent('page');
    await page.locator('.blog-card').first().click({ modifiers: ['Control'] });
    const opened = await popup; await opened.waitForLoadState('domcontentloaded');
    assert.equal(new URL(page.url()).pathname, '/blog'); assert.match(new URL(opened.url()).pathname, /^\/blog\//);
  });
  await check('首页同文档深链接切到目标轨道', async page => {
    await page.goto(base + '/'); await page.waitForTimeout(4500);
    await page.evaluate(() => { location.hash = 'friends'; });
    await page.waitForTimeout(1600);
    const y = await page.locator('.scroll-container').evaluate(el => el.scrollTop);
    assert.ok(y > 2500); assert.equal(new URL(page.url()).hash, '#friends');
  });
  await check('登录过期保留目标地址', async page => {
    await page.addInitScript(() => sessionStorage.setItem('stringtrace-admin-token', 'expired-fixture'));
    await page.goto(base + '/admin-guanli/analytics'); await page.waitForURL('**/admin-guanli/login?*');
    assert.equal(new URL(page.url()).searchParams.get('redirect'), '/admin-guanli/analytics');
  });
  await check('保存冲突不离开编辑器并保留草稿', async (page, context) => {
    await page.addInitScript(() => sessionStorage.setItem('stringtrace-admin-token', 'editor-fixture'));
    let submitted;
    await context.route('**/api/posts/interaction-fixture', route => {
      if (route.request().method() === 'PUT') {
        submitted = route.request().postDataJSON();
        return route.fulfill({ status: 409, json: { code: 'POST_REVISION_CONFLICT', message: '版本已更新' } });
      }
      return route.fulfill({ json: { ...sample, revision: 'a'.repeat(64) } });
    });
    await page.goto(base + '/admin-guanli/blog/interaction-fixture/edit');
    await page.getByPlaceholder('输入文章标题').fill('保留我的修改');
    await page.keyboard.press('Control+s');
    await page.getByRole('button', { name: '载入最新版本', exact: true }).waitFor();
    assert.equal(submitted.revision, 'a'.repeat(64));
    assert.equal(await page.getByPlaceholder('输入文章标题').inputValue(), '保留我的修改');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('draft:interaction-fixture')).title), '保留我的修改');
  });
  console.log(`浏览器回归通过：${passed} 项`);
} finally { await browser.close(); }
