export interface TrackConfig {
  id: number;
  title: string;
  kaomoji: string;
  accentColor: string;
}

export const TRACKS: TrackConfig[] = [
  { id: 0, title: '欢迎', kaomoji: '(｡･ω･｡)', accentColor: 'var(--color-primary)' },
  { id: 1, title: '关于我', kaomoji: '(´・ω・`)', accentColor: 'var(--color-secondary)' },
  { id: 2, title: '博客', kaomoji: '(￣▽￣)', accentColor: 'var(--color-accent)' },
  { id: 3, title: '友链', kaomoji: '(＾▽＾)', accentColor: 'var(--color-mint)' },
  { id: 4, title: '编年史', kaomoji: '(｡•̀ᴗ-)✧', accentColor: 'var(--color-primary-light)' },
];

export const TOTAL_TRACKS = TRACKS.length;
export const DEGREES_PER_TRACK = 360 / TOTAL_TRACKS; // 72
