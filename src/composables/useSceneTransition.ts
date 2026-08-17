import { nextTick, onUnmounted, watch } from 'vue';
import type {
  RouteLocationNormalized,
  RouteLocationNormalizedLoaded,
  Router,
} from 'vue-router';
import { useSceneStore } from '../stores/scene';
import type { SceneMode } from '../types/models';
import {
  classifyTransitionRequest,
  isActiveTransitionGeneration,
  resolveRouteTransitionDirection,
  resolveSceneTransitionPlan,
  type RouteTransitionDirection,
  type SceneTransitionPlan,
} from '../utils/sceneTransition';
import { resolveSceneMode } from '../utils/sceneMode';
import { useMotionLifecycle } from './useMotionLifecycle';

type GuardResult = boolean | Promise<boolean>;
type TimerHandle = ReturnType<typeof globalThis.setTimeout>;

interface PendingGuard {
  resolve: (result: boolean) => void;
}

interface ActiveSceneTransition {
  generation: number;
  fromMode: SceneMode;
  toMode: SceneMode;
  targetRoute: string;
  direction: RouteTransitionDirection;
  plan: SceneTransitionPlan;
  startedAt: number;
  swapped: boolean;
  updating: boolean;
  pendingGuard: PendingGuard | null;
  timers: Set<TimerHandle>;
}

const registeredRouters = new WeakSet<Router>();

function now(): number {
  return typeof performance === 'undefined' ? Date.now() : performance.now();
}

function sceneModeForRoute(route: RouteLocationNormalized | RouteLocationNormalizedLoaded): SceneMode {
  return resolveSceneMode({ path: route.path, meta: route.meta });
}

/**
 * Owns the single route-swap clock for the persistent scene shell.
 *
 * The coordinator is intentionally registered from App.vue so it survives
 * RouterView replacement while still being disposed with the application.
 */
