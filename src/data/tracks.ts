export interface TrackConfig {
  id: number;
  title: string;
  slug: string;
  kaomoji: string;
  accentColor: string;
}

export const TRACKS: TrackConfig[] = [
  { id: 0, title: '欢迎', slug: 'welcome', kaomoji: '(｡･ω･｡)', accentColor: 'var(--color-primary)' },
  { id: 1, title: '关于我', slug: 'profile', kaomoji: '(´・ω・`)', accentColor: 'var(--color-secondary)' },
  { id: 2, title: '博客', slug: 'blog', kaomoji: '(￣▽￣)', accentColor: 'var(--color-accent)' },
  { id: 3, title: '友链', slug: 'friends', kaomoji: '(＾▽＾)', accentColor: 'var(--color-mint)' },
  { id: 4, title: '编年史', slug: 'chronicle', kaomoji: '(｡•̀ᴗ-)✧', accentColor: 'var(--color-primary-light)' },
];

export const TOTAL_TRACKS = TRACKS.length;
export const DEGREES_PER_TRACK = 360 / TOTAL_TRACKS; // 72
