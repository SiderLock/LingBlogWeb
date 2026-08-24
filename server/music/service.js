import { randomBytes } from 'node:crypto';

import { createMusicMetadataCache } from './cache.js';
import { createNcmCliAdapter } from './ncmCliAdapter.js';
import { normalizeDailyRecommendations, shanghaiDate } from './normalize.js';

export class MusicMetadataServiceError extends Error {
  constructor(code) {
    super(code === 'MUSIC_AUTH_REQUIRED'
      ? 'Music account authorization is required'
      : 'Music metadata is unavailable');
    this.name = 'MusicMetadataServiceError';
    this.code = code;
  }
}

function defaultRevision() {
  return randomBytes(16).toString('base64url');
}

export function createMusicMetadataService({
  adapter = createNcmCliAdapter(),
  cache = createMusicMetadataCache(),
  now = () => new Date(),
  createRevision = defaultRevision,
} = {}) {
  if (!adapter || typeof adapter.checkLogin !== 'function' || typeof adapter.fetchDaily !== 'function') {
    throw new TypeError('adapter must expose checkLogin and fetchDaily');
  }
  if (!cache || typeof cache.readCurrent !== 'function' || typeof cache.writeCurrent !== 'function') {
    throw new TypeError('cache must expose readCurrent and writeCurrent');
  }
  if (typeof now !== 'function' || typeof createRevision !== 'function') {
    throw new TypeError('now and createRevision must be functions');
  }

  let refreshPromise = null;

  async function refresh(cached, requestedAt) {
    try {
      const login = await adapter.checkLogin();
      if (login.loggedIn !== true) {
        throw new MusicMetadataServiceError('MUSIC_AUTH_REQUIRED');
      }
      const raw = await adapter.fetchDaily(30);
      const document = normalizeDailyRecommendations(raw, {
        now: requestedAt,
        revision: createRevision(),
      });
      await cache.writeCurrent(document);
      return document;
    } catch (error) {
      if (cached) {
        return { ...cached, stale: true };
      }
      if (error instanceof MusicMetadataServiceError) {
        throw error;
      }
      throw new MusicMetadataServiceError('MUSIC_METADATA_UNAVAILABLE');
    }
  }

  return Object.freeze({
    async getDaily() {
      const requestedAt = now();
      const cached = await cache.readCurrent();
      if (cached?.date === shanghaiDate(requestedAt)) {
        return cached;
      }
      if (!refreshPromise) {
        refreshPromise = refresh(cached, requestedAt).finally(() => {
          refreshPromise = null;
        });
      }
      return refreshPromise;
    },
  });
}

