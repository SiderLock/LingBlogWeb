export interface TrackConfig {
  id: number;
  title: string;
  slug: string;
  kaomoji: string;
  accentColor: string;
  /** 快捷舱预览用的一行摘要，语气与 pageCopy 一致 */
  summary: string;
}

export const TRACKS: TrackConfig[] = [
  { id: 0, title: '欢迎', slug: 'welcome', kaomoji: '(｡･ω･｡)', accentColor: 'var(--color-primary)', summary: '开屏问候与站内导览的起点' },
  { id: 1, title: '档案', slug: 'profile', kaomoji: '(´・ω・`)', accentColor: 'var(--color-secondary)', summary: '关于我、技能栈与联系方式' },
  { id: 2, title: '博客', slug: 'blog', kaomoji: '(￣▽￣)', accentColor: 'var(--color-accent)', summary: '技术记录与产品思考的文章列表' },
  { id: 3, title: '友链', slug: 'friends', kaomoji: '(＾▽＾)', accentColor: 'var(--color-mint)', summary: '互相串门的朋友，欢迎交换链接' },
  { id: 4, title: '编年史', slug: 'chronicle', kaomoji: '(｡•̀ᴗ-)✧', accentColor: 'var(--color-primary-light)', summary: '这个网站的版本演进与迭代记录' },
];

export const TOTAL_TRACKS = TRACKS.length;
