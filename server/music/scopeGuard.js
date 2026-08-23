import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export const MUSIC_STAGE0_SOURCE_ALLOWLIST = Object.freeze([
  'server/music/capability.js',
  'server/music/scopeGuard.js',
  'scripts/verify-music-capability.mjs',
  'scripts/verify-music-scope.mjs',
]);

const STAGE0_SOURCE_ALLOWLIST = new Set(
  MUSIC_STAGE0_SOURCE_ALLOWLIST.map((relativePath) => relativePath.toLowerCase()),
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

const IMPLEMENTATION_FILE_NAME_PATTERN = /music|playback|(?:audio|media)[-_.]?(?:stream|player|proxy|engine|resolver|service|api|store|controller)/i;
const PROVIDER_SOURCE_PATTERN = /@music163\/ncm-cli|NetEase\s+Cloud\s+Music|developer\.music\.163\.com|music\.163\.com|NetEase\/skills/i;
const IMPLEMENTATION_IMPORT_PATTERN = /(?:\bfrom\s*|\bimport\s*\(|\brequire\s*\()\s*['"][^'"]*(?:music|ncm|netease|playback|howler|(?:audio|media)[-_.]?(?:stream|player|proxy|engine|resolver))[^'"]*['"]/i;
const IMPLEMENTATION_ROUTE_PATTERN = /\/(?:api|admin-guanli)\/(?:audio|sound|music|ncm|netease|songs?|tracks?|playback|player|stream)(?:\/|['"`])|\/api\/media\/(?:audio|music|songs?|tracks?|playback|player|stream)(?:\/|['"`])/i;
const IMPLEMENTATION_IDENTIFIER_PATTERN = /\b(?:use|global|admin)?music(?:player|view|route|api|store|service|engine|proxy|controller|resolver)\b|\bplayback(?:controls?|player|engine|service|store|controller|route|view)\b|\b(?:audio|media)[-_.]?(?:stream|player|proxy|engine|resolver|service|api|controller)\b|\bsignedMediaUrl\b|\bnew\s+Audio\s*\(|\b(?:AudioContext|HTMLAudioElement)\b/i;
const HOWLER_IMPORT_PATTERN = /(?:\bfrom\s*|\bimport\s*\(|\brequire\s*\()\s*['"]howler['"]/i;
const HOWL_CONSTRUCTION_PATTERN = /\bnew\s+Howl\s*\(/;
const MUSIC_DEPENDENCY_PATTERN = /@music163\/ncm-cli|(?:^|[\s/:@-])(?:netease|ncm)(?:[\s/:@-]|$)|(?:^|[\s/:@-])music(?:[\s/:@-]|$)/i;

function toRepositoryPath(value) {
  return value.split(path.sep).join('/');
}

async function listFiles(root, relativeDirectory) {
  const absoluteDirectory = path.join(root, relativeDirectory);
  let entries;
  try {
    entries = await readdir(absoluteDirectory, { withFileTypes: true });
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return [];
    }
    throw error;
  }

  const files = [];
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
    if (error && error.code === 'ENOENT') {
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

function containsMusicImplementationMarker(source) {
  return PROVIDER_SOURCE_PATTERN.test(source)
    || IMPLEMENTATION_IMPORT_PATTERN.test(source)
    || IMPLEMENTATION_ROUTE_PATTERN.test(source)
    || IMPLEMENTATION_IDENTIFIER_PATTERN.test(source)
    || (HOWLER_IMPORT_PATTERN.test(source) && HOWL_CONSTRUCTION_PATTERN.test(source));
}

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

export async function findMusicScopeViolations({ repoRoot, capabilityStatus }) {
  if (capabilityStatus === 'passed') {
    return [];
  }
  if (capabilityStatus !== 'blocked') {
    throw new TypeError('capabilityStatus must be passed or blocked');
  }
  if (typeof repoRoot !== 'string' || repoRoot.trim() === '') {
    throw new TypeError('repoRoot must be a non-empty path');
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

    if (lowerPath.startsWith('server/music/')) {
      addViolation(violations, 'forbidden-server-music-file', relativePath);
      continue;
    }
    if (isMusicImplementationPath(relativePath)) {
      addViolation(violations, 'forbidden-music-implementation-path', relativePath);
      continue;
    }

    const source = await readOptionalFile(repoRoot, relativePath);
    if (source !== null && containsMusicImplementationMarker(source)) {
      addViolation(violations, 'forbidden-music-marker', relativePath);
    }
  }

  const packageSource = await readOptionalFile(repoRoot, 'package.json');
  if (packageSource !== null && hasForbiddenMusicDependency(JSON.parse(packageSource))) {
    addViolation(violations, 'forbidden-music-dependency', 'package.json');
  }

  return sortViolations(violations);
}

export function scopeGuardExitCode(violations) {
  if (!Array.isArray(violations)) {
    throw new TypeError('violations must be an array');
  }
  return violations.length === 0 ? 0 : 3;
}
