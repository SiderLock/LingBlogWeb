import { createRouter, createWebHistory } from 'vue-router';
import type { RouteLocationNormalized } from 'vue-router';
import { getAdminToken } from '../services/adminToken';
import { TRACKS } from '../data/tracks';
import { articleHeadingTop, waitForArticleLayout } from '../utils/articleScroll';
import {
  findRouteScroll,
  rememberRouteScroll,
  resolveScrollTarget,
  type RouteScrollEntry,
} from '../utils/routeScrollMemory';

const HOME_TRACK_HASHES = new Set(TRACKS.map(track => `#${track.slug}`));

/**
 * 站点内"返回"按钮走的是 router.push，浏览器不会给 savedPosition，
 * 于是每次返回列表都被弹回顶部。这里自己记一份"离开时的滚动位置"。
 */
let scrollMemory: RouteScrollEntry[] = [];
let navigationId = 0;

function rememberLeavingScroll(
  to: RouteLocationNormalized,
  from: RouteLocationNormalized,
): void {
  if (typeof window === 'undefined') return;
  if (from.matched.length === 0) return;
  // 首页轨道由 Lenis + useKineticScroll 接管，外部写 scrollY 会打乱轨道吸附
  if (from.path === '/') return;
  // 同页锚点跳转（/blog/x → /blog/x#section）不覆盖整页位置。
  // 同 path 的 query 变化（编年史 列表 ⇄ ?release=）走 primeRouteScroll 显式声明。
  if (from.path === to.path) return;
  scrollMemory = rememberRouteScroll(scrollMemory, from.fullPath, window.scrollY);
}

/**
 * 主动登记某个路由的落点。
 *
 * 同 path 的 query 变化（/timeline ⇄ /timeline?release=x）无法靠"离开时快照"
 * 推导——列表和详情共用一条路由记录。这类视图在切回列表前显式声明目标位置，
 * 由 scrollBehavior 统一应用，避免视图自己 scrollTo 与路由的滚动处理互相覆盖。
 */
export function primeRouteScroll(fullPath: string, y: number): void {
  scrollMemory = rememberRouteScroll(scrollMemory, fullPath, y);
}

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'Home',
      component: () => import('../views/HomeView.vue'),
      meta: { scene: 'home' },
    },
    {
      path: '/blog',
      name: 'BlogList',
      component: () => import('../views/blog/BlogListView.vue'),
      meta: { scene: 'public' },
    },
    {
      path: '/blog/:slug',
      name: 'BlogDetail',
      component: () => import('../views/blog/BlogDetailView.vue'),
      props: true,
      meta: { scene: 'public' },
    },
    {
      path: '/timeline',
      name: 'Timeline',
      component: () => import('../views/TimelineView.vue'),
      meta: { scene: 'public' },
    },
    {
      path: '/admin-guanli/login',
      name: 'AdminLogin',
      component: () => import('../views/admin/AdminLoginView.vue'),
      meta: { layout: 'blank', scene: 'auth' },
    },
    {
      path: '/admin-guanli',
      name: 'AdminDashboard',
      component: () => import('../views/admin/AdminDashboardView.vue'),
      meta: { requiresAuth: true, scene: 'admin' },
    },
    {
      path: '/admin-guanli/blog/new',
      name: 'AdminBlogNew',
      component: () => import('../views/admin/AdminBlogEditorView.vue'),
      meta: { requiresAuth: true, scene: 'admin' },
    },
    {
      path: '/admin-guanli/blog/:slug/edit',
      name: 'AdminBlogEdit',
      component: () => import('../views/admin/AdminBlogEditorView.vue'),
      meta: { requiresAuth: true, scene: 'admin' },
      props: true,
    },
    {
      path: '/admin-guanli/page-copy',
      name: 'AdminPageCopy',
      component: () => import('../views/admin/AdminPageCopyEditor.vue'),
      meta: { requiresAuth: true, scene: 'admin' },
    },
    {
      path: '/admin-guanli/timeline',
      name: 'AdminTimeline',
      component: () => import('../views/admin/AdminTimelineEditor.vue'),
      meta: { requiresAuth: true, scene: 'admin' },
    },
    {
      path: '/admin-guanli/analytics',
      name: 'AdminAnalytics',
      component: () => import('../views/admin/AdminAnalyticsView.vue'),
      meta: { requiresAuth: true, scene: 'admin' },
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'NotFound',
      component: () => import('../views/NotFoundView.vue'),
      meta: { scene: 'public' },
    },
  ],
  async scrollBehavior(to, _from, savedPosition) {
    const id = navigationId;
    if (to.name === 'BlogDetail') {
      if (!await waitForArticleLayout(String(to.params.slug), () => id === navigationId)) return false;
      if (!savedPosition && to.hash) {
        let headingId = to.hash.slice(1);
        try { headingId = decodeURIComponent(headingId); } catch { /* 非法编码按原值查询 */ }
        const heading = document.getElementById(headingId);
        return heading ? { top: articleHeadingTop(heading), behavior: 'instant' } : { top: 0 };
      }
    }
    if (savedPosition) {
      // 浏览器后退：savedPosition 是权威位置，同时刷新记忆表以便再次前进时复用
      const top = resolveScrollTarget(scrollMemory, to.fullPath, savedPosition.top);
      return { left: savedPosition.left, top: top ?? 0 };
    }
    // 首页 hash 表示动效轨道，不是 DOM 锚点；实际位置由 useKineticScroll + Lenis 管理。
    if (to.path === '/' && HOME_TRACK_HASHES.has(to.hash)) return false;
    if (to.hash) return { el: to.hash, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' };
    // 列表 ⇄ 详情互切时恢复离开前的位置；跨页面转场由快照负责连续感，无记录则回顶
    const remembered = findRouteScroll(scrollMemory, to.fullPath);
    return { top: remembered ?? 0 };
  },
});

