import { createRouter, createWebHistory } from 'vue-router';
import { getAdminToken } from '../services/adminToken';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'Home',
      component: () => import('../views/HomeView.vue'),
    },
    {
      path: '/blog',
      name: 'BlogList',
      component: () => import('../views/blog/BlogListView.vue'),
    },
    {
      path: '/blog/:slug',
      name: 'BlogDetail',
      component: () => import('../views/blog/BlogDetailView.vue'),
      props: true,
    },
    {
      path: '/timeline',
      name: 'Timeline',
      component: () => import('../views/TimelineView.vue'),
    },
    {
      path: '/admin-guanli/login',
      name: 'AdminLogin',
      component: () => import('../views/admin/AdminLoginView.vue'),
      meta: { layout: 'blank' },
    },
    {
      path: '/admin-guanli',
      name: 'AdminDashboard',
      component: () => import('../views/admin/AdminDashboardView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/admin-guanli/blog/new',
      name: 'AdminBlogNew',
      component: () => import('../views/admin/AdminBlogEditorView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/admin-guanli/blog/:slug/edit',
      name: 'AdminBlogEdit',
      component: () => import('../views/admin/AdminBlogEditorView.vue'),
      meta: { requiresAuth: true },
      props: true,
    },
    {
      path: '/admin-guanli/analytics',
      name: 'AdminAnalytics',
      component: () => import('../views/admin/AdminAnalyticsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'NotFound',
      component: () => import('../views/NotFoundView.vue'),
    },
  ],
  scrollBehavior() {
    return { top: 0, behavior: 'smooth' };
  },
});

router.beforeEach((to) => {
  if (to.meta.requiresAuth) {
    const token = getAdminToken();
    if (!token) {
      return { name: 'AdminLogin', query: { redirect: to.fullPath } };
    }
  }
});

export default router;
