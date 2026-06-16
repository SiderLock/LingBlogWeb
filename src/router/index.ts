import { createRouter, createWebHistory } from 'vue-router';
import { getAdminToken } from '../services/adminToken';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'Home',
      component: () => import('../views/HomeView.vue'),
      meta: { tab: 'home' },
    },
    {
      path: '/blog',
      name: 'Blog',
      component: () => import('../views/blog/BlogListView.vue'),
      meta: { tab: 'blog' },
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
      meta: { tab: 'timeline' },
    },
    {
      path: '/admin/login',
      name: 'AdminLogin',
      component: () => import('../views/admin/AdminLoginView.vue'),
      meta: { layout: 'blank' },
    },
    {
      path: '/admin',
      name: 'AdminDashboard',
      component: () => import('../views/admin/AdminDashboardView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/admin/analytics',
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