// Admin 路由强制浅色主题（Vditor 深色模式有渲染问题）
let adminThemeOverridden = false;
let savedDarkClass = false;
let savedDataTheme = '';

function forceLightTheme() {
  if (adminThemeOverridden) return;
  const html = document.documentElement;
  savedDarkClass = html.classList.contains('dark-theme');
  savedDataTheme = html.getAttribute('data-theme') || '';
  html.classList.remove('dark-theme');
  html.setAttribute('data-theme', 'light');
  adminThemeOverridden = true;
}

function restoreTheme() {
  if (!adminThemeOverridden) return;
  const html = document.documentElement;
  html.classList.toggle('dark-theme', savedDarkClass);
  html.setAttribute('data-theme', savedDataTheme);
  adminThemeOverridden = false;
}

router.beforeEach((to, from) => {
  navigationId++;
  rememberLeavingScroll(to, from);
  if (to.meta.requiresAuth) {
    const token = getAdminToken();
    if (!token) {
      return { name: 'AdminLogin', query: { redirect: to.fullPath } };
    }
  }
});

router.afterEach((to, from, failure) => {
  if (failure) return;

  const toAdmin = to.path.startsWith('/admin-guanli') && to.name !== 'AdminLogin';
  const fromAdmin = from.path.startsWith('/admin-guanli') && from.name !== 'AdminLogin';

  if (toAdmin && !fromAdmin) {
    forceLightTheme();
  } else if (!toAdmin && fromAdmin) {
    restoreTheme();
  }
});

export default router;

// —— 公共页互切动画预热 ——
// 公共页互切（博客 ⇄ 编年史 ⇄ 详情）的换景时钟只有 ~340ms：若目标视图的懒块
// 在 swap 点才首次加载，主线程会被 chunk 解析卡住，动画被截成"生硬跳变"。
// 空闲时把三个公共场景的组件预热好，换景瞬间只做渲染不做网络/编译。
const warmPublicChunks = () => {
  void import('../views/blog/BlogListView.vue');
  void import('../views/blog/BlogDetailView.vue');
  void import('../views/TimelineView.vue');
};

if (typeof window !== 'undefined') {
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(warmPublicChunks, { timeout: 4000 });
  } else {
    window.setTimeout(warmPublicChunks, 1500);
  }
}
