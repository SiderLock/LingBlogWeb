// npm run dev 后执行：node scripts/verify-admin-ui.mjs [URL] [输出目录]
// 所有 API 均由浏览器夹具拦截，凭据为假令牌；不读写真实后台数据。
import assert from 'node:assert/strict';
import { readFile, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] ?? 'http://127.0.0.1:5173';
const output = process.argv[3] ?? await mkdtemp(join(tmpdir(), 'admin-ui-'));
await mkdir(output, { recursive: true });
const snapshots = Object.fromEntries(await Promise.all(['config', 'profile', 'posts', 'timeline'].map(async key =>
  [key, JSON.parse(await readFile(join(root, 'data', `${key}.json`), 'utf8'))],
)));
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : { channel: 'chrome' }) });
const checks = [];
const geometry = [];
const errors = [];
const delay = ms => new Promise(done => setTimeout(done, ms));
async function eventually(predicate) {
  for (let i = 0; i < 100; i++) { if (await predicate()) return; await delay(50); }
  assert.fail('等待页面状态超时');
}

async function fixture(viewport = { width: 1366, height: 800 }) {
  const context = await browser.newContext({ viewport });
  const data = structuredClone(snapshots);
  const state = { data, writes: [], delayWrites: 0, failPost: false, failConfig: false, failWrite: false, visitorCalls: [] };
  await context.addInitScript(() => { sessionStorage.setItem('stringtrace-admin-token', 'isolated-ui-fixture'); localStorage.setItem('theme', 'light'); });
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== new URL(base).origin) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    const path = url.pathname.slice(5);
    const method = request.method();
    if (method !== 'GET') {
      state.writes.push({ path, body: request.postDataJSON() });
      await delay(state.delayWrites);
      if (state.failWrite) return route.fulfill({ status: 500, json: { message: '测试保存失败' } });
    }
    if (path === 'status') return route.fulfill({ json: { ok: true } });
    if (path === 'auth/logout') return route.fulfill({ json: { ok: true } });
    if (path === 'config' && state.failConfig) return route.fulfill({ status: 503, json: { message: '测试载入失败' } });
    if (path === 'timeline' && method === 'PUT') {
      const { patch } = request.postDataJSON();
      if (patch.meta) Object.assign(data.timeline.meta, patch.meta);
      if (patch.release) Object.assign(data.timeline.releases.find(item => item.id === patch.release.id), patch.release);
      for (const entry of patch.entries ?? []) Object.assign(data.timeline.entries.find(item => item.id === entry.id), entry);
      return route.fulfill({ json: data.timeline });
    }
    if (path === 'posts' && method === 'POST') {
      const { content: _content, ...meta } = request.postDataJSON();
      const saved = { ...meta, slug: 'fixture-new', updatedAt: new Date().toISOString() };
      data.posts.push(saved);
      return route.fulfill({ status: 201, json: saved });
    }
    if (path in data) {
      if (method === 'PUT') data[path] = request.postDataJSON();
      return route.fulfill({ json: data[path] });
    }
    if (path.startsWith('posts/')) {
      if (state.failPost) return route.fulfill({ status: 503, json: { message: '测试文章载入失败' } });
      const meta = data.posts.find(item => item.slug === path.slice(6));
      return route.fulfill({ json: { ...meta, content: '# 测试文章\n\n隔离的浏览器测试正文。' } });
    }
    if (path === 'analytics/stats') return route.fulfill({ json: { summary: { totalVisits: 60, cumulativeVisits: 100, uniqueVisitors: 10, last30Days: 60 }, byRegion: { 上海: 10 }, byCountry: { 中国: 60 }, topPages: [{ path: '/blog', visits: 15 }], dailyVisits: [] } });
    if (path === 'analytics/visitors') {
      const page = Number(url.searchParams.get('page') ?? 1);
      const limit = Number(url.searchParams.get('limit') ?? 20);
      const query = url.searchParams.get('q') ?? '';
      state.visitorCalls.push({ page, limit, query });
      if (query === 'stale') await delay(1200);
      return route.fulfill({ json: { records: Array.from({ length: Math.min(limit, 60 - (page - 1) * limit) }, (_, i) => ({ ip: `127.0.0.${i}`, timestamp: '2026-10-13T08:00:00Z', path: `/${query || 'visit'}-${(page - 1) * limit + i}`, referer: 'Direct', userAgent: 'Chrome', geo: { country: '中国', region: '上海', city: '上海' } })), total: 60, page, limit } });
    }
    return route.fulfill({ status: 503, json: { message: '离线测试未连接外部服务' } });
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(8000);
  return { page, context, state };
}

