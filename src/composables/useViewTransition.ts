import { ref, nextTick } from 'vue';
import type { RouteLocationRaw, Router } from 'vue-router';

/**
 * View Transitions API 组合式函数
 *
 * 用于博客封面 -> 详情页头图的跨路由形变动画。
 * 采用单例命名策略：同一时刻只有一个元素携带 view-transition-name，
 * 避免重名导致转场被跳过。
 *
 * 三层优雅降级：
 * 1. 浏览器不支持 startViewTransition -> 直接 router.push
 * 2. 用户偏好减弱动效 -> 直接 router.push
 * 3. 文档不可见（后台标签页）-> 直接 router.push
 */

// 固定的过渡名称 —— 单例模式确保不会重名
const VT_COVER_NAME = 'blog-cover';

// 模块级共享状态 —— 跨组件读写
const isCoverTransitionActive = ref(false);
const isVtActive = ref(false);

type RouteTransitionDirection = 'forward' | 'back' | 'neutral';

function routeDepth(path: string): number {
  if (path === '/') return 0;
  if (path === '/blog' || path === '/timeline') return 1;
  if (path.startsWith('/blog/')) return 2;
  return path.split('/').filter(Boolean).length;
}

function resolveDirection(router: Router, to: RouteLocationRaw): RouteTransitionDirection {
  const fromPath = router.currentRoute.value.path;
  const toPath = router.resolve(to).path;
  const fromDepth = routeDepth(fromPath);
  const toDepth = routeDepth(toPath);

  if (toDepth > fromDepth) return 'forward';
  if (toDepth < fromDepth) return 'back';
  return 'neutral';
}

/** 检测浏览器是否支持 View Transitions API 且用户未禁用动效 */
function isSupported(): boolean {
  return (
    typeof document !== 'undefined' &&
    'startViewTransition' in document &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    !document.hidden &&
    !document.documentElement.hasAttribute('data-theme-transition')
  );
}

function setRouteTransitionState(
  kind: 'page' | 'cover',
  direction: RouteTransitionDirection,
) {
  document.documentElement.setAttribute('data-route-transition', kind);
  document.documentElement.setAttribute('data-route-direction', direction);
  isVtActive.value = true;
}

function clearRouteTransitionState() {
  document.documentElement.removeAttribute('data-route-transition');
  document.documentElement.removeAttribute('data-route-direction');
  document.documentElement.removeAttribute('data-route-updating');
  isCoverTransitionActive.value = false;
  isVtActive.value = false;
}

export function useViewTransition(router: Router) {
  /** 普通页面跳转：使用浏览器快照实现连续的淡出/抬升衔接。 */
  function navigateWithTransition(to: RouteLocationRaw) {
    if (router.resolve(to).fullPath === router.currentRoute.value.fullPath) return;

    if (!isSupported() || isVtActive.value) {
      void router.push(to);
      return;
    }

    setRouteTransitionState('page', resolveDirection(router, to));
    try {
      const transition = document.startViewTransition(async () => {
        document.documentElement.setAttribute('data-route-updating', '');
        await router.push(to);
        await nextTick();
      });

      void transition.finished.then(clearRouteTransitionState, clearRouteTransitionState);
    } catch {
      clearRouteTransitionState();
      void router.push(to);
    }
  }

  /**
   * 启动封面形变转场
   *
   * @param slug  文章 slug，用于路由跳转
   * @param coverEl 卡片封面 DOM 元素（null 时降级为普通跳转）
   */
  function startCoverTransition(slug: string, coverEl: HTMLElement | null) {
    if (!coverEl || !isSupported() || isVtActive.value) {
      void router.push({ name: 'BlogDetail', params: { slug } });
      return;
    }

    // 在源元素上设置过渡名称（浏览器截取旧快照前）
    const previousTransitionName = coverEl.style.viewTransitionName;
    coverEl.style.viewTransitionName = VT_COVER_NAME;
    isCoverTransitionActive.value = true;
    setRouteTransitionState('cover', 'forward');

    const finish = () => {
      coverEl.style.viewTransitionName = previousTransitionName;
      clearRouteTransitionState();
    };

    try {
      const transition = document.startViewTransition(async () => {
        document.documentElement.setAttribute('data-route-updating', '');
        // 旧快照已经完成采集；立即归还源元素名称，避免 Vue 离场节点与新头图重名。
        coverEl.style.viewTransitionName = previousTransitionName;
        await router.push({ name: 'BlogDetail', params: { slug } });
        await nextTick();
      });

      // 源元素通常会随旧组件销毁；若转场被浏览器跳过，也统一复位共享状态。
      void transition.finished.then(finish, finish);
    } catch {
      finish();
      void router.push({ name: 'BlogDetail', params: { slug } });
    }
  }

  return { navigateWithTransition, startCoverTransition, isCoverTransitionActive, isVtActive };
}

export { isCoverTransitionActive, isVtActive };
