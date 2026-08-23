import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const ALLOWED_SERVER_MUSIC_FILES = new Set([
  'server/music/capability.js',
  'server/music/scopeguard.js',
]);

const FORBIDDEN_IMPLEMENTATION_FILES = new Set([
  'src/stores/music.ts',
  'src/services/musicapi.ts',
  'src/services/musicplayerengine.ts',
  'src/types/music.ts',
  'src/views/admin/adminmusicview.vue',
]);

const MUSIC_MARKER_FILES = new Set([
  'server/index.js',
  'src/router/index.ts',
  'src/utils/topbar.ts',
  'src/utils/adminworkspace.ts',
  'src/components/layout/admintopbar.vue',
  'src/views/admin/admindashboardview.vue',
]);

const MUSIC_MARKER_PATTERN = /@music163\/ncm-cli|\/api\/(?:netease-)?music(?:\/|['"`])|(?:path|to|href)\s*:\s*['"]\/(?:admin-guanli\/)?music(?:\/|['"])|\b(?:admin)?music(?:view|player|route)\b|components[\\/]music|services[\\/]music(?:api|playerengine)|stores[\\/]music|types[\\/]music|(?:id|name|kind)\s*:\s*['"][^'"]*music/i;
const DEPENDENCY_SECTIONS = Object.freeze([
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies',
]);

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
  const serverMusicFiles = await listFiles(repoRoot, 'server/music');
  for (const relativePath of serverMusicFiles) {
    if (!ALLOWED_SERVER_MUSIC_FILES.has(relativePath.toLowerCase())) {
      addViolation(violations, 'forbidden-server-music-file', relativePath);
    }
  }

  const sourceFiles = await listFiles(repoRoot, 'src');
  for (const relativePath of sourceFiles) {
    const lowerPath = relativePath.toLowerCase();
    if (lowerPath.startsWith('src/components/music/') || FORBIDDEN_IMPLEMENTATION_FILES.has(lowerPath)) {
      addViolation(violations, 'forbidden-music-implementation-path', relativePath);
    }
  }

  const packageSource = await readOptionalFile(repoRoot, 'package.json');
  if (packageSource !== null) {
    const packageRecord = JSON.parse(packageSource);
    const hasForbiddenDependency = DEPENDENCY_SECTIONS.some((section) => (
      packageRecord[section]
        && typeof packageRecord[section] === 'object'
        && Object.hasOwn(packageRecord[section], '@music163/ncm-cli')
    ));
    if (hasForbiddenDependency) {
      addViolation(violations, 'forbidden-music-dependency', 'package.json');
    }
  }

  const markerCandidates = [...serverMusicFiles, ...sourceFiles, 'server/index.js'];
  const uniqueMarkerCandidates = [...new Set(markerCandidates)];
  for (const relativePath of uniqueMarkerCandidates) {
    if (!MUSIC_MARKER_FILES.has(relativePath.toLowerCase())) {
      continue;
    }
    const source = await readOptionalFile(repoRoot, relativePath);
    if (source !== null && MUSIC_MARKER_PATTERN.test(source)) {
      addViolation(violations, 'forbidden-music-marker', relativePath);
    }
  }

  return sortViolations(violations);
}

export function scopeGuardExitCode(violations) {
  if (!Array.isArray(violations)) {
    throw new TypeError('violations must be an array');
  }
  return violations.length === 0 ? 0 : 3;
}