async function check(name, action) {
  if (process.env.UI_AUDIT_CHECK && !name.includes(process.env.UI_AUDIT_CHECK)) return;
  const f = await fixture();
  try { await action(f); checks.push({ name, passed: true }); console.log('PASS', name); }
  catch (error) { checks.push({ name, passed: false, error: error.message }); await f.page.screenshot({ path: join(output, `failure-${checks.length}.png`) }); console.log('FAIL', name, error.message); }
  finally { await f.context.close(); }
}

try {
  await check('切换页签与保存另一分组不会覆盖草稿，保存途中输入仍保留', async ({ page, state }) => {
    await page.goto(base + '/admin-guanli');
    await page.getByPlaceholder('输入站点标题').fill('主页未保存');
    await page.getByRole('tab', { name: '个人信息与友链' }).click();
    await page.getByPlaceholder('输入昵称').fill('个人资料已保存');
    await page.getByRole('button', { name: '保存个人与友链', exact: true }).click();
    await eventually(() => state.data.profile.displayName === '个人资料已保存');
    await page.getByRole('tab', { name: '主页内容' }).click();
    assert.equal(await page.getByPlaceholder('输入站点标题').inputValue(), '主页未保存');
    state.delayWrites = 650;
    await page.getByRole('button', { name: '保存主页内容', exact: true }).click();
    await page.getByPlaceholder('输入站点标题').fill('保存途中继续输入');
    await eventually(async () => !(await page.getByRole('button', { name: '保存主页内容', exact: true }).isDisabled()));
    assert.equal(state.data.config.siteTitle, '主页未保存');
    assert.equal(await page.getByPlaceholder('输入站点标题').inputValue(), '保存途中继续输入');
    page.once('dialog', dialog => dialog.dismiss());
    await page.getByRole('button', { name: '退出登录', exact: true }).first().click();
    assert.ok(await page.evaluate(() => sessionStorage.getItem('stringtrace-admin-token')));
    assert.ok(!state.writes.some(item => item.path === 'auth/logout'));
  });

  await check('文章仅编辑元数据后立即离开，恢复空摘要与未发布状态', async ({ page }) => {
    await page.goto(base + '/admin-guanli/blog/new');
    await page.getByPlaceholder('输入文章标题').fill('本机草稿标题');
    await page.getByPlaceholder('简短介绍文章内容').fill('');
    await page.getByRole('switch').uncheck();
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: '取消编辑', exact: true }).click();
    await page.waitForURL('**/admin-guanli?tab=blog');
    const draft = await page.evaluate(() => JSON.parse(localStorage.getItem('draft:_new')));
    assert.equal(draft.title, '本机草稿标题');
    assert.equal(draft.published, false);
    await page.goto(base + '/admin-guanli/blog/new');
    await page.getByRole('button', { name: '恢复草稿', exact: true }).click();
    assert.equal(await page.getByPlaceholder('输入文章标题').inputValue(), '本机草稿标题');
    assert.equal(await page.getByPlaceholder('简短介绍文章内容').inputValue(), '');
    assert.equal(await page.getByRole('switch').isChecked(), false);
  });

  await check('连续保存只创建一次，完成后清理草稿并返回列表', async ({ page, state }) => {
    state.delayWrites = 600;
    await page.goto(base + '/admin-guanli/blog/new');
    await page.getByPlaceholder('输入文章标题').fill('防止重复创建');
    await page.keyboard.press('Control+s');
    await page.keyboard.press('Control+s');
    await page.keyboard.press('Control+s');
    await page.waitForURL('**/admin-guanli?tab=blog');
    assert.equal(state.writes.filter(item => item.path === 'posts').length, 1);
    assert.equal(await page.evaluate(() => localStorage.getItem('draft:_new')), null);
  });

  await check('文章载入失败不能保存，重试成功后恢复编辑', async ({ page, state }) => {
    state.failPost = true;
    await page.goto(base + `/admin-guanli/blog/${state.data.posts[0].slug}/edit`);
    await page.getByText('文章载入失败，请重试。为避免覆盖原文，编辑和保存暂不可用。').waitFor();
    assert.equal(await page.getByRole('button', { name: '保存文章', exact: true }).isDisabled(), true);
    await page.keyboard.press('Control+s');
    assert.equal(state.writes.length, 0);
    state.failPost = false;
    await page.getByRole('button', { name: '重新载入', exact: true }).click();
    await page.getByPlaceholder('输入文章标题').waitFor();
    assert.equal(await page.getByRole('button', { name: '保存文章', exact: true }).isDisabled(), false);
  });

  await check('后台工作台载入失败时不暴露可覆盖数据的默认表单', async ({ page, state }) => {
    state.failConfig = true;
    await page.goto(base + '/admin-guanli');
    await page.getByRole('button', { name: '重新载入', exact: true }).waitFor();
    assert.equal(await page.getByPlaceholder('输入站点标题').count(), 0);
    state.failConfig = false;
    await page.getByRole('button', { name: '重新载入', exact: true }).click();
    await page.getByPlaceholder('输入站点标题').waitFor();
  });

  await check('文案分组保存保留未提交分组和请求期间的新输入', async ({ page, state }) => {
    await page.goto(base + '/admin-guanli/page-copy');
    const groups = page.locator('.admin-copy-editor__group');
    const first = groups.nth(0).locator('textarea').first();
    const second = groups.nth(1).locator('textarea').first();
    await first.fill('第一分组提交');
    await second.fill('第二分组草稿');
    state.delayWrites = 650;
    await groups.nth(0).getByRole('button', { name: '保存此分组' }).click();
    await eventually(() => state.writes.length === 1);
    assert.equal(await groups.nth(1).getByRole('button', { name: '保存此分组' }).isDisabled(), true);
    await first.fill('第一分组继续编辑');
    await eventually(async () => !(await groups.nth(1).getByRole('button', { name: '保存此分组' }).isDisabled()));
    assert.equal(await first.inputValue(), '第一分组继续编辑');
    assert.equal(await second.inputValue(), '第二分组草稿');
  });

  await check('编年史保存后保留其他版本、总述与继续输入的草稿', async ({ page, state }) => {
    await page.goto(base + '/admin-guanli/timeline');
    const titles = page.locator('.admin-timeline-editor__release-fields input:not([type=checkbox])');
    const meta = page.locator('.admin-timeline-editor__meta input');
    await titles.nth(0).fill('版本一提交');
    await titles.nth(1).fill('版本二草稿');
    await meta.fill('总述草稿');
    state.delayWrites = 650;
    await page.getByRole('button', { name: '保存版本', exact: true }).first().click();
    await eventually(() => state.writes.length === 1);
    await titles.nth(0).fill('版本一继续编辑');
    await eventually(async () => (await page.locator('.admin-timeline-editor__message--success').count()) > 0);
    assert.equal(await titles.nth(0).inputValue(), '版本一继续编辑');
    assert.equal(await titles.nth(1).inputValue(), '版本二草稿');
    assert.equal(await meta.inputValue(), '总述草稿');
    assert.equal(await page.getByRole('button', { name: '保存版本', exact: true }).nth(1).isDisabled(), false);
  });

  await check('访客翻页显示第二页，快速搜索不会被旧响应覆盖', async ({ page, state }) => {
    await page.goto(base + '/admin-guanli/analytics');
    await page.getByText('/visit-0', { exact: true }).waitFor();
    await page.locator('.p-paginator-next').click();
    await page.getByText('/visit-20', { exact: true }).waitFor();
    assert.equal(await page.locator('.p-datatable-tbody tr').count(), 20);
    await page.getByRole('searchbox', { name: '搜索访客记录' }).fill('stale');
    await eventually(() => state.visitorCalls.some(item => item.query === 'stale'));
    await page.getByRole('searchbox', { name: '搜索访客记录' }).fill('latest');
    await page.getByText('/latest-0', { exact: true }).waitFor();
    await delay(1400);
    assert.equal(await page.getByText('/latest-0', { exact: true }).count(), 1);
    assert.equal(await page.getByText('/stale-0', { exact: true }).count(), 0);
    assert.equal(state.visitorCalls.at(-1).page, 1);
  });

  await check('保存失败保留编辑和本机草稿，重试只落成一篇文章', async ({ page, state }) => {
    const count = state.data.posts.length;
    state.failWrite = true;
    await page.goto(base + '/admin-guanli/blog/new');
    await page.getByPlaceholder('输入文章标题').fill('网络失败也不丢失');
    await page.getByRole('button', { name: '保存文章', exact: true }).click();
    await page.getByText('测试保存失败', { exact: true }).waitFor();
    assert.equal(await page.getByPlaceholder('输入文章标题').inputValue(), '网络失败也不丢失');
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('draft:_new')).title), '网络失败也不丢失');
    state.failWrite = false;
    await page.getByRole('button', { name: '保存文章', exact: true }).click();
    await page.waitForURL('**/admin-guanli?tab=blog');
    assert.equal(state.data.posts.length, count + 1);
  });

  await check('文章筛选组合标题标签和发布状态', async ({ page, state }) => {
    const template = state.data.posts[0];
    state.data.posts.push({ ...template, slug: 'filter-draft', title: '筛选测试草稿', tags: ['UniqueFilter'], published: false }, { ...template, slug: 'filter-published', title: '筛选测试已发布', tags: ['UniqueFilter'], published: true });
    await page.goto(base + '/admin-guanli?tab=blog');
    await page.getByRole('searchbox', { name: '搜索文章标题或标签' }).fill('UniqueFilter');
    const rows = page.getByRole('tabpanel').locator('.p-datatable-tbody tr');
    await eventually(async () => await rows.count() === 2);
    await page.getByLabel('文章状态', { exact: true }).selectOption('draft');
    await eventually(async () => await rows.count() === 1);
    assert.match(await rows.innerText(), /筛选测试草稿/);
    await page.getByRole('searchbox', { name: '搜索文章标题或标签' }).fill('无匹配词');
    await page.getByText('没有符合筛选条件的文章，试试其他标题、标签或状态。', { exact: true }).waitFor();
  });

  await check('保存期间离开已有文章不会误清除新文章的草稿', async ({ page, state }) => {
    state.delayWrites = 900;
    await page.goto(base + `/admin-guanli/blog/${state.data.posts[0].slug}/edit`);
    await page.getByPlaceholder('输入文章标题').fill('离开期间仍在保存');
    await page.evaluate(() => localStorage.setItem('draft:_new', 'other-article-draft'));
    await page.getByRole('button', { name: '保存文章', exact: true }).click();
    await eventually(() => state.writes.length === 1);
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: '返回博客管理', exact: true }).click();
    await page.waitForURL('**/admin-guanli?tab=blog');
    await delay(1000);
    assert.equal(await page.evaluate(() => localStorage.getItem('draft:_new')), 'other-article-draft');
  });

  const sizes = process.env.UI_AUDIT_CHECK || process.env.UI_AUDIT_INTERACTIONS_ONLY === '1' ? [] : [[320, 568], [390, 844], [768, 1024], [1024, 768], [1366, 800], [1920, 1080]];
  for (const [width, height] of sizes) {
    const { page, context } = await fixture({ width, height });
    for (const route of ['', '?tab=profile', '?tab=blog', '/page-copy', '/timeline', '/analytics', '/blog/new']) {
      await page.goto(base + '/admin-guanli' + route, { waitUntil: 'networkidle' });
      const result = await page.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth,
        h1: document.querySelector('h1')?.getBoundingClientRect().top, topbar: document.querySelector('.admin-topbar__surface')?.getBoundingClientRect().bottom,
        dashboardHeader: document.querySelector('.admin-dashboard__header')?.getBoundingClientRect().height,
      }));
      const passed = result.documentWidth <= width + 1 && result.h1 >= result.topbar;
      geometry.push({ route, width, height, passed, ...result });
      if (!passed) console.log('LAYOUT FAIL', route, result);
      if ([390, 1366].includes(width)) await page.screenshot({ path: join(output, `${width}-${route.replace(/[^a-z]/g, '') || 'home'}.png`) });
    }
    await page.goto(base + '/admin-guanli?tab=profile', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '新增友链', exact: true }).click();
    const dialog = await page.getByRole('dialog').boundingBox();
    assert.ok(dialog && dialog.x >= 0 && dialog.x + dialog.width <= width + 1, '对话框不能超出视口');
    await context.close();
    console.log('VIEWPORT', width, height);
  }
} finally {
  await browser.close();
  await writeFile(join(output, 'results.json'), JSON.stringify({ checks, geometry, errors }, null, 2));
}
assert.ok(checks.every(item => item.passed), '后台交互回归失败');
assert.ok(geometry.every(item => item.passed), '后台布局回归失败');
assert.deepEqual(errors, [], '浏览器运行时错误');
console.log(`通过 ${checks.length} 项交互、${geometry.length} 项布局检查；报告：${output}`);
