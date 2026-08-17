import { onUnmounted, watch } from 'vue';
import type {
  RouteLocationNormalized,
  RouteLocationNormalizedLoaded,
  Router,
} from 'vue-router';
import { useSceneStore } from '../stores/scene';
import {
  createSceneTransitionController,
  type SceneAttributePort,
  type SceneTransitionControllerRoute,
} from '../utils/sceneTransition';
import { resolveSceneMode } from '../utils/sceneMode';
import { useMotionLifecycle } from './useMotionLifecycle';
import {
  cancelCoverTransition,
  getActiveCoverTransitionTarget,
} from './useViewTransition';

const registeredRouters = new WeakSet<Router>();

function toControllerRoute(
  route: RouteLocationNormalized | RouteLocationNormalizedLoaded,
  initial = false,
): SceneTransitionControllerRoute {
  return {
    key: route,
    path: route.path,
    fullPath: route.fullPath,
    sceneMode: resolveSceneMode({ path: route.path, meta: route.meta }),
    initial,
  };
}

function createDocumentAttributePort(): SceneAttributePort {
  return {
    get(name) {
      if (typeof document === 'undefined') return null;
      return document.documentElement.getAttribute(name);
    },
    set(name, value) {
      if (typeof document !== 'undefined') document.documentElement.setAttribute(name, value);
    },
    remove(name) {
      if (typeof document !== 'undefined') document.documentElement.removeAttribute(name);
    },
  };
}

/**
 * Registers the single navigation clock owned by the persistent SceneShell.
 * The tested controller owns milestones and cleanup; this composable only
 * adapts Vue Router, Pinia, browser motion signals, and document attributes.
 */
export function useSceneTransition(router: Router) {
  if (registeredRouters.has(router)) return { stop: () => undefined };
  registeredRouters.add(router);

  const sceneStore = useSceneStore();
  const motion = useMotionLifecycle();
  const controller = createSceneTransitionController({
    store: sceneStore,
    attributes: createDocumentAttributePort(),
    scheduler: {
      now: () => (typeof performance === 'undefined' ? Date.now() : performance.now()),
      setTimeout: (callback, delayMs) => globalThis.setTimeout(callback, delayMs),
      clearTimeout: timer => globalThis.clearTimeout(timer),
    },
    getCoverTransitionTarget: getActiveCoverTransitionTarget,
    cancelCoverTransition,
  });
  let stopped = false;

  try {
    motion.start();
  } catch {
    // Partial browser APIs fall back to the controller's immediate defaults.
  }

  const stopEnvironmentWatch = watch(
    [motion.reducedMotion, motion.documentVisible],
    ([reducedMotion, documentVisible]) => {
      controller.setEnvironment(reducedMotion, documentVisible);
    },
    { immediate: true },
  );

  // Auth and per-route guards run first; lazy components are ready before the
  // coordinator starts the exact 0-620ms exchange clock.
  const removeGuard = router.beforeResolve((to, from) => controller.guard(
    toControllerRoute(to),
    toControllerRoute(from, from.matched.length === 0),
  ));
  const removeAfterEach = router.afterEach((to, _from, failure) => {
    if (failure && getActiveCoverTransitionTarget()) cancelCoverTransition();
    controller.afterEach(toControllerRoute(to), failure);
  });
  const removeErrorHandler = router.onError((_error, to) => {
    if (getActiveCoverTransitionTarget()) cancelCoverTransition();
    controller.onError(toControllerRoute(to));
  });

  if (router.currentRoute.value.matched.length > 0) {
    controller.normalize(toControllerRoute(router.currentRoute.value));
  } else {
    void router.isReady().then(() => {
      if (!stopped) controller.normalize(toControllerRoute(router.currentRoute.value));
    });
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    removeGuard();
    removeAfterEach();
    removeErrorHandler();
    stopEnvironmentWatch();
    motion.stop();
    controller.stop();
    registeredRouters.delete(router);
  }

  onUnmounted(stop);
  return { stop };
}
