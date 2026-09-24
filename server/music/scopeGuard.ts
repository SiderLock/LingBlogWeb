import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export const MUSIC_STAGE0_SOURCE_ALLOWLIST = Object.freeze([
  'server/music/capability.ts',
  'server/music/capability.js',
  'server/music/capability.js',
  'server/music/scopeGuard.ts',
  'server/music/scopeGuard.js',
  'server/music/scopeGuard.js',
  'scripts/verify-music-capability.mjs',
  'scripts/verify-music-scope.mjs',
]);

const STAGE0_SOURCE_ALLOWLIST = new Set(
  MUSIC_STAGE0_SOURCE_ALLOWLIST.map((relativePath) => relativePath.toLowerCase()),
);
export const MUSIC_METADATA_SOURCE_ALLOWLIST = Object.freeze([
  'server/music/apiEnhancedAdapter.ts',
  'server/music/apiEnhancedAdapter.js',
  'server/music/apiEnhancedAdapter.js',
  'server/music/normalize.ts',
  'server/music/normalize.js',
  'server/music/normalize.js',
  'server/music/cache.ts',
  'server/music/cache.js',
  'server/music/cache.js',
  'server/music/service.ts',
  'server/music/service.js',
  'server/music/service.js',
  'server/music/scheduler.ts',
  'server/music/scheduler.js',
  'server/music/scheduler.js',
  'server/music/router.ts',
  'server/music/router.js',
  'server/music/router.js',
  // B 站官方外嵌声源解析：公开检索接口 + player.bilibili.com 外链，
  // 与网易外链同属"公开外部 URL"范畴，不做任何媒体直链转发。
  'server/music/bilibiliSource.ts',
  'server/music/bilibiliSource.js',
  'server/music/bilibiliSource.js',
  'server/index.ts',
  'server/index.js',
  'server/index.js',
  'src/components/layout/MusicDailyPill.vue',
  'src/components/layout/SiteTopBar.vue',
  'src/utils/musicMetadata.ts',
  'src/services/api.ts',
  'src/types/models.ts',
]);
const METADATA_SOURCE_ALLOWLIST = new Set(
  MUSIC_METADATA_SOURCE_ALLOWLIST.map((relativePath) => relativePath.toLowerCase()),
);
const SOURCE_SCAN_ROOTS = Object.freeze(['src', 'server', 'scripts']);
const FORBIDDEN_IMPLEMENTATION_FILES = new Set([
  'src/stores/music.ts',
  'src/services/musicapi.ts',
  'src/services/musicplayerengine.ts',
  'src/types/music.ts',
  'src/views/admin/adminmusicview.vue',
]);
const DEPENDENCY_SECTIONS = Object.freeze([
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies',
]);

