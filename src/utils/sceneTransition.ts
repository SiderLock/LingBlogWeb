import type { SceneMode, SceneTransitionPhase } from '../types/models';

export type SceneTransitionKind =
  | 'immediate'
  | 'home-public'
  | 'public-public'
  | 'admin-internal';

export type SceneTransitionRequestDecision = 'start' | 'duplicate' | 'replace' | 'restart';

export interface SceneTransitionPlanInput {
  fromMode: SceneMode;
  toMode: SceneMode;
  reducedMotion?: boolean;
  documentVisible?: boolean;
  initial?: boolean;
  coverTransition?: boolean;
}

export interface SceneTransitionPlan {
  kind: SceneTransitionKind;
  immediate: boolean;
  decorativeString: boolean;
  pluckEndMs: number | null;
  retractStartMs: number | null;
  glassStartMs: number | null;
  swapAtMs: number;
  glassEndMs: number | null;
  settleAtMs: number | null;
  totalMs: number;
}

export interface ActiveTransitionGeneration {
  generation: number;
  targetRoute: string;
  swapped: boolean;
}

const IMMEDIATE_PLAN: SceneTransitionPlan = {
  kind: 'immediate',
  immediate: true,
  decorativeString: false,
  pluckEndMs: null,
  retractStartMs: null,
  glassStartMs: null,
  swapAtMs: 0,
  glassEndMs: null,
  settleAtMs: null,
  totalMs: 0,
};

const HOME_PUBLIC_PLAN: SceneTransitionPlan = {
  kind: 'home-public',
  immediate: false,
  decorativeString: true,
  pluckEndMs: 100,
  retractStartMs: 100,
  glassStartMs: 180,
  swapAtMs: 360,
  glassEndMs: 520,
  settleAtMs: 520,
  totalMs: 620,
};

const PUBLIC_PUBLIC_PLAN: SceneTransitionPlan = {
  kind: 'public-public',
  immediate: false,
  decorativeString: false,
  pluckEndMs: null,
  retractStartMs: null,
  glassStartMs: null,
  swapAtMs: 110,
  glassEndMs: null,
  settleAtMs: null,
  totalMs: 340,
};

const ADMIN_INTERNAL_PLAN: SceneTransitionPlan = {
  kind: 'admin-internal',
  immediate: false,
  decorativeString: false,
  pluckEndMs: null,
  retractStartMs: null,
  glassStartMs: null,
  swapAtMs: 60,
  glassEndMs: null,
  settleAtMs: null,
  totalMs: 120,
};

function isHomePublicPair(fromMode: SceneMode, toMode: SceneMode): boolean {
  return (
    (fromMode === 'home' && toMode === 'public')
    || (fromMode === 'public' && toMode === 'home')
  );
}

export function resolveSceneTransitionPlan(input: SceneTransitionPlanInput): SceneTransitionPlan {
  const {
    fromMode,
    toMode,
    reducedMotion = false,
    documentVisible = true,
    initial = false,
    coverTransition = false,
  } = input;

  if (
    coverTransition
    || initial
    || reducedMotion
    || !documentVisible
    || fromMode === 'auth'
    || toMode === 'auth'
  ) {
    return IMMEDIATE_PLAN;
  }

  if (isHomePublicPair(fromMode, toMode)) {
    return HOME_PUBLIC_PLAN;
  }
  if (fromMode === 'public' && toMode === 'public') {
    return PUBLIC_PUBLIC_PLAN;
  }
  if (fromMode === 'admin' && toMode === 'admin') {
    return ADMIN_INTERNAL_PLAN;
  }

  return IMMEDIATE_PLAN;
}

export function classifyTransitionRequest(
  active: ActiveTransitionGeneration | null,
  targetRoute: string,
): SceneTransitionRequestDecision {
  if (!active) return 'start';
  if (active.targetRoute === targetRoute) return 'duplicate';
  return active.swapped ? 'restart' : 'replace';
}

export function isActiveTransitionGeneration(
  active: ActiveTransitionGeneration | null,
  generation: number,
): boolean {
  return active?.generation === generation;
}

export function cancelTransitionGeneration<T extends ActiveTransitionGeneration>(
  active: T | null,
  generation: number,
): T | null {
  return isActiveTransitionGeneration(active, generation) ? null : active;
}

export type RouteTransitionDirection = 'forward' | 'back' | 'neutral';

function routeDepth(path: string): number {
  if (path === '/') return 0;
  if (path === '/blog' || path === '/timeline') return 1;
  if (path.startsWith('/blog/')) return 2;
  return path.split('/').filter(Boolean).length;
}

