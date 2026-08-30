import type { PageCopyConfig, ProfileInfo, SiteConfig } from '../types/models.ts';
import { normalizeUrl } from './url.ts';

export type AdminDashboardTab = 'home' | 'profile' | 'blog';

export interface AdminWorkspaceNavItem {
  id: 'home' | 'profile' | 'page-copy' | 'timeline' | 'blog' | 'analytics' | 'logout';
  label: string;
  icon: string;
  to?: { name: string; query?: Record<string, string> };
}

/** The admin surface intentionally contains workbench actions only. */
export const ADMIN_WORKSPACE_NAV: readonly AdminWorkspaceNavItem[] = Object.freeze([
  { id: 'home', label: '主页内容', icon: 'home', to: { name: 'AdminDashboard', query: { tab: 'home' } } },
  { id: 'profile', label: '个人与友链', icon: 'users', to: { name: 'AdminDashboard', query: { tab: 'profile' } } },
  { id: 'page-copy', label: '页面文案', icon: 'type', to: { name: 'AdminPageCopy' } },
  { id: 'timeline', label: '编年史编辑', icon: 'history', to: { name: 'AdminTimeline' } },
  { id: 'blog', label: '博客管理', icon: 'book-open', to: { name: 'AdminDashboard', query: { tab: 'blog' } } },
  { id: 'analytics', label: '访客统计', icon: 'bar-chart', to: { name: 'AdminAnalytics' } },
  { id: 'logout', label: '退出登录', icon: 'log-out' },
]);

export const PAGE_COPY_GROUPS = Object.freeze([
  {
    id: 'about' as const,
    label: '关于我',
    fields: [
      { name: 'eyebrow', label: '眉题', hint: '短标签，可留空。' },
      { name: 'supportingText', label: '辅助说明', hint: '支持普通换行。' },
      { name: 'statusText', label: '状态文案', hint: '显示在身份区域的短状态。' },
      { name: 'highlightText', label: '高亮词', hint: '只匹配辅助说明中的第一次出现。' },
      { name: 'aboutMoreLabel', label: '跳转按钮文案', hint: '关于我轨道跳转按钮的文字，留空使用默认。' },
    ],
  },
  {
    id: 'blog' as const,
    label: '博客',
    fields: [
      { name: 'eyebrow', label: '眉题', hint: '博客区域的小标题。' },
      { name: 'title', label: '标题', hint: '允许最多两次换行。' },
      { name: 'intro', label: '引导语', hint: '博客列表的简短说明。' },
    ],
  },
  {
    id: 'friends' as const,
    label: '友链',
    fields: [
      { name: 'title', label: '标题', hint: '允许最多两次换行。' },
      { name: 'intro', label: '引导语', hint: '说明友链区域的用途。' },
    ],
  },
  {
    id: 'chronicle' as const,
    label: '编年史',
    fields: [
      { name: 'coverEyebrow', label: '封面眉题', hint: '编年史入口的短标签。' },
      { name: 'coverTitle', label: '封面标题', hint: '允许最多两次换行。' },
      { name: 'coverIntro', label: '封面引导语', hint: '编年史入口的说明。' },
      { name: 'openLabel', label: '打开按钮文案', hint: '按钮短文案。' },
      { name: 'scoreTitle', label: '谱面标题', hint: '允许最多两次换行。' },
      { name: 'scoreHighlightText', label: '谱面高亮词', hint: '只匹配谱面标题中的第一次出现。' },
    ],
  },
] as const);

export type PageCopyGroupId = (typeof PAGE_COPY_GROUPS)[number]['id'];
export type PageCopyGroupDraft = NonNullable<PageCopyConfig[PageCopyGroupId]>;

/** Contact icons exposed by the editor; values are the Lucide/AppIcon names. */
export const CONTACT_ICON_OPTIONS = Object.freeze([
  { value: 'github', label: 'GitHub' },
  { value: 'video', label: '视频' },
  { value: 'mail', label: '邮件' },
  { value: 'message-circle', label: '消息' },
  { value: 'twitter', label: 'Twitter' },
  { value: 'gamepad-2', label: 'Steam / 游戏' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'external-link', label: '外部链接' },
]);

export const CONTACT_ICON_VALUES = new Set(CONTACT_ICON_OPTIONS.map((item) => item.value));

/** UI-level validation is stricter than public link rendering: contacts need a configured URL. */
export function validateAdminContactUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim().length === 0) return '请输入链接地址';
  if (!/^(?:https?:|mailto:)/i.test(value.trim())) return '仅支持 http、https 或 mailto 链接';
  const normalized = normalizeUrl(value);
  if (!normalized) {
    return '仅支持 http、https 或 mailto 链接';
  }
  return null;
}

export function normalizeAdminContactIcon(value: unknown): string {
  return typeof value === 'string' && CONTACT_ICON_VALUES.has(value) ? value : 'external-link';
}

/** Merge one page-copy section into the newest server-backed config without touching other sections. */
export function mergePageCopyGroup(
  latest: SiteConfig,
  group: PageCopyGroupId,
  draft: PageCopyGroupDraft,
): SiteConfig {
  return {
    ...latest,
    pageCopy: {
      ...(latest.pageCopy ?? {}),
      [group]: JSON.parse(JSON.stringify(draft)) as PageCopyGroupDraft,
    },
  };
}

/** Keep contacts as the sole editable collection while preserving the legacy read input for migration. */
export function getEditableContacts(profile: ProfileInfo): ProfileInfo['contacts'] {
  return Array.isArray(profile.contacts) ? profile.contacts.map((contact) => ({ ...contact })) : [];
}
