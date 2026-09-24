export type WatermarkPlacement = 'high' | 'low' | 'center';

export interface TrackConfig {
  id: number;
  title: string;
  slug: string;
  kaomoji: string;
  accentColor: string;
  /** 快捷舱预览用的一行摘要，语气与 pageCopy 一致 */
  summary: string;
  /** 巨型活字字面，如 WELCOME */
  watermark: string;
  /** 活字底部 TRACK 题注 */
  caption: string;
  /** 活字落点档位：high 40% / center 50% / low 63%（视口高度） */
  placement: WatermarkPlacement;
}

export const TRACKS: TrackConfig[] = [
  {
    id: 0,
    title: '欢迎',
    slug: 'welcome',
    kaomoji: '(｡･ω･｡)',
    accentColor: 'var(--color-primary)',
    summary: '开屏问候与站内导览的起点',
    watermark: 'WELCOME',
    caption: 'TRACK 01 · WELCOME',
    placement: 'high',
  },
  {
    id: 1,
    title: '档案',
    slug: 'profile',
    kaomoji: '(´・ω・`)',
    accentColor: 'var(--color-secondary)',
    summary: '关于我、技能栈与联系方式',
    watermark: 'PROFILE',
    caption: 'TRACK 02 · PROFILE',
    placement: 'low',
  },
  {
    id: 2,
    title: '博客',
    slug: 'blog',
    kaomoji: '(￣▽￣)',
    accentColor: 'var(--color-accent)',
    summary: '技术记录与产品思考的文章列表',
    watermark: 'BLOG',
    caption: 'TRACK 03 · BLOG',
    placement: 'high',
  },
  {
    id: 3,
    title: '友链',
    slug: 'friends',
    kaomoji: '(＾▽＾)',
    accentColor: 'var(--color-mint)',
    summary: '互相串门的朋友，欢迎交换链接',
    watermark: 'FRIENDS',
    caption: 'TRACK 04 · FRIENDS',
    placement: 'low',
  },
  {
    id: 4,
    title: '编年史',
    slug: 'chronicle',
    kaomoji: '(｡•̀ᴗ-)✧',
    accentColor: 'var(--color-primary-light)',
    summary: '这个网站的版本演进与迭代记录',
    watermark: 'CHRONICLE',
    caption: 'TRACK 05 · CHRONICLE',
    placement: 'center',
  },
];

export const TOTAL_TRACKS = TRACKS.length;

export function resolveTrackConfig(index: number): TrackConfig {
  const safe = Math.min(Math.max(Math.round(index), 0), TRACKS.length - 1);
  return TRACKS[safe] ?? TRACKS[0]!;
}
