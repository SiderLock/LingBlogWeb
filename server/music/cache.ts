// @ts-nocheck — JS→TS 迁移阶段暂不收紧隐式 any；后续按模块补类型
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { shanghaiDate } from './normalize.ts';

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CACHE_DIRECTORY = path.resolve(moduleDirectory, '../../data/cache/music');
const DAY_MS = 86_400_000;
// 快照保留窗口（含当天）：站点按北京时间每日 06:00 定时快照，失败时回退最近快照。
export const RETENTION_DAYS = 3;
const CURRENT_FILE_NAME = 'daily.json';
const SNAPSHOT_PATTERN = /^snapshot\.(\d{4}-\d{2}-\d{2})\.json$/;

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
  'fullPlay',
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
    && typeof track.fullPlay === 'boolean'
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

function currentFilePath(directory) {
  return path.join(directory, CURRENT_FILE_NAME);
}

function snapshotFilePath(directory, date) {
  return path.join(directory, `snapshot.${date}.json`);
}

async function writeAtomicFile(filePath, value) {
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

// 单个快照允许损坏跳过：半截文件不应拖垮整个回退扫描。
async function readSnapshotLenient(filePath) {
  try {
    return assertDailyMusicResponse(JSON.parse(await readFile(filePath, 'utf8')));
  } catch {
    return null;
  }
}

async function listSnapshotDates(directory) {
  const entries = await readdir(directory);
  return entries
    .map((entry) => SNAPSHOT_PATTERN.exec(entry)?.[1])
    .filter((date) => typeof date === 'string');
}

async function pruneSnapshots(directory, retainedDates) {
  const keep = new Set(retainedDates);
  const entries = await readdir(directory);
  await Promise.all(entries
    .map((entry) => SNAPSHOT_PATTERN.exec(entry)?.[1])
    .filter((date) => typeof date === 'string' && !keep.has(date))
    .map((date) => rm(snapshotFilePath(directory, date), { force: true }).catch(() => undefined)));
}

// 旧版缓存缺 fullPlay 字段：补保守默认值后复用，避免字段演进打碎既有缓存。
function migrateLegacyDocument(value) {
  if (!isPlainObject(value) || !Array.isArray(value.tracks)) return null;
  if (value.tracks.some((track) => !isPlainObject(track))) return null;
  const migrated = {
    ...value,
    tracks: value.tracks.map((track) => ({ ...track, fullPlay: track.fullPlay === true })),
  };
  try {
    return assertDailyMusicResponse(migrated);
  } catch {
    return null;
  }
}

export function createMusicMetadataCache({ directory = DEFAULT_CACHE_DIRECTORY } = {}) {
  if (typeof directory !== 'string' || directory.trim() === '') {
    throw new TypeError('directory must be a non-empty path');
  }

  return Object.freeze({
    async readCurrent() {
      let value;
      try {
        value = JSON.parse(await readFile(currentFilePath(directory), 'utf8'));
      } catch (error) {
        if (error && error.code === 'ENOENT') return null;
        throw error;
      }
      try {
        return assertDailyMusicResponse(value);
      } catch (error) {
        // 结构不匹配优先尝试迁移；仍无效则视为无缓存（交由快照回退/刷新），不再向上抛。
        const migrated = migrateLegacyDocument(value);
        if (migrated) return migrated;
        console.warn('[music] daily cache failed validation and was ignored', error instanceof Error ? error.message : '');
        return null;
      }
    },

    async writeCurrent(value) {
      assertDailyMusicResponse(value);
      await mkdir(directory, { recursive: true });
      // 双写：current 指针 + 按日期的不可变快照；两者都走临时文件原子替换。
      await writeAtomicFile(currentFilePath(directory), value);
      await writeAtomicFile(snapshotFilePath(directory, value.date), value);
      const dates = [...new Set(await listSnapshotDates(directory))].sort();
      await pruneSnapshots(directory, dates.slice(-RETENTION_DAYS));
    },

    /**
     * 返回保留窗口内（默认最近 3 个北京日）最新的一份有效快照；
     * current 指针丢失或损坏时作为服务层回退数据源。
     */
    async readRecentSnapshot({ now = new Date(), withinDays = RETENTION_DAYS } = {}) {
      let dates;
      try {
        dates = await listSnapshotDates(directory);
      } catch (error) {
        if (error && error.code === 'ENOENT') return null;
        throw error;
      }
      const today = shanghaiDate(now);
      const earliest = shanghaiDate(new Date(now.getTime() - (withinDays - 1) * DAY_MS));
      const candidates = dates
        .filter((date) => date >= earliest && date <= today)
        .sort()
        .reverse();
      for (const date of candidates) {
        const snapshot = await readSnapshotLenient(snapshotFilePath(directory, date));
        if (snapshot) return snapshot;
      }
      return null;
    },
  });
}
