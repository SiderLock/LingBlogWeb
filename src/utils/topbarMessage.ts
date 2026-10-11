import type { ResolvedPageCopy } from '../data/pageCopy.ts';
import { resolveTrackConfig, TOTAL_TRACKS } from '../data/tracks.ts';

export type PoemVariant = 'hero' | 'about' | 'blog' | 'friends' | 'chronicle';

/** 阅读对象由拥有加载状态的视图发布，顶栏不另发请求。 */
export interface TopbarPageDetail {
  path: string;
  identity: string;
  label: string;
  marker: string;
  ready: boolean;
}

export interface TopbarMessageContext {
  identity: string;
  poem: string;
  highlight: string;
  variant: PoemVariant;
  location: string;
  marker: string;
  ready: boolean;
}

interface ContextInput {
  path: string;
  copy: ResolvedPageCopy;
  homeTrackIndex: number;
  homeReady: boolean;
  friendsCount: number;
  detail: TopbarPageDetail | null;
}

export function resolveTopbarMessage(input: ContextInput): TopbarMessageContext | null {
  const { path, copy, detail } = input;
  if (path === '/') {
    const track = resolveTrackConfig(input.homeTrackIndex);
    const poems: { text: string; highlight?: string; variant: PoemVariant }[] = [
      { text: '巡尽沧海一轻翎', variant: 'hero' },
      { text: copy.about.supportingText, highlight: copy.about.highlightText, variant: 'about' },
      { text: copy.blog.intro, variant: 'blog' },
      { text: input.friendsCount > 0 ? '云驿灯窗三两明' : copy.friends.intro, variant: 'friends' },
      { text: copy.chronicle.coverIntro, variant: 'chronicle' },
    ];
    const poem = poems[track.id]!;
    return {
      identity: 'home:' + track.slug,
      poem: poem.text,
      highlight: poem.highlight ?? '',
      variant: poem.variant,
      location: '首页 / ' + track.title,
      marker: String(track.id + 1).padStart(2, '0') + ' / ' + String(TOTAL_TRACKS).padStart(2, '0'),
      ready: input.homeReady,
    };
  }
  const currentDetail = detail?.path === path ? detail : null;
  if (path === '/blog' || path.startsWith('/blog/')) {
    const article = path !== '/blog';
    return {
      identity: article ? currentDetail?.identity ?? path : 'blog-list',
      poem: copy.blog.intro,
      highlight: '',
      variant: 'blog',
      location: '博客 / ' + (article ? currentDetail?.label ?? '文章加载中' : '文章列表'),
      marker: article ? '阅读' : '列表',
      ready: !article || Boolean(currentDetail?.ready),
    };
  }
  if (path === '/timeline') {
    return {
      identity: currentDetail?.identity ?? 'timeline',
      poem: copy.chronicle.coverIntro,
      highlight: '',
      variant: 'chronicle',
      location: '编年史 / ' + (currentDetail?.label ?? '版本记录'),
      marker: currentDetail?.marker ?? '总览',
      ready: Boolean(currentDetail?.ready),
    };
  }
  return null;
}

export const TOPBAR_MESSAGE_TIMING = { poem: 8000, welcome: 5000, replay: 15000 } as const;
