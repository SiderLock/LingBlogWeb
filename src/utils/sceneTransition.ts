import type { SceneMode } from '../types/models';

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
  swapAtMs: 80,
  glassEndMs: null,
  settleAtMs: null,
  totalMs: 160,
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
  } = input;

  if (
    initial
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