export function resolveRouteTransitionDirection(
  fromPath: string,
  toPath: string,
): RouteTransitionDirection {
  const fromDepth = routeDepth(fromPath);
  const toDepth = routeDepth(toPath);

  if (toDepth > fromDepth) return 'forward';
  if (toDepth < fromDepth) return 'back';
  return 'neutral';
}

export interface SceneTransitionControllerRoute {
  key: object;
  path: string;
  fullPath: string;
  sceneMode: SceneMode;
  initial?: boolean;
}

export interface SceneTransitionStorePort {
  mode: SceneMode;
  transitionPhase: SceneTransitionPhase;
  reducedMotion: boolean;
  documentVisible: boolean;
  beginTransition(toMode: SceneMode, targetRoute: string): number;
  setTransitionPhase(
    phase: Exclude<SceneTransitionPhase, 'idle'>,
    generation: number,
  ): boolean;
  completeTransition(generation: number): boolean;
  cancelTransition(generation: number): boolean;
  setReducedMotion(reducedMotion: boolean): void;
  setDocumentVisible(documentVisible: boolean): void;
}

export interface SceneAttributePort {
  get(name: string): string | null;
  set(name: string, value: string): void;
  remove(name: string): void;
}

export interface SceneTransitionScheduler<TTimer = unknown> {
  now(): number;
  setTimeout(callback: () => void, delayMs: number): TTimer;
  clearTimeout(timer: TTimer): void;
}

export interface SceneTransitionControllerOptions<TTimer> {
  store: SceneTransitionStorePort;
  attributes: SceneAttributePort;
  scheduler: SceneTransitionScheduler<TTimer>;
  getCoverTransitionTarget?: () => string | null;
  cancelCoverTransition?: () => void;
}

interface PendingSceneGuard {
  resolve: (result: boolean) => void;
}

type SceneStringStage = 'pluck' | 'retracting' | 'retracted';
type SceneGlassStage = 'merging' | 'settled';

interface ControllerRun<TTimer> extends ActiveTransitionGeneration {
  fromMode: SceneMode;
  toMode: SceneMode;
  direction: RouteTransitionDirection;
  plan: SceneTransitionPlan;
  startedAt: number;
  updating: boolean;
  stringStage: SceneStringStage | null;
  glassStage: SceneGlassStage | null;
  settling: boolean;
  pendingGuard: PendingSceneGuard | null;
  timers: Set<TTimer>;
}

export interface SceneTransitionController {
  guard(
    to: SceneTransitionControllerRoute,
    from: SceneTransitionControllerRoute,
  ): boolean | Promise<boolean>;
  afterEach(to: SceneTransitionControllerRoute, failure?: unknown): void;
  onError(to: SceneTransitionControllerRoute): void;
  normalize(route: SceneTransitionControllerRoute): void;
  setEnvironment(reducedMotion: boolean, documentVisible: boolean): void;
  stop(): void;
}

const SCENE_DECORATION_ATTRIBUTES = [
  'data-scene-string',
  'data-scene-glass',
  'data-scene-settle',
] as const;

