import express from 'express';

import { createMusicMetadataService, MusicMetadataServiceError } from './service.js';

const PUBLIC_CACHE_CONTROL = 'public, max-age=300, stale-while-revalidate=3600';

function publicError(error) {
  if (error instanceof MusicMetadataServiceError && error.code === 'MUSIC_AUTH_REQUIRED') {
    return {
      code: 'MUSIC_AUTH_REQUIRED',
      message: '每日推荐授权已失效',
      retryable: true,
    };
  }
  return {
    code: 'MUSIC_METADATA_UNAVAILABLE',
    message: '每日推荐暂时不可用',
    retryable: true,
  };
}

export function createDailyMusicHandler(service) {
  if (!service || typeof service.getDaily !== 'function') {
    throw new TypeError('service must expose getDaily');
  }
  return async (_req, res) => {
    try {
      const document = await service.getDaily();
      res.setHeader('Cache-Control', PUBLIC_CACHE_CONTROL);
      res.setHeader('ETag', `"${document.playlistRevision}"`);
      return res.json(document);
    } catch (error) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).json({ error: publicError(error) });
    }
  };
}

export function createMusicMetadataRouter({ service = createMusicMetadataService() } = {}) {
  const router = express.Router();
  router.get('/daily', createDailyMusicHandler(service));
  return router;
}

