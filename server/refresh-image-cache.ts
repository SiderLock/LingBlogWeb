// @ts-nocheck — JS→TS 迁移阶段暂不收紧隐式 any；后续按模块补类型
import { getImageCacheManifestPath, initializeImageCache, refreshImageCache } from './image-cache.ts';

await initializeImageCache();
const summary = await refreshImageCache({ force: process.argv.includes('--force') });
console.log(`[image-cache] 清单位置: ${getImageCacheManifestPath()}`);
console.log(`[image-cache] 执行结果: ${JSON.stringify(summary)}`);