export function useSceneTransition(router: Router) {
  if (registeredRouters.has(router)) {
    return { stop: () => undefined };
  }
  registeredRouters.add(router);

  const sceneStore = useSceneStore();
  const motion = useMotionLifecycle();
  const routeGenerations = new WeakMap<object, number>();
  let active: ActiveSceneTransition | null = null;
  let disposed = false;

  function clearRunTimers(run: ActiveSceneTransition) {
    run.timers.forEach(timer => globalThis.clearTimeout(timer));
    run.timers.clear();
  }

  function scheduleAt(
    run: ActiveSceneTransition,
    offsetMs: number,
    callback: () => void,
  ) {
    const delay = Math.max(0, run.startedAt + offsetMs - now());
    const timer = globalThis.setTimeout(() => {
      run.timers.delete(timer);
      if (!disposed && isActiveTransitionGeneration(active, run.generation)) {
        callback();
      }
    }, delay);
    run.timers.add(timer);
  }

  function effectiveDocumentMode(): SceneMode {
    if (!active) return sceneStore.mode;
    if (sceneStore.transitionPhase === 'exiting') return active.fromMode;
    return active.toMode;
  }

  function syncDocumentAttributes() {
    if (typeof document === 'undefined') return;

    const html = document.documentElement;
    const viewTransitionOwnsRouteAttributes = html.hasAttribute('data-route-transition');
    html.setAttribute('data-scene-mode', effectiveDocumentMode());
    html.setAttribute('data-scene-phase', sceneStore.transitionPhase);

    if (!active) {
      html.removeAttribute('data-scene-transition');
      if (!viewTransitionOwnsRouteAttributes) {
        html.removeAttribute('data-route-direction');
        html.removeAttribute('data-route-updating');
      }
      return;
    }

    html.setAttribute('data-scene-transition', active.plan.kind);
    if (!viewTransitionOwnsRouteAttributes) {
      html.setAttribute('data-route-direction', active.direction);
      html.toggleAttribute('data-route-updating', active.updating);
    }
  }

  function setPhase(
    run: ActiveSceneTransition,
    phase: 'swapping' | 'entering' | 'settling',
  ): boolean {
    const changed = sceneStore.setTransitionPhase(phase, run.generation);
    if (changed) syncDocumentAttributes();
    return changed;
  }

  function completeRun(run: ActiveSceneTransition) {
    if (!isActiveTransitionGeneration(active, run.generation)) return;
    clearRunTimers(run);
    if (!sceneStore.completeTransition(run.generation)) return;
    active = null;
    syncDocumentAttributes();
  }

  function cancelRun(generation: number) {
    const run = active;
    const cancelled = sceneStore.cancelTransition(generation);
    if (!run || run.generation !== generation || !cancelled) return;

    clearRunTimers(run);
    run.pendingGuard?.resolve(false);
    run.pendingGuard = null;
    active = null;
    syncDocumentAttributes();
  }

  function commitActiveRunForRestart() {
    const run = active;
    if (!run) return;
    clearRunTimers(run);
    run.pendingGuard?.resolve(false);
    run.pendingGuard = null;

    if (run.swapped) {
      sceneStore.completeTransition(run.generation);
    } else {
      sceneStore.cancelTransition(run.generation);
    }
    active = null;
    syncDocumentAttributes();
  }

  function releaseGuardAtSwap(run: ActiveSceneTransition) {
    if (!isActiveTransitionGeneration(active, run.generation)) return;
    run.swapped = true;
    run.updating = true;
    setPhase(run, 'swapping');
    const pendingGuard = run.pendingGuard;
    run.pendingGuard = null;
    pendingGuard?.resolve(true);
  }

  function waitForSwap(run: ActiveSceneTransition): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      run.pendingGuard = { resolve };
      scheduleAt(run, run.plan.swapAtMs, () => releaseGuardAtSwap(run));
    });
  }

  function createRun(
    to: RouteLocationNormalized,
    from: RouteLocationNormalizedLoaded,
    startedAt = now(),
  ): ActiveSceneTransition {
    const fromMode = sceneModeForRoute(from);
    const toMode = sceneModeForRoute(to);
    const generation = sceneStore.beginTransition(toMode, to.fullPath);
    const plan = resolveSceneTransitionPlan({
      fromMode,
      toMode,
      reducedMotion: sceneStore.reducedMotion,
      documentVisible: sceneStore.documentVisible,
      initial: from.matched.length === 0,
    });

    return {
      generation,
      fromMode,
      toMode,
      targetRoute: to.fullPath,
      direction: resolveRouteTransitionDirection(from.path, to.path),
      plan,
      startedAt,
      swapped: false,
      updating: false,
      pendingGuard: null,
      timers: new Set(),
    };
  }

  function beginGuardedTransition(
    to: RouteLocationNormalized,
    from: RouteLocationNormalizedLoaded,
    startedAt?: number,
  ): GuardResult {
    const run = createRun(to, from, startedAt);
    active = run;
    routeGenerations.set(to, run.generation);
    syncDocumentAttributes();

    if (run.plan.immediate) {
      releaseGuardAtSwap(run);
      return true;
    }
    return waitForSwap(run);
  }

  function replacePendingTransition(
    to: RouteLocationNormalized,
    from: RouteLocationNormalizedLoaded,
  ): GuardResult {
    const previousRun = active;
    if (!previousRun) return beginGuardedTransition(to, from);

    clearRunTimers(previousRun);
    previousRun.pendingGuard?.resolve(false);
    previousRun.pendingGuard = null;

    // beginTransition invalidates all previous callbacks while the original
    // start timestamp preserves the already-running exit animation.
    return beginGuardedTransition(to, from, previousRun.startedAt);
  }

  function sceneGuard(
    to: RouteLocationNormalized,
    from: RouteLocationNormalizedLoaded,
  ): GuardResult {
    const decision = classifyTransitionRequest(active, to.fullPath);
    if (decision === 'duplicate') {
      // Keep the original clock but let the most recent router attempt own the
      // eventual commit; otherwise Vue Router would cancel both overlapping
      // attempts when the newer duplicate aborts.
      if (!active?.swapped) return replacePendingTransition(to, from);
      return false;
    }
    if (decision === 'replace') return replacePendingTransition(to, from);
    if (decision === 'restart') commitActiveRunForRestart();
    return beginGuardedTransition(to, from);
  }

  function finishSuccessfulNavigation(to: RouteLocationNormalizedLoaded) {
    const generation = routeGenerations.get(to);
    const run = active;
    if (generation === undefined || !run || run.generation !== generation) return;

    run.updating = false;
    if (run.plan.immediate) {
      completeRun(run);
      return;
    }

    setPhase(run, 'entering');
    void nextTick().then(() => {
      if (!disposed && isActiveTransitionGeneration(active, generation)) {
        run.updating = false;
        syncDocumentAttributes();
      }
    });

    if (run.plan.settleAtMs !== null) {
      scheduleAt(run, run.plan.settleAtMs, () => setPhase(run, 'settling'));
    }
    scheduleAt(run, run.plan.totalMs, () => completeRun(run));
  }

  function finishFailedNavigation(to: RouteLocationNormalized | RouteLocationNormalizedLoaded) {
    const generation = routeGenerations.get(to);
    if (generation === undefined) return;

    // Calling the action for stale failures is deliberate: the store is the
    // final generation gate and refuses to disturb a newer transition.
    cancelRun(generation);
  }

  function normalizeCurrentRoute(route: RouteLocationNormalizedLoaded) {
    if (active || disposed) return;
    const mode = sceneModeForRoute(route);
    if (sceneStore.mode !== mode || sceneStore.transitionPhase !== 'idle') {
      const generation = sceneStore.beginTransition(mode, route.fullPath);
      sceneStore.setTransitionPhase('swapping', generation);
      sceneStore.completeTransition(generation);
    }
    syncDocumentAttributes();
  }

  function finishImmediatelyForEnvironment() {
    const run = active;
    if (!run) return;
    clearRunTimers(run);
    run.plan = resolveSceneTransitionPlan({
      fromMode: run.fromMode,
      toMode: run.toMode,
      reducedMotion: sceneStore.reducedMotion,
      documentVisible: sceneStore.documentVisible,
    });

    if (run.swapped) {
      completeRun(run);
      return;
    }
    releaseGuardAtSwap(run);
  }

  try {
    motion.start();
  } catch {
    // The coordinator remains usable with immediate defaults if a browser
    // exposes only a partial matchMedia implementation.
  }

  const stopEnvironmentWatch = watch(
    [motion.reducedMotion, motion.documentVisible],
    ([reducedMotion, documentVisible]) => {
      sceneStore.setReducedMotion(reducedMotion);
      sceneStore.setDocumentVisible(documentVisible);
      if (reducedMotion || !documentVisible) finishImmediatelyForEnvironment();
    },
    { immediate: true },
  );

  // beforeResolve ensures lazy route components are ready before the exact
  // exchange clock begins, while the existing auth guard still runs first.
  const removeGuard = router.beforeResolve(sceneGuard);
  const removeAfterEach = router.afterEach((to, _from, failure) => {
    if (failure) {
      finishFailedNavigation(to);
      return;
    }
    finishSuccessfulNavigation(to);
  });
  const removeErrorHandler = router.onError((_error, to) => {
    finishFailedNavigation(to);
  });

  if (router.currentRoute.value.matched.length > 0) {
    normalizeCurrentRoute(router.currentRoute.value);
  } else {
    void router.isReady().then(() => normalizeCurrentRoute(router.currentRoute.value));
  }

  function stop() {
    if (disposed) return;
    disposed = true;
    removeGuard();
    removeAfterEach();
    removeErrorHandler();
    stopEnvironmentWatch();
    motion.stop();

    const run = active;
    if (run) {
      clearRunTimers(run);
      run.pendingGuard?.resolve(false);
      run.pendingGuard = null;
      sceneStore.cancelTransition(run.generation);
      active = null;
    }

    if (typeof document !== 'undefined') {
      const html = document.documentElement;
      html.removeAttribute('data-scene-mode');
      html.removeAttribute('data-scene-phase');
      html.removeAttribute('data-scene-transition');
      if (!html.hasAttribute('data-route-transition')) {
        html.removeAttribute('data-route-direction');
        html.removeAttribute('data-route-updating');
      }
    }
    registeredRouters.delete(router);
  }

  onUnmounted(stop);
  return { stop };
}
