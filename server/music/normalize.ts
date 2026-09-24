import { randomBytes } from 'node:crypto';

const COVER_HOST_PATTERN = /^p\d+\.music\.126\.net$/i;
const REVISION_PATTERN = /^[A-Za-z0-9_-]+$/;
const SHANGHAI_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

type UnknownRecord = Record<string, unknown>;

export type PublicTrack = {
  trackId: string;
  name: string;
  artists: string[];
  album: string;
  coverUrl: string;
  durationMs: number;
  playable: boolean;
  fullPlay: boolean;
  unavailableReason: 'not_visible' | 'not_playable' | null;
  externalUrl: string;
};

export type DailyMusicDocument = {
  date: string;
  playlistRevision: string;
  fetchedAt: string;
  stale: boolean;
  metadataCapability: 'ready';
  streamCapability: 'blocked';
  tracks: PublicTrack[];
};

export type NormalizeOptions = {
  now?: Date;
  revision: string;
  createTrackId?: (track: UnknownRecord, index: number) => string;
};

function isPlainObject(value: unknown): value is UnknownRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function assertPlainObject(value: unknown, label: string): asserts value is UnknownRecord {
  if (!isPlainObject(value)) {
    throw new TypeError(`${label} must be an object`);
  }
}

function nonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${label} must be a non-empty string`);
  }
  return value.trim();
}

function normalizeArtists(track: UnknownRecord): string[] {
  const fullArtists = track.fullArtists;
  const artistsField = track.artists;
  const source = Array.isArray(fullArtists) && (fullArtists as unknown[]).length > 0
    ? (fullArtists as unknown[])
    : artistsField;
  if (!Array.isArray(source) || source.length === 0) {
    throw new TypeError('track artists must be a non-empty array');
  }
  const names = (source as unknown[]).map((artist, index) => {
    if (typeof artist === 'string') {
      return nonEmptyString(artist, `track artist ${index}`);
    }
    assertPlainObject(artist, `track artist ${index}`);
    return nonEmptyString(artist.name, `track artist ${index} name`);
  });
  return [...new Set(names)];
}

function normalizeAlbum(album: unknown): string {
  if (typeof album === 'string') {
    return album.trim();
  }
  if (isPlainObject(album) && typeof album.name === 'string') {
    return album.name.trim();
  }
  return '';
}

function normalizeCoverUrl(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') return '';
  try {
    const url = new URL(value);
    if ((url.protocol !== 'http:' && url.protocol !== 'https:')
      || !COVER_HOST_PATTERN.test(url.hostname)) {
      return '';
    }
    url.protocol = 'https:';
    return url.toString();
  } catch {
    return '';
  }
}

function normalizeOriginalId(value: unknown): string {
  const id = typeof value === 'bigint' ? value.toString() : String(value ?? '');
  if (!/^\d+$/.test(id) || id === '0') {
    throw new TypeError('track originalId must be a positive integer');
  }
  return id;
}

function defaultTrackId(): string {
  return randomBytes(12).toString('base64url');
}

export function shanghaiDate(now: Date): string {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new TypeError('now must be a valid Date');
  }
  return SHANGHAI_DATE_FORMATTER.format(now);
}

export function normalizeDailyRecommendations(raw: unknown, {
  now = new Date(),
  revision,
  createTrackId = defaultTrackId,
}: NormalizeOptions): DailyMusicDocument {
  assertPlainObject(raw, 'provider document');
  if (raw.code !== 200 || !Array.isArray(raw.data)) {
    throw new TypeError('provider document must contain code 200 and a data array');
  }
  if (typeof revision !== 'string' || !REVISION_PATTERN.test(revision)) {
    throw new TypeError('revision must be URL-safe');
  }
  if (typeof createTrackId !== 'function') {
    throw new TypeError('createTrackId must be a function');
  }

  const tracks = (raw.data as unknown[]).map((item, index): PublicTrack => {
    const track = item as UnknownRecord;
    assertPlainObject(track, `track ${index}`);
    const name = nonEmptyString(track.name, `track ${index} name`);
    const originalId = normalizeOriginalId(track.originalId);
    const durationMs = Number(track.duration);
    if (!Number.isFinite(durationMs) || durationMs <= 0) {
      throw new TypeError(`track ${index} duration must be positive`);
    }
    const trackId = createTrackId(track, index);
    if (typeof trackId !== 'string' || !REVISION_PATTERN.test(trackId)) {
      throw new TypeError(`track ${index} trackId must be URL-safe`);
    }
    const visible = track.visible === true;
    const playable = visible && Boolean(track.playFlag);
    // fee 为网易惯例数值（0=免费，8=非会员可听全曲；1/4/12 等为会员/付费）。
    // 字段缺失时保守视为仅试听，避免把会员歌误判成整曲。
    // api-enhanced 适配器直接映射上游 fee 字段；历史缓存曾用 songFee，旧名优先兼容。
    const feeValue = typeof track.fee === 'number' ? track.fee : track.songFee;
    const fullPlay = feeValue === 0 || feeValue === 8;

    return {
      trackId,
      name,
      artists: normalizeArtists(track),
      album: normalizeAlbum(track.album),
      coverUrl: normalizeCoverUrl(track.coverImgUrl),
      durationMs: Math.round(durationMs),
      playable,
      fullPlay,
      unavailableReason: playable ? null : visible ? 'not_playable' : 'not_visible',
      externalUrl: `https://music.163.com/#/song?id=${encodeURIComponent(originalId)}`,
    };
  });

  return {
    date: shanghaiDate(now),
    playlistRevision: revision,
    fetchedAt: now.toISOString(),
    stale: false,
    metadataCapability: 'ready',
    streamCapability: 'blocked',
    tracks,
  };
}
