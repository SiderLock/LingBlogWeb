import { randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { shanghaiDate, type DailyMusicDocument } from './normalize.ts';

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CACHE_DIRECTORY = path.resolve(moduleDirectory, '../../data/cache/music');
const DAY_MS = 86_400_000;
export const RETENTION_DAYS = 3;
const CURRENT_FILE_NAME = 'daily.json';
const SNAPSHOT_PATTERN = /^snapshot\.(\d{4}-\d{2}-\d{2})\.json$/;

const ROOT_KEYS = Object.freeze([
  'date', 'playlistRevision', 'fetchedAt', 'stale', 'metadataCapability', 'streamCapability', 'tracks',
]);
const TRACK_KEYS = Object.freeze([
  'trackId', 'name', 'artists', 'album', 'coverUrl', 'durationMs', 'playable', 'fullPlay', 'unavailableReason', 'externalUrl',
]);

type UnknownRecord = Record<string, unknown>;

function isPlainObject(value: unknown): value is UnknownRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasExactKeys(value: UnknownRecord, expectedKeys: readonly string[]): boolean {
  const keys = Object.keys(value).sort();
  const expected = [...expectedKeys].sort();
  return keys.length === expected.length && keys.every((key, index) => key === expected[index]);
}

function isPublicTrack(track: unknown): track is DailyMusicDocument['tracks'][number] {
  return isPlainObject(track)
    && hasExactKeys(track, TRACK_KEYS)
    && typeof track.trackId === 'string'
    && /^[A-Za-z0-9_-]+$/.test(track.trackId)
    && typeof track.name === 'string'
    && Array.isArray(track.artists)
    && track.artists.every((artist) => typeof artist === 'string' && artist.trim() !== '')
    && typeof track.album === 'string'
    && typeof track.coverUrl === 'string'
    && Number.isFinite(track.durationMs)
    && (track.durationMs as number) > 0
    && typeof track.playable === 'boolean'
    && typeof track.fullPlay === 'boolean'
    && ['not_visible', 'not_playable', null].includes(track.unavailableReason as 'not_visible' | 'not_playable' | null)
    && typeof track.externalUrl === 'string'
    && /^https:\/\/music\.163\.com\/#\/song\?id=\d+$/.test(track.externalUrl);
}

export function assertDailyMusicResponse(value: unknown): DailyMusicDocument {
  if (!isPlainObject(value)
    || !hasExactKeys(value, ROOT_KEYS)
    || typeof value.date !== 'string'
    || !/^\d{4}-\d{2}-\d{2}$/.test(value.date)
    || typeof value.playlistRevision !== 'string'
    || !/^[A-Za-z0-9_-]+$/.test(value.playlistRevision)
    || typeof value.fetchedAt !== 'string'
    || Number.isNaN(Date.parse(value.fetchedAt))
    || typeof value.stale !== 'boolean'
    || value.metadataCapability !== 'ready'
    || value.streamCapability !== 'blocked'
    || !Array.isArray(value.tracks)
    || !value.tracks.every(isPublicTrack)) {
    throw new TypeError('daily music cache contains an invalid public document');
  }
  return value as unknown as DailyMusicDocument;
}

function currentFilePath(directory: string): string {
  return path.join(directory, CURRENT_FILE_NAME);
}

function snapshotFilePath(directory: string, date: string): string {
  return path.join(directory, `snapshot.${date}.json`);
}

async function writeAtomicFile(filePath: string, value: unknown): Promise<void> {
  const temporaryPath = path.join(
    path.dirname(filePath),
    `${path.basename(filePath)}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`,
  );
  try {
    await writeFile(temporaryPath, `${JSON.stringify(value)}\n`, 'utf8');
    await rename(temporaryPath, filePath);
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

async function readSnapshotLenient(filePath: string): Promise<DailyMusicDocument | null> {
  try {
    return assertDailyMusicResponse(JSON.parse(await readFile(filePath, 'utf8')));
  } catch {
    return null;
  }
}

async function listSnapshotDates(directory: string): Promise<string[]> {
  const entries = await readdir(directory);
  return entries
    .map((entry) => SNAPSHOT_PATTERN.exec(entry)?.[1])
    .filter((date): date is string => typeof date === 'string');
}

async function pruneSnapshots(directory: string, retainedDates: string[]): Promise<void> {
  const keep = new Set(retainedDates);
  const entries = await readdir(directory);
  await Promise.all(entries
    .map((entry) => SNAPSHOT_PATTERN.exec(entry)?.[1])
    .filter((date): date is string => typeof date === 'string' && !keep.has(date))
    .map((date) => rm(snapshotFilePath(directory, date), { force: true }).catch(() => undefined)));
}

function migrateLegacyDocument(value: unknown): DailyMusicDocument | null {
  if (!isPlainObject(value) || !Array.isArray(value.tracks)) return null;
  if (value.tracks.some((track) => !isPlainObject(track))) return null;
  const migrated = {
    ...value,
    tracks: (value.tracks as UnknownRecord[]).map((track) => ({ ...track, fullPlay: track.fullPlay === true })),
  };
  try {
    return assertDailyMusicResponse(migrated);
  } catch {
    return null;
  }
}

export type MusicMetadataCache = {
  readCurrent(): Promise<DailyMusicDocument | null>;
  writeCurrent(value: DailyMusicDocument): Promise<void>;
  readRecentSnapshot(options?: { now?: Date; withinDays?: number }): Promise<DailyMusicDocument | null>;
};

export function createMusicMetadataCache({ directory = DEFAULT_CACHE_DIRECTORY }: { directory?: string } = {}): MusicMetadataCache {
  if (typeof directory !== 'string' || directory.trim() === '') {
    throw new TypeError('directory must be a non-empty path');
  }

  return Object.freeze({
    async readCurrent() {
      let value: unknown;
      try {
        value = JSON.parse(await readFile(currentFilePath(directory), 'utf8'));
      } catch (error) {
        if (error && (error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
      try {
        return assertDailyMusicResponse(value);
      } catch (error) {
        const migrated = migrateLegacyDocument(value);
        if (migrated) return migrated;
        console.warn('[music] daily cache failed validation and was ignored', error instanceof Error ? error.message : '');
        return null;
      }
    },

    async writeCurrent(value) {
      assertDailyMusicResponse(value);
      await mkdir(directory, { recursive: true });
      await writeAtomicFile(currentFilePath(directory), value);
      await writeAtomicFile(snapshotFilePath(directory, value.date), value);
      const dates = [...new Set(await listSnapshotDates(directory))].sort();
      await pruneSnapshots(directory, dates.slice(-RETENTION_DAYS));
    },

    async readRecentSnapshot({ now = new Date(), withinDays = RETENTION_DAYS } = {}) {
      let dates: string[];
      try {
        dates = await listSnapshotDates(directory);
      } catch (error) {
        if (error && (error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
      const today = shanghaiDate(now);
      const earliest = shanghaiDate(new Date(now.getTime() - (withinDays - 1) * DAY_MS));
      const candidates = dates.filter((date) => date >= earliest && date <= today).sort().reverse();
      for (const date of candidates) {
        const snapshot = await readSnapshotLenient(snapshotFilePath(directory, date));
        if (snapshot) return snapshot;
      }
      return null;
    },
  });
}
