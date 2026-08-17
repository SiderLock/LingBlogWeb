import assert from 'node:assert/strict';
import test from 'node:test';
import {
  resolveAdminTopBarModel,
  resolveTopBarLayout,
  resolveTopBarMode,
  TOP_BAR_DIMENSIONS,
  type TopBarRouteLike,
} from '../src/utils/topBar.ts';

function route(path: string, name?: string, scene?: string): TopBarRouteLike {
  return { path, name, meta: scene ? { scene } : undefined };
}

test('top bar mode follows explicit scene metadata and hides auth chrome', () => {
  assert.equal(resolveTopBarMode(route('/', 'Home', 'home')), 'home');
  assert.equal(resolveTopBarMode(route('/blog', 'BlogList', 'public')), 'public');
  assert.equal(resolveTopBarMode(route('/admin-guanli', 'AdminDashboard', 'admin')), 'admin');
  assert.equal(resolveTopBarMode(route('/admin-guanli/login', 'AdminLogin', 'auth')), 'auth');
  assert.deepEqual(resolveTopBarLayout('auth'), { kind: 'hidden', ariaLabel: null });
});

test('top bar geometry stays compact while preserving touch targets', () => {
  assert.deepEqual(TOP_BAR_DIMENSIONS, {
    heightPx: 50,
    topOffsetPx: 12,
    minTouchTargetPx: 44,
    focusPeekMinHeightPx: 44,
    narrowLayout: 'single-island',
    preventsHorizontalOverflow: true,
  });
});

test('home and public use distinct island geometry without changing the visual language', () => {
  assert.deepEqual(resolveTopBarLayout('home'), {
    kind: 'double-island',
    ariaLabel: '首页导航',
    columns: '50fr 18fr 32fr',
    bridge: true,
  });
  assert.deepEqual(resolveTopBarLayout('public'), {
    kind: 'single-island',
    ariaLabel: '主导航',
    columns: '1fr',
    bridge: false,
  });
});

test('admin model separates dashboard, editor and analytics actions', () => {
  assert.deepEqual(resolveAdminTopBarModel(route('/admin-guanli', 'AdminDashboard')), {
    kind: 'dashboard',
    title: '内容工作台',
    breadcrumb: ['后台', '概览'],
    actions: [],
  });
  assert.deepEqual(resolveAdminTopBarModel(route('/admin-guanli/blog/new', 'AdminBlogNew')), {
    kind: 'editor',
    title: '新建文章',
    breadcrumb: ['后台', '博客', '新建文章'],
    actions: ['cancel', 'save'],
  });
  assert.deepEqual(resolveAdminTopBarModel(route('/admin-guanli/blog/hello/edit', 'AdminBlogEdit')), {
    kind: 'editor',
    title: '编辑文章',
    breadcrumb: ['后台', '博客', '编辑文章'],
    actions: ['cancel', 'save'],
  });
  assert.deepEqual(resolveAdminTopBarModel(route('/admin-guanli/analytics', 'AdminAnalytics')), {
    kind: 'analytics',
    title: '访客统计',
    breadcrumb: ['后台', '访客统计'],
    actions: ['refresh'],
  });
  assert.deepEqual(resolveAdminTopBarModel(route('/admin-guanli/page-copy', 'AdminPageCopy')), {
    kind: 'copy',
    title: '页面文案',
    breadcrumb: ['后台', '页面文案'],
    actions: [],
  });
});
