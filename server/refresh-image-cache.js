import { getImageCacheManifestPath, initializeImageCache, refreshImageCache } from './image-cache.js';

await initializeImageCache();
const summary = await refreshImageCache({ force: process.argv.includes('--force') });
console.log(`[image-cache] 清单位置: ${getImageCacheManifestPath()}`);
console.log(`[image-cache] 执行结果: ${JSON.stringify(summary)}`);
