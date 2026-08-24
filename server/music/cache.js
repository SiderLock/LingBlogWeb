import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CACHE_DIRECTORY = path.resolve(moduleDirectory, '../../data/cache/music');
const ROOT_KEYS = Object.freeze([
  'date',
  'playlistRevision',
  'fetchedAt',
  'stale',
  'metadataCapability',
  'streamCapability',
  'tracks',
]);
const TRACK_KEYS = Object.freeze([
  'trackId',
  'name',
  'artists',
  'album',
  'coverUrl',
  'durationMs',
  'playable',
  'unavailableReason',
  'externalUrl',
]);

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasExactKeys(value, expectedKeys) {
  const keys = Object.keys(value).sort();
  return keys.length === expectedKeys.length
    && keys.every((key, index) => key === [...expectedKeys].sort()[index]);
}

function isPublicTrack(track) {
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
    && track.durationMs > 0
    && typeof track.playable === 'boolean'
    && ['not_visible', 'not_playable', null].includes(track.unavailableReason)
    && typeof track.externalUrl === 'string'
    && /^https:\/\/music\.163\.com\/#\/song\?id=\d+$/.test(track.externalUrl);
}

export function assertDailyMusicResponse(value) {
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
  return value;
}

export function createMusicMetadataCache({ directory = DEFAULT_CACHE_DIRECTORY } = {}) {
  if (typeof directory !== 'string' || directory.trim() === '') {
    throw new TypeError('directory must be a non-empty path');
  }
  const currentPath = path.join(directory, 'daily.json');

  return Object.freeze({
    async readCurrent() {
      try {
        const value = JSON.parse(await readFile(currentPath, 'utf8'));
        return assertDailyMusicResponse(value);
      } catch (error) {
        if (error && error.code === 'ENOENT') return null;
        throw error;
      }
    },

    async writeCurrent(value) {
      assertDailyMusicResponse(value);
      await mkdir(directory, { recursive: true });
      const temporaryPath = path.join(
        directory,
        `daily.${process.pid}.${randomBytes(6).toString('hex')}.tmp`,
      );
      try {
        await writeFile(temporaryPath, `${JSON.stringify(value)}\n`, 'utf8');
        await rename(temporaryPath, currentPath);
      } catch (error) {
        await rm(temporaryPath, { force: true }).catch(() => undefined);
        throw error;
      }
    },
  });
}

