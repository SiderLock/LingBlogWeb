import { createRouter, createWebHistory } from 'vue-router';
import { getAdminToken } from '../services/adminToken';
import { TRACKS } from '../data/tracks';

const HOME_TRACK_HASHES = new Set(TRACKS.map(track => `#${track.slug}`));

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
  scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) return savedPosition;
    // 首页 hash 表示动效轨道，不是 DOM 锚点；实际位置由 useKineticScroll + Lenis 管理。
    if (to.path === '/' && HOME_TRACK_HASHES.has(to.hash)) return false;
    if (to.hash) return { el: to.hash, behavior: 'smooth' };
    // 跨页面转场由快照负责连续感，立即归顶避免新页面在快照中继续滑动。
    return { top: 0 };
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

router.beforeEach((to) => {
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
