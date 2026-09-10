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

interface CoverViewTransition {
  finished: Promise<unknown>;
  skipTransition?: () => void;
}

interface ActiveCoverTransition {
  targetRoute: string;
  coverEl: HTMLElement;
  previousTransitionName: string;
  transition: CoverViewTransition | null;
  navigationStarted: boolean;
}

let activeCoverTransition: ActiveCoverTransition | null = null;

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

function setCoverTransitionState() {
  document.documentElement.setAttribute('data-route-transition', 'cover');
  document.documentElement.setAttribute('data-route-direction', 'forward');
  isVtActive.value = true;
}

function clearCoverRouteAttributes() {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  if (html.getAttribute('data-route-transition') !== 'cover') return;
  html.removeAttribute('data-route-transition');
  html.removeAttribute('data-route-direction');
  html.removeAttribute('data-route-updating');
}

function finishCoverSession(session: ActiveCoverTransition) {
  session.coverEl.style.viewTransitionName = session.previousTransitionName;
  if (activeCoverTransition !== session) return;
  activeCoverTransition = null;
  clearCoverRouteAttributes();
  isCoverTransitionActive.value = false;
  isVtActive.value = false;
}

export function getActiveCoverTransitionTarget(): string | null {
  return activeCoverTransition?.targetRoute ?? null;
}

export function cancelCoverTransition() {
  const session = activeCoverTransition;
  activeCoverTransition = null;
  if (session) {
    session.coverEl.style.viewTransitionName = session.previousTransitionName;
    try {
      session.transition?.skipTransition?.();
    } catch {
      // A browser may reject skipTransition after the transition has already finished.
    }
  }
  clearCoverRouteAttributes();
  isCoverTransitionActive.value = false;
  isVtActive.value = false;
}

export function useViewTransition(router: Router) {
  /**
   * 页面跳转。目标与当前完全一致时不再 push（重复导航会被 vue-router 判为
   * redundant），改为平滑回顶——这是点击"当前所在的那个导航项"时的通用预期。
   */
  function navigateWithTransition(to: RouteLocationRaw) {
    if (router.resolve(to).fullPath === router.currentRoute.value.fullPath) {
      scrollToTopUnlessReduced();
      return;
    }
    cancelCoverTransition();
    void router.push(to);
  }

  /**
   * 语义化返回：历史栈里有上一条站内记录就真正 back()，
   * 直接打开详情页（无历史）时降级为 push 到兜底路由。
   *
   * 之前一律 push：浏览器的前进键从此形同虚设，返回后按"前进"回不到刚看的文章。
   */
  function goBackOrPush(fallback: RouteLocationRaw) {
    cancelCoverTransition();
    const state = typeof window === 'undefined'
      ? null
      : (window.history.state as { back?: string | null } | null);
    if (state?.back) {
      router.back();
      return;
    }
    void router.push(fallback);
  }

  function scrollToTopUnlessReduced() {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  }

  /**
   * 启动封面形变转场
   *
   * @param slug  文章 slug，用于路由跳转
   * @param coverEl 卡片封面 DOM 元素（null 时降级为普通跳转）
   */
  function startCoverTransition(slug: string, coverEl: HTMLElement | null) {
    const target = { name: 'BlogDetail', params: { slug } } as const;
    const targetRoute = router.resolve(target).fullPath;

    if (activeCoverTransition) {
      cancelCoverTransition();
      void router.push(target);
      return;
    }
    if (!coverEl || !isSupported() || isVtActive.value) {
      cancelCoverTransition();
      void router.push(target);
      return;
    }

    // 在源元素上设置过渡名称（浏览器截取旧快照前）
    const previousTransitionName = coverEl.style.viewTransitionName;
    coverEl.style.viewTransitionName = VT_COVER_NAME;
    isCoverTransitionActive.value = true;
    setCoverTransitionState();
    const session: ActiveCoverTransition = {
      targetRoute,
      coverEl,
      previousTransitionName,
      transition: null,
      navigationStarted: false,
    };
    activeCoverTransition = session;

    try {
      const transition = document.startViewTransition(async () => {
        if (activeCoverTransition !== session) return;
        document.documentElement.setAttribute('data-route-updating', '');
        // 旧快照已经完成采集；立即归还源元素名称，避免 Vue 离场节点与新头图重名。
        coverEl.style.viewTransitionName = previousTransitionName;
        session.navigationStarted = true;
        await router.push(target);
        if (activeCoverTransition !== session) return;
        await nextTick();
      });
      session.transition = transition;

      // 源元素通常会随旧组件销毁；若转场被浏览器跳过，也统一复位共享状态。
      void transition.finished.then(
        () => finishCoverSession(session),
        () => finishCoverSession(session),
      );
    } catch {
      const shouldNavigate = !session.navigationStarted;
      finishCoverSession(session);
      if (shouldNavigate) void router.push(target);
    }
  }

  return {
    navigateWithTransition,
    goBackOrPush,
    startCoverTransition,
    isCoverTransitionActive,
    isVtActive,
  };
}

export { isCoverTransitionActive, isVtActive };
