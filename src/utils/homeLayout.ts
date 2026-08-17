export const HOME_TRACK_LAYOUT = {
  hero: 'open-editorial',
  about: 'a1-a2',
  blog: '65-35',
  friends: 'relationship-network',
  chronicle: 'archive-entry',
} as const;

export type HomeTrackLayout = typeof HOME_TRACK_LAYOUT;
