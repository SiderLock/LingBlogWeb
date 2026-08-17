import type { SceneMode } from '../types/models';
import { resolveSceneMode } from './sceneMode.ts';

export interface TopBarRouteLike {
  path: string;
  name?: string | null;
  meta?: Readonly<Record<string, unknown>>;
}

export type TopBarLayout =
  | { kind: 'hidden'; ariaLabel: null }
  | { kind: 'double-island'; ariaLabel: '首页导航'; columns: '50fr 18fr 32fr'; bridge: true }
  | { kind: 'single-island'; ariaLabel: '主导航'; columns: '1fr'; bridge: false }
  | { kind: 'admin'; ariaLabel: '内容工作台导航'; columns: '1fr'; bridge: false };

export type AdminTopBarKind = 'dashboard' | 'editor' | 'copy' | 'timeline' | 'analytics';
export type AdminTopBarAction = 'cancel' | 'save' | 'refresh';

export const TOP_BAR_DIMENSIONS = Object.freeze({
  heightPx: 50,
  topOffsetPx: 12,
  minTouchTargetPx: 44,
  focusPeekMinHeightPx: 44,
  narrowLayout: 'single-island' as const,
  preventsHorizontalOverflow: true,
});

export interface AdminTopBarModel {
  kind: AdminTopBarKind;
  title: string;
  breadcrumb: string[];
  actions: AdminTopBarAction[];
}

export function resolveTopBarMode(route: TopBarRouteLike): SceneMode {
  return resolveSceneMode(route);
}

export function resolveTopBarLayout(mode: SceneMode): TopBarLayout {
  switch (mode) {
    case 'auth':
      return { kind: 'hidden', ariaLabel: null };
    case 'home':
      return { kind: 'double-island', ariaLabel: '首页导航', columns: '50fr 18fr 32fr', bridge: true };
    case 'admin':
      return { kind: 'admin', ariaLabel: '内容工作台导航', columns: '1fr', bridge: false };
    case 'public':
    default:
      return { kind: 'single-island', ariaLabel: '主导航', columns: '1fr', bridge: false };
  }
}

export function resolveAdminTopBarModel(route: TopBarRouteLike): AdminTopBarModel {
  const name = String(route.name ?? '');
  if (name === 'AdminAnalytics' || route.path.startsWith('/admin-guanli/analytics')) {
    return {
      kind: 'analytics',
      title: '访客统计',
      breadcrumb: ['后台', '访客统计'],
      actions: ['refresh'],
    };
  }
  if (name === 'AdminBlogNew' || route.path.endsWith('/blog/new')) {
    return {
      kind: 'editor',
      title: '新建文章',
      breadcrumb: ['后台', '博客', '新建文章'],
      actions: ['cancel', 'save'],
    };
  }
  if (name === 'AdminBlogEdit' || route.path.includes('/blog/')) {
    return {
      kind: 'editor',
      title: '编辑文章',
      breadcrumb: ['后台', '博客', '编辑文章'],
      actions: ['cancel', 'save'],
    };
  }
  if (name === 'AdminPageCopy' || route.path.endsWith('/page-copy')) {
    return {
      kind: 'copy',
      title: '页面文案',
      breadcrumb: ['后台', '页面文案'],
      actions: [],
    };
  }
  if (name === 'AdminTimeline' || route.path.endsWith('/timeline')) {
    return {
      kind: 'timeline',
      title: '编年史编辑',
      breadcrumb: ['后台', '编年史编辑'],
      actions: [],
    };
  }
  return {
    kind: 'dashboard',
    title: '内容工作台',
    breadcrumb: ['后台', '概览'],
    actions: [],
  };
}
