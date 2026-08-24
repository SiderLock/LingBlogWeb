import type { DailyMusicResponse, DailyMusicTrack } from '../types/models';

export type MusicMetadataLoadState = 'loading' | 'ready' | 'error';

export interface MusicPillPresentation {
  label: string;
  title: string;
  detail: string;
  count: number;
  playableCount: number;
  primaryTrack: DailyMusicTrack | null;
}

export function resolveMusicPillPresentation(
  state: MusicMetadataLoadState,
  document: DailyMusicResponse | null,
): MusicPillPresentation {
  if (state === 'loading') {
    return {
      label: '每日推荐',
      title: '正在同步',
      detail: '网易云音乐',
      count: 0,
      playableCount: 0,
      primaryTrack: null,
    };
  }

  if (state === 'error' || !document) {
    return {
      label: '每日推荐',
      title: '暂时离线',
      detail: '稍后自动重试',
      count: 0,
      playableCount: 0,
      primaryTrack: null,
    };
  }

  const primaryTrack = document.tracks.find((track) => track.playable)
    ?? document.tracks[0]
    ?? null;
  const playableCount = document.tracks.filter((track) => track.playable).length;

  return {
    label: '每日推荐',
    title: primaryTrack?.name ?? '今日歌单',
    detail: primaryTrack
      ? `${primaryTrack.artists.join(' / ')} · ${document.tracks.length} 首`
      : '今日暂无歌曲',
    count: document.tracks.length,
    playableCount,
    primaryTrack,
  };
}

export function formatMusicDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}
