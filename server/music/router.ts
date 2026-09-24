import type { Request, Response, Router as ExpressRouter } from 'express';
import express from 'express';

import { createBilibiliSourceResolver } from './bilibiliSource.ts';
import { createMusicMetadataService, MusicMetadataServiceError, type MusicMetadataService } from './service.ts';

const PUBLIC_CACHE_CONTROL = 'public, max-age=300, stale-while-revalidate=3600';
// 声源映射与 playlistRevision 绑定，一天内基本不变；检索有成本，允许浏览器/代理缓存更久。
const SOURCES_CACHE_CONTROL = 'public, max-age=1800, stale-while-revalidate=86400';

type PublicError = {
  code: 'MUSIC_AUTH_REQUIRED' | 'MUSIC_METADATA_UNAVAILABLE';
  message: string;
  retryable: boolean;
};

type SourceResolver = {
  resolveDocument(document: { date: string; playlistRevision: string }): Promise<{
    date: string;
    playlistRevision: string;
    sources: unknown;
  }>;
};

function publicError(error: unknown): PublicError {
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

export function createDailyMusicHandler(service: MusicMetadataService) {
  if (!service || typeof service.getDaily !== 'function') {
    throw new TypeError('service must expose getDaily');
  }
  return async (_req: Request, res: Response) => {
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

export function createExternalSourcesHandler(service: MusicMetadataService, sourceResolver: SourceResolver) {
  if (!service || typeof service.getDaily !== 'function') {
    throw new TypeError('service must expose getDaily');
  }
  if (!sourceResolver || typeof sourceResolver.resolveDocument !== 'function') {
    throw new TypeError('sourceResolver must expose resolveDocument');
  }
  return async (_req: Request, res: Response) => {
    try {
      const document = await service.getDaily();
      // 检索失败逐曲吞掉（resolveDocument 内部已置 null），整体失败则降级为空映射，
      // 前端据此全部回退网易外链，不阻塞每日歌单主功能。
      const { date, playlistRevision, sources } = await sourceResolver.resolveDocument(document);
      res.setHeader('Cache-Control', SOURCES_CACHE_CONTROL);
      return res.json({ date, playlistRevision, sources });
    } catch (error) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).json({ error: publicError(error) });
    }
  };
}

export function createMusicMetadataRouter({
  service = createMusicMetadataService(),
  sourceResolver = createBilibiliSourceResolver(),
}: {
  service?: MusicMetadataService;
  sourceResolver?: SourceResolver;
} = {}): ExpressRouter {
  const router = express.Router();
  router.get('/daily', createDailyMusicHandler(service));
  router.get('/sources', createExternalSourcesHandler(service, sourceResolver));
  return router;
}