export function createSceneTransitionController<TTimer>(
  options: SceneTransitionControllerOptions<TTimer>,
): SceneTransitionController {
  const {
    store,
    attributes,
    scheduler,
    getCoverTransitionTarget = () => null,
    cancelCoverTransition = () => undefined,
  } = options;
  const routeGenerations = new WeakMap<object, number>();
  let active: ControllerRun<TTimer> | null = null;
  let stopped = false;

  function clearRunTimers(run: ControllerRun<TTimer>) {
    run.timers.forEach(timer => scheduler.clearTimeout(timer));
    run.timers.clear();
  }

  function scheduleAt(run: ControllerRun<TTimer>, offsetMs: number, callback: () => void) {
    const delay = Math.max(0, run.startedAt + offsetMs - scheduler.now());
    const timer = scheduler.setTimeout(() => {
      run.timers.delete(timer);
      if (!stopped && isActiveTransitionGeneration(active, run.generation)) callback();
    }, delay);
    run.timers.add(timer);
  }

  function scheduleFutureMilestone(
    run: ControllerRun<TTimer>,
    offsetMs: number,
    callback: () => void,
  ) {
    if (scheduler.now() < run.startedAt + offsetMs) scheduleAt(run, offsetMs, callback);
  }

  function coverOwnsRouteAttributes(): boolean {
    return attributes.get('data-route-transition') === 'cover';
  }

  function clearDecorationAttributes() {
    SCENE_DECORATION_ATTRIBUTES.forEach(name => attributes.remove(name));
  }

  function setOptionalAttribute(name: string, value: string | null) {
    if (value === null) {
      attributes.remove(name);
    } else {
      attributes.set(name, value);
    }
  }

  function effectiveMode(): SceneMode {
    if (!active) return store.mode;
    return store.transitionPhase === 'exiting' ? active.fromMode : active.toMode;
  }

  function syncAttributes() {
    attributes.set('data-scene-mode', effectiveMode());
    attributes.set('data-scene-phase', store.transitionPhase);

    if (!active) {
      attributes.remove('data-scene-transition');
      clearDecorationAttributes();
      if (!coverOwnsRouteAttributes()) {
        attributes.remove('data-route-direction');
        attributes.remove('data-route-updating');
      }
      return;
    }

    attributes.set('data-scene-transition', active.plan.kind);
    setOptionalAttribute('data-scene-string', active.stringStage);
    setOptionalAttribute('data-scene-glass', active.glassStage);
    setOptionalAttribute('data-scene-settle', active.settling ? 'active' : null);

    if (!coverOwnsRouteAttributes()) {
      attributes.set('data-route-direction', active.direction);
      setOptionalAttribute('data-route-updating', active.updating ? '' : null);
    }
  }

  function setPhase(
    run: ControllerRun<TTimer>,
    phase: Exclude<SceneTransitionPhase, 'idle' | 'exiting'>,
  ) {
    if (store.setTransitionPhase(phase, run.generation)) syncAttributes();
  }

  function initializeDecoration(run: ControllerRun<TTimer>) {
    if (run.plan.kind !== 'home-public') return;
    const elapsed = Math.max(0, scheduler.now() - run.startedAt);
    run.stringStage = elapsed < 100 ? 'pluck' : elapsed < 360 ? 'retracting' : 'retracted';
    if (elapsed >= 520) {
      run.glassStage = 'settled';
      run.settling = true;
    } else if (elapsed >= 180) {
      run.glassStage = 'merging';
    }
  }

  function scheduleExitDecoration(run: ControllerRun<TTimer>) {
    if (run.plan.kind !== 'home-public') return;
    scheduleFutureMilestone(run, 100, () => {
      run.stringStage = 'retracting';
      syncAttributes();
    });
    scheduleFutureMilestone(run, 180, () => {
      run.glassStage = 'merging';
      syncAttributes();
    });
  }

  function completeRun(run: ControllerRun<TTimer>) {
    if (!isActiveTransitionGeneration(active, run.generation)) return;
    clearRunTimers(run);
    if (!store.completeTransition(run.generation)) return;
    active = null;
    syncAttributes();
  }

  function cancelRun(generation: number) {
    const run = active;
    const cancelled = store.cancelTransition(generation);
    if (!run || run.generation !== generation || !cancelled) return;
    clearRunTimers(run);
    run.pendingGuard?.resolve(false);
    run.pendingGuard = null;
    if (getCoverTransitionTarget() === run.targetRoute) cancelCoverTransition();
    active = null;
    syncAttributes();
  }

  function finishRunForRestart() {
    const run = active;
    if (!run) return;
    clearRunTimers(run);
    run.pendingGuard?.resolve(false);
    run.pendingGuard = null;
    if (run.swapped) {
      store.completeTransition(run.generation);
    } else {
      store.cancelTransition(run.generation);
    }
    active = null;
    syncAttributes();
  }

  function releaseGuardAtSwap(run: ControllerRun<TTimer>) {
    if (!isActiveTransitionGeneration(active, run.generation)) return;
    run.swapped = true;
    run.updating = true;
    if (run.plan.kind === 'home-public') run.stringStage = 'retracted';
    setPhase(run, 'swapping');
    const pendingGuard = run.pendingGuard;
    run.pendingGuard = null;
    pendingGuard?.resolve(true);
  }

  function waitForSwap(run: ControllerRun<TTimer>): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      run.pendingGuard = { resolve };
      scheduleAt(run, run.plan.swapAtMs, () => releaseGuardAtSwap(run));
    });
  }

  function createRun(
    to: SceneTransitionControllerRoute,
    from: SceneTransitionControllerRoute,
    startedAt = scheduler.now(),
  ): ControllerRun<TTimer> {
    const generation = store.beginTransition(to.sceneMode, to.fullPath);
    const plan = resolveSceneTransitionPlan({
      fromMode: from.sceneMode,
      toMode: to.sceneMode,
      reducedMotion: store.reducedMotion,
      documentVisible: store.documentVisible,
      initial: from.initial,
      coverTransition: getCoverTransitionTarget() === to.fullPath,
    });
    const run: ControllerRun<TTimer> = {
      generation,
      fromMode: from.sceneMode,
      toMode: to.sceneMode,
      targetRoute: to.fullPath,
      direction: resolveRouteTransitionDirection(from.path, to.path),
      plan,
      startedAt,
      swapped: false,
      updating: false,
      stringStage: null,
      glassStage: null,
      settling: false,
      pendingGuard: null,
      timers: new Set(),
    };
    initializeDecoration(run);
    return run;
  }

  function beginTransition(
    to: SceneTransitionControllerRoute,
    from: SceneTransitionControllerRoute,
    startedAt?: number,
  ): boolean | Promise<boolean> {
    const run = createRun(to, from, startedAt);
    active = run;
    routeGenerations.set(to.key, run.generation);
    syncAttributes();
    scheduleExitDecoration(run);
    if (run.plan.immediate) {
      releaseGuardAtSwap(run);
      return true;
    }
    return waitForSwap(run);
  }

  function replacePendingTransition(
    to: SceneTransitionControllerRoute,
    from: SceneTransitionControllerRoute,
  ): boolean | Promise<boolean> {
    const previousRun = active;
    if (!previousRun) return beginTransition(to, from);
    clearRunTimers(previousRun);
    previousRun.pendingGuard?.resolve(false);
    previousRun.pendingGuard = null;
    return beginTransition(to, from, previousRun.startedAt);
  }

  function guard(
    to: SceneTransitionControllerRoute,
    from: SceneTransitionControllerRoute,
  ): boolean | Promise<boolean> {
    const coverTarget = getCoverTransitionTarget();
    if (coverTarget && coverTarget !== to.fullPath) cancelCoverTransition();

    const decision = classifyTransitionRequest(active, to.fullPath);
    if (decision === 'duplicate') {
      if (!active?.swapped) return replacePendingTransition(to, from);
      return false;
    }
    if (decision === 'replace') return replacePendingTransition(to, from);
    if (decision === 'restart') finishRunForRestart();
    return beginTransition(to, from);
  }

  function finishSuccessfulNavigation(to: SceneTransitionControllerRoute) {
    const generation = routeGenerations.get(to.key);
    const run = active;
    if (generation === undefined || !run || generation !== run.generation) return;
    run.updating = false;
    if (run.plan.immediate) {
      completeRun(run);
      return;
    }

    setPhase(run, 'entering');
    if (run.plan.settleAtMs !== null) {
      scheduleAt(run, run.plan.settleAtMs, () => {
        run.glassStage = 'settled';
        run.settling = true;
        setPhase(run, 'settling');
      });
    }
    scheduleAt(run, run.plan.totalMs, () => completeRun(run));
  }

  function finishFailedNavigation(to: SceneTransitionControllerRoute) {
    const generation = routeGenerations.get(to.key);
    if (generation !== undefined) cancelRun(generation);
  }

  function afterEach(to: SceneTransitionControllerRoute, failure?: unknown) {
    if (failure) {
      finishFailedNavigation(to);
    } else {
      finishSuccessfulNavigation(to);
    }
  }

  function normalize(route: SceneTransitionControllerRoute) {
    if (active || stopped) return;
    if (store.mode !== route.sceneMode || store.transitionPhase !== 'idle') {
      const generation = store.beginTransition(route.sceneMode, route.fullPath);
      store.setTransitionPhase('swapping', generation);
      store.completeTransition(generation);
    }
    syncAttributes();
  }

  function finishImmediatelyForEnvironment() {
    const run = active;
    if (!run) return;
    clearRunTimers(run);
    run.plan = resolveSceneTransitionPlan({
      fromMode: run.fromMode,
      toMode: run.toMode,
      reducedMotion: store.reducedMotion,
      documentVisible: store.documentVisible,
    });
    run.stringStage = null;
    run.glassStage = null;
    run.settling = false;
    if (run.swapped) {
      completeRun(run);
    } else {
      releaseGuardAtSwap(run);
    }
  }

  function setEnvironment(reducedMotion: boolean, documentVisible: boolean) {
    store.setReducedMotion(reducedMotion);
    store.setDocumentVisible(documentVisible);
    if (reducedMotion || !documentVisible) finishImmediatelyForEnvironment();
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    const run = active;
    if (run) {
      clearRunTimers(run);
      run.pendingGuard?.resolve(false);
      run.pendingGuard = null;
      store.cancelTransition(run.generation);
      active = null;
    }
    cancelCoverTransition();
    attributes.remove('data-scene-mode');
    attributes.remove('data-scene-phase');
    attributes.remove('data-scene-transition');
    clearDecorationAttributes();
    if (!coverOwnsRouteAttributes()) {
      attributes.remove('data-route-direction');
      attributes.remove('data-route-updating');
    }
  }

  return {
    guard,
    afterEach,
    onError: finishFailedNavigation,
    normalize,
    setEnvironment,
    stop,
  };
}
