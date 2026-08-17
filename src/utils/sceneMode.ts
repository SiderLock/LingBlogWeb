import type { SceneMode } from '../types/models';

export interface SceneRouteLike {
  path: string;
  meta?: Readonly<Record<string, unknown>>;
}

const SCENE_MODES: ReadonlySet<SceneMode> = new Set([
  'home',
  'public',
  'admin',
  'auth',
]);

function isSceneMode(value: unknown): value is SceneMode {
  return typeof value === 'string' && SCENE_MODES.has(value as SceneMode);
}

function normalizePath(path: string): string {
  return path.replace(/\/+$/, '') || '/';
}

export function resolveSceneMode(route: SceneRouteLike): SceneMode {
  const declaredScene = route.meta?.scene;
  if (isSceneMode(declaredScene)) {
    return declaredScene;
  }

  const path = normalizePath(route.path);
  if (path === '/admin-guanli/login' || path.startsWith('/admin-guanli/login/')) {
    return 'auth';
  }
  if (path === '/admin-guanli' || path.startsWith('/admin-guanli/')) {
    return 'admin';
  }
  if (path === '/') {
    return 'home';
  }
  return 'public';
}