const IMPLEMENTATION_FILE_NAME_PATTERN = /music|playback|(?:audio|media|sound|listen|player|stream|song|track)[-_.]?(?:stream|player|proxy|engine|resolver|service|api|store|controller|controls?|view)/i;
const MEDIA_SEMANTIC_PATH_PATTERN = /music|audio|sound|listen|playback|player|stream|song|track/i;
const PROVIDER_SOURCE_PATTERN = /@music163\/ncm-cli|@neteasecloudmusicapienhanced|NeteaseCloudMusicApiEnhanced|NetEase\s+Cloud\s+Music|developer\.music\.163\.com|music\.163\.com|NetEase\/skills/i;
const IMPLEMENTATION_IMPORT_PATTERN = /(?:\bfrom\s*|\bimport\s*\(|\brequire\s*\()\s*['"][^'"]*(?:music|ncm|netease|playback|howler|(?:audio|media|sound|listen|player|stream|song|track)[-_.]?(?:stream|player|proxy|engine|resolver|service|api|store|controller|controls?))[^'"]*['"]/i;
const IMPLEMENTATION_ROUTE_PATTERN = /\/(?:api|admin-guanli)\/(?:audio|sound|listen|music|ncm|netease|songs?|tracks?|playback|player|stream)(?:\/|['"`])|\/api\/media\/(?:audio|sound|listen|music|songs?|tracks?|playback|player|stream)(?:\/|['"`])/i;
const IMPLEMENTATION_IDENTIFIER_PATTERN = /\b(?:use|global|admin)?music(?:player|view|route|api|store|service|engine|proxy|controller|resolver)\b|\bplayback(?:controls?|player|engine|service|store|controller|route|view)\b|\b(?:audio|media)[-_.]?(?:stream|player|proxy|engine|resolver|service|api|controller)\b|\bsignedMediaUrl\b|\bnew\s+Audio\s*\(|\b(?:AudioContext|HTMLAudioElement)\b/i;
const HOWLER_IMPORT_PATTERN = /(?:\bfrom\s*|\bimport\s*\(|\brequire\s*\()\s*['"]howler['"]/i;
const HOWL_CONSTRUCTION_PATTERN = /\bnew\s+Howl\s*\(/;
const HTML_AUDIO_PATTERN = /<audio(?:\s|\/?>)/i;
const CREATE_AUDIO_ELEMENT_PATTERN = /\bcreateElement\s*\(\s*['"]audio['"]\s*\)/i;
const ELEMENT_PLAY_PATTERN = /\b[A-Za-z_$][\w$]*(?:\?\.)?\.play\s*\(/;
const OUTBOUND_FETCH_PATTERN = /\bfetch\s*\(/;
const OUTBOUND_AXIOS_PATTERN = /\baxios(?:\s*\.\s*(?:get|request)|\s*)\s*\(/i;
const UNDICI_IMPORT_PATTERN = /(?:\bfrom\s*|\brequire\s*\()\s*['"]undici['"]/i;
const UNDICI_REQUEST_PATTERN = /\b(?:request|fetch)\s*\(/;
const STREAM_TRANSFER_PATTERN = /\.pipe\s*\(|\.arrayBuffer\s*\(|\bresponseType\s*:\s*['"]stream['"]|\bReadable\.fromWeb\s*\(/i;
const AUDIO_MEDIA_TYPE_SIGNAL_PATTERN = /['"](?:Content-Type|Accept)['"][^\r\n]{0,120}['"]audio\/[A-Za-z0-9.+-]+['"]/i;
const BYTE_RANGE_HEADER_PATTERN = /\b(?:setHeader|getHeader|header|get)\s*\(\s*['"](?:Accept-Ranges|Content-Range|Range)['"]|\bheaders?\s*\[\s*['"](?:Accept-Ranges|Content-Range|Range)['"]\s*\]/i;
const MUSIC_DEPENDENCY_PATTERN = /@music163\/ncm-cli|@neteasecloudmusicapienhanced|(?:^|[\s/:@-])(?:netease|ncm)(?:[\s/:@-]|$)|(?:^|[\s/:@-])music(?:[\s/:@-]|$)/i;
const STREAM_ROUTE_PATTERN = /\/api\/music\/(?:stream|check|play|pause|resume|seek|volume|queue|media)(?:\/|['"`])/i;

function toRepositoryPath(value) {
  return value.split(path.sep).join('/');
}

async function listFiles(root, relativeDirectory) {
  const absoluteDirectory = path.join(root, relativeDirectory);
  let entries;
  try {
    entries = await readdir(absoluteDirectory, { withFileTypes: true });
  } catch (error) {
    if (error && (error as any).code === 'ENOENT') {
      return [];
    }
    throw error;
  }

  const files: string[] = [];
  for (const entry of entries) {
    const relativePath = path.join(relativeDirectory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listFiles(root, relativePath));
    } else {
      files.push(toRepositoryPath(relativePath));
    }
  }
  return files;
}

async function readOptionalFile(root, relativePath) {
  try {
    return await readFile(path.join(root, relativePath), 'utf8');
  } catch (error) {
    if (error && (error as any).code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

function addViolation(violations, rule, relativePath) {
  violations.push({ rule, path: relativePath });
}

function sortViolations(violations) {
  return violations.sort((left, right) => (
    left.path.localeCompare(right.path, 'en') || left.rule.localeCompare(right.rule, 'en')
  ));
}

function isMusicImplementationPath(relativePath) {
  const lowerPath = relativePath.toLowerCase();
  if (FORBIDDEN_IMPLEMENTATION_FILES.has(lowerPath)) {
    return true;
  }
  if (/(?:^|\/)music(?:\/|$)/i.test(relativePath)) {
    return true;
  }
  return IMPLEMENTATION_FILE_NAME_PATTERN.test(path.posix.basename(relativePath));
}

function containsNativeAudioBehavior(source) {
  return HTML_AUDIO_PATTERN.test(source)
    || CREATE_AUDIO_ELEMENT_PATTERN.test(source)
    || /\bnew\s+Audio\s*\(/i.test(source)
    || /\b(?:AudioContext|webkitAudioContext|HTMLAudioElement)\b/i.test(source);
}

function containsServerMediaRelay(source, relativePath) {
  if (!relativePath.toLowerCase().startsWith('server/')) {
    return false;
  }

  const hasOutboundRequest = OUTBOUND_FETCH_PATTERN.test(source)
    || OUTBOUND_AXIOS_PATTERN.test(source)
    || (UNDICI_IMPORT_PATTERN.test(source) && UNDICI_REQUEST_PATTERN.test(source));
  const hasMediaSignal = AUDIO_MEDIA_TYPE_SIGNAL_PATTERN.test(source)
    || BYTE_RANGE_HEADER_PATTERN.test(source)
    || IMPLEMENTATION_ROUTE_PATTERN.test(source);

  return hasOutboundRequest
    && STREAM_TRANSFER_PATTERN.test(source)
    && hasMediaSignal;
}

function containsMusicImplementationMarker(source, relativePath) {
  return PROVIDER_SOURCE_PATTERN.test(source)
    || IMPLEMENTATION_IMPORT_PATTERN.test(source)
    || IMPLEMENTATION_ROUTE_PATTERN.test(source)
    || IMPLEMENTATION_IDENTIFIER_PATTERN.test(source)
    || containsNativeAudioBehavior(source)
    || (ELEMENT_PLAY_PATTERN.test(source) && MEDIA_SEMANTIC_PATH_PATTERN.test(relativePath))
    || containsServerMediaRelay(source, relativePath)
    || (HOWLER_IMPORT_PATTERN.test(source) && HOWL_CONSTRUCTION_PATTERN.test(source));
}

function containsForbiddenStreamMarker(source, relativePath) {
  return containsNativeAudioBehavior(source)
    || containsServerMediaRelay(source, relativePath)
    || HOWLER_IMPORT_PATTERN.test(source)
    || HOWL_CONSTRUCTION_PATTERN.test(source)
    || STREAM_ROUTE_PATTERN.test(source)
    || IMPLEMENTATION_IDENTIFIER_PATTERN.test(source)
    || (ELEMENT_PLAY_PATTERN.test(source) && MEDIA_SEMANTIC_PATH_PATTERN.test(relativePath));
}

// 迁移到自托管 api-enhanced HTTP 服务后，项目不再依赖任何 npm 音乐包：
// 任何音乐/网易相关依赖一律视为违规（不再有精确版本豁免）。
function hasForbiddenMusicDependency(packageRecord) {
  return DEPENDENCY_SECTIONS.some((section) => {
    const dependencies = packageRecord[section];
    if (!dependencies || typeof dependencies !== 'object' || Array.isArray(dependencies)) {
      return false;
    }
    return Object.entries(dependencies).some(([name, specifier]) => (
      MUSIC_DEPENDENCY_PATTERN.test(name)
      || (typeof specifier === 'string' && MUSIC_DEPENDENCY_PATTERN.test(specifier))
    ));
  });
}

export async function findMusicScopeViolations({
  repoRoot,
  capabilityStatus,
  metadataStatus = capabilityStatus,
  streamStatus = capabilityStatus,
}) {
  if (capabilityStatus === 'passed') {
    return [];
  }
  if (capabilityStatus !== 'blocked') {
    throw new TypeError('capabilityStatus must be passed or blocked');
  }
  if (typeof repoRoot !== 'string' || repoRoot.trim() === '') {
    throw new TypeError('repoRoot must be a non-empty path');
  }
  if (metadataStatus !== 'passed' && metadataStatus !== 'blocked') {
    throw new TypeError('metadataStatus must be passed or blocked');
  }
  if (streamStatus !== 'passed' && streamStatus !== 'blocked') {
    throw new TypeError('streamStatus must be passed or blocked');
  }
  if (streamStatus === 'passed') {
    return [];
  }

  const violations = [];
  const sourceFiles = (
    await Promise.all(SOURCE_SCAN_ROOTS.map((root) => listFiles(repoRoot, root)))
  ).flat();

  for (const relativePath of sourceFiles) {
    const lowerPath = relativePath.toLowerCase();
    if (STAGE0_SOURCE_ALLOWLIST.has(lowerPath)) {
      continue;
    }

    if (metadataStatus === 'passed' && METADATA_SOURCE_ALLOWLIST.has(lowerPath)) {
      const source = await readOptionalFile(repoRoot, relativePath);
      if (source !== null && containsForbiddenStreamMarker(source, relativePath)) {
        addViolation(violations, 'forbidden-stream-marker', relativePath);
      }
      continue;
    }

    if (lowerPath.startsWith('server/music/')) {
      addViolation(violations, 'forbidden-server-music-file', relativePath);
      continue;
    }
    if (isMusicImplementationPath(relativePath)) {
      addViolation(violations, 'forbidden-music-implementation-path', relativePath);
      continue;
    }

    const source = await readOptionalFile(repoRoot, relativePath);
    if (source !== null && containsMusicImplementationMarker(source, relativePath)) {
      addViolation(violations, 'forbidden-music-marker', relativePath);
    }
  }

  const packageSource = await readOptionalFile(repoRoot, 'package.json');
  if (packageSource !== null && hasForbiddenMusicDependency(JSON.parse(packageSource))) {
    addViolation(violations, 'forbidden-music-dependency', 'package.json');
  }

  return sortViolations(violations);
}

export function scopeGuardExitCode(violations: Array<{ rule?: string }>): number {
  if (!Array.isArray(violations)) {
    throw new TypeError('violations must be an array');
  }
  return violations.length === 0 ? 0 : 3;
}
