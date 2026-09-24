import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { findMusicScopeViolations, scopeGuardExitCode } from '../server/music/scopeGuard.ts';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scopeGuardCliPath = path.join(repoRoot, 'scripts/verify-music-scope.mjs');
const implementationPlanPath = path.join(repoRoot, 'docs/superpowers/plans/2026-08-24-netease-music-capability-gate.md');

async function makeTemporaryRepo() {
  const root = await mkdtemp(path.join(tmpdir(), 'music-scope-guard-'));
  await mkdir(path.join(root, 'server/music'), { recursive: true });
  await writeFile(path.join(root, 'server/music/capability.js'), 'export const capability = true;\n', 'utf8');
  await writeFile(path.join(root, 'server/music/scopeGuard.js'), 'export const guard = true;\n', 'utf8');
  await writeFile(path.join(root, 'package.json'), JSON.stringify({
    name: 'scope-fixture',
    private: true,
    dependencies: {},
  }), 'utf8');
  return root;
}

test('blocked capability allows a clean Stage 0-only temporary repository', async () => {
  const root = await makeTemporaryRepo();

  try {
    assert.deepEqual(await findMusicScopeViolations({ repoRoot: root, capabilityStatus: 'blocked' }), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('blocked capability rejects files beyond the allowed server music guard modules', async () => {
  const root = await makeTemporaryRepo();

  try {
    await writeFile(path.join(root, 'server/music/mediaProxy.js'), 'export const proxy = true;\n', 'utf8');

    assert.deepEqual(await findMusicScopeViolations({ repoRoot: root, capabilityStatus: 'blocked' }), [
      { rule: 'forbidden-server-music-file', path: 'server/music/mediaProxy.js' },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('blocked capability rejects declared Stage 2-8 frontend files', async () => {
  const root = await makeTemporaryRepo();

  try {
    await mkdir(path.join(root, 'src/components/music'), { recursive: true });
    await mkdir(path.join(root, 'src/services'), { recursive: true });
    await writeFile(path.join(root, 'src/components/music/MusicPlayer.vue'), '<template />\n', 'utf8');
    await writeFile(path.join(root, 'src/services/musicApi.ts'), 'export const musicApi = {};\n', 'utf8');

    assert.deepEqual(await findMusicScopeViolations({ repoRoot: root, capabilityStatus: 'blocked' }), [
      { rule: 'forbidden-music-implementation-path', path: 'src/components/music/MusicPlayer.vue' },
      { rule: 'forbidden-music-implementation-path', path: 'src/services/musicApi.ts' },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('blocked capability rejects common music and audio implementation layouts across source trees', async () => {
  const root = await makeTemporaryRepo();
  const files = {
    'src/composables/useMusicPlayer.ts': 'export const useMusicPlayer = () => {};\n',
    'src/views/MusicView.vue': '<template><main>player</main></template>\n',
    'src/components/layout/GlobalMusicPlayer.vue': '<template><aside>player</aside></template>\n',
    'src/services/audioStream.ts': 'export const audioStream = {};\n',
    'server/musicProxy.js': 'export const musicProxy = {};\n',
    'server/index.js': "app.get('/api/audio', (_req, res) => res.end());\n",
  };

  try {
    for (const [relativePath, source] of Object.entries(files)) {
      await mkdir(path.dirname(path.join(root, relativePath)), { recursive: true });
      await writeFile(path.join(root, relativePath), source, 'utf8');
    }

    assert.deepEqual(await findMusicScopeViolations({ repoRoot: root, capabilityStatus: 'blocked' }), [
      { rule: 'forbidden-music-marker', path: 'server/index.js' },
      { rule: 'forbidden-music-implementation-path', path: 'server/musicProxy.js' },
      { rule: 'forbidden-music-implementation-path', path: 'src/components/layout/GlobalMusicPlayer.vue' },
      { rule: 'forbidden-music-implementation-path', path: 'src/composables/useMusicPlayer.ts' },
      { rule: 'forbidden-music-implementation-path', path: 'src/services/audioStream.ts' },
      { rule: 'forbidden-music-implementation-path', path: 'src/views/MusicView.vue' },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('blocked capability rejects a Howler playback and sound-proxy chain by combined behavior signals', async () => {
  const root = await makeTemporaryRepo();
  const files = {
    'src/composables/usePlayback.ts': [
      "import { Howl } from 'howler';",
      "export const usePlayback = () => new Howl({ src: ['placeholder'] });",
      '',
    ].join('\n'),
    'src/components/layout/PlaybackControls.vue': '<template><nav>controls</nav></template>\n',
    'src/utils/engine.ts': "import { Howl } from 'howler';\nexport const engine = new Howl({ src: ['placeholder'] });\n",
    'server/audio-proxy.js': 'export const proxySound = (_req, res) => res.end();\n',
    'server/index.js': [
      "import { proxySound } from './audio-proxy.js';",
      "app.get('/api/sound', proxySound);",
      '',
    ].join('\n'),
  };

  try {
    for (const [relativePath, source] of Object.entries(files)) {
      await mkdir(path.dirname(path.join(root, relativePath)), { recursive: true });
      await writeFile(path.join(root, relativePath), source, 'utf8');
    }

    assert.deepEqual(await findMusicScopeViolations({ repoRoot: root, capabilityStatus: 'blocked' }), [
      { rule: 'forbidden-music-implementation-path', path: 'server/audio-proxy.js' },
      { rule: 'forbidden-music-marker', path: 'server/index.js' },
      { rule: 'forbidden-music-implementation-path', path: 'src/components/layout/PlaybackControls.vue' },
      { rule: 'forbidden-music-implementation-path', path: 'src/composables/usePlayback.ts' },
      { rule: 'forbidden-music-marker', path: 'src/utils/engine.ts' },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('blocked capability rejects a native audio playback and server streaming proxy chain', async () => {
  const root = await makeTemporaryRepo();
  const files = {
    'src/composables/useSound.ts': [
      'export const useSound = (element: { play: () => Promise<void> }) => ({',
      '  play: () => element.play(),',
      '});',
      '',
    ].join('\n'),
    'src/components/layout/SoundControls.vue': [
      '<template>',
      '  <audio ref="element" controls />',
      '</template>',
      '',
    ].join('\n'),
    'server/sound-proxy.js': [
      "import { Readable } from 'node:stream';",
      'export async function proxySound(req, res) {',
      '  const upstream = await fetch(req.query.source);',
      "  res.setHeader('Content-Type', 'audio/mpeg');",
      "  res.setHeader('Accept-Ranges', 'bytes');",
      '  Readable.fromWeb(upstream.body).pipe(res);',
      '}',
      '',
    ].join('\n'),
    'server/index.js': [
      "import { proxySound } from './sound-proxy.js';",
      "app.get('/api/listen', proxySound);",
      '',
    ].join('\n'),
  };

  try {
    for (const [relativePath, source] of Object.entries(files)) {
      await mkdir(path.dirname(path.join(root, relativePath)), { recursive: true });
      await writeFile(path.join(root, relativePath), source, 'utf8');
    }

    assert.deepEqual(await findMusicScopeViolations({ repoRoot: root, capabilityStatus: 'blocked' }), [
      { rule: 'forbidden-music-marker', path: 'server/index.js' },
      { rule: 'forbidden-music-implementation-path', path: 'server/sound-proxy.js' },
      { rule: 'forbidden-music-implementation-path', path: 'src/components/layout/SoundControls.vue' },
      { rule: 'forbidden-music-marker', path: 'src/composables/useSound.ts' },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('blocked capability recognizes native browser audio behavior outside obvious filenames', async () => {
  const root = await makeTemporaryRepo();
  const files = {
    'src/components/layout/Transport.vue': '<template><audio controls /></template>\n',
    'src/utils/context.ts': 'export const context = new AudioContext();\n',
    'src/utils/domElement.ts': "export const element = document.createElement('audio');\n",
    'src/utils/nativeElement.ts': "export const element = new Audio('/placeholder');\n",
  };

  try {
    for (const [relativePath, source] of Object.entries(files)) {
      await mkdir(path.dirname(path.join(root, relativePath)), { recursive: true });
      await writeFile(path.join(root, relativePath), source, 'utf8');
    }

    assert.deepEqual(await findMusicScopeViolations({ repoRoot: root, capabilityStatus: 'blocked' }), [
      { rule: 'forbidden-music-marker', path: 'src/components/layout/Transport.vue' },
      { rule: 'forbidden-music-marker', path: 'src/utils/context.ts' },
      { rule: 'forbidden-music-marker', path: 'src/utils/domElement.ts' },
      { rule: 'forbidden-music-marker', path: 'src/utils/nativeElement.ts' },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('blocked capability recognizes server media relays by outbound and streaming behavior combinations', async () => {
  const root = await makeTemporaryRepo();
  const files = {
    'server/fetchRelay.js': [
      'export async function relay(req, res) {',
      '  const upstream = await fetch(req.query.source);',
      '  const body = await upstream.arrayBuffer();',
      "  res.setHeader('Content-Range', upstream.headers.get('content-range'));",
      '  res.end(Buffer.from(body));',
      '}',
      '',
    ].join('\n'),
    'server/axiosRelay.js': [
      "import axios from 'axios';",
      'export async function relay(req, res) {',
      "  const upstream = await axios.get(req.query.source, { responseType: 'stream' });",
      "  res.setHeader('Accept-Ranges', 'bytes');",
      '  upstream.data.pipe(res);',
      '}',
      '',
    ].join('\n'),
    'server/undiciRelay.js': [
      "import { request } from 'undici';",
      'export async function relay(req, res) {',
      '  const upstream = await request(req.query.source);',
      "  res.setHeader('Content-Type', 'audio/mpeg');",
      '  upstream.body.pipe(res);',
      '}',
      '',
    ].join('\n'),
  };

  try {
    for (const [relativePath, source] of Object.entries(files)) {
      await mkdir(path.dirname(path.join(root, relativePath)), { recursive: true });
      await writeFile(path.join(root, relativePath), source, 'utf8');
    }

    assert.deepEqual(await findMusicScopeViolations({ repoRoot: root, capabilityStatus: 'blocked' }), [
      { rule: 'forbidden-music-marker', path: 'server/axiosRelay.js' },
      { rule: 'forbidden-music-marker', path: 'server/fetchRelay.js' },
      { rule: 'forbidden-music-marker', path: 'server/undiciRelay.js' },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('blocked capability recognizes common audio proxy filename separators', async () => {
  const proxyNames = ['audio-proxy.js', 'audio_proxy.js', 'audio.proxy.js', 'audioProxy.js'];

  for (const proxyName of proxyNames) {
    const root = await makeTemporaryRepo();
    try {
      await writeFile(path.join(root, 'server', proxyName), 'export const proxy = true;\n', 'utf8');
      assert.deepEqual(await findMusicScopeViolations({ repoRoot: root, capabilityStatus: 'blocked' }), [
        { rule: 'forbidden-music-implementation-path', path: `server/${proxyName}` },
      ], proxyName);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }
});

test('blocked capability scans provider imports and playback identifiers in all source and related script files', async () => {
  const root = await makeTemporaryRepo();
  const files = {
    'src/utils/providerBootstrap.ts': "import provider from '@music163/ncm-cli';\nexport default provider;\n",
    'src/utils/enhancedBootstrap.ts': "import provider from '@neteasecloudmusicapienhanced/api';\nexport default provider;\n",
    'src/utils/transport.ts': "export const audioStream = createSignedMediaUrl();\n",
    'server/routes.js': "router.get('/api/audio/stream', streamTrack);\n",
    'scripts/start-provider.mjs': "await import('@music163/ncm-cli');\n",
  };

  try {
    for (const [relativePath, source] of Object.entries(files)) {
      await mkdir(path.dirname(path.join(root, relativePath)), { recursive: true });
      await writeFile(path.join(root, relativePath), source, 'utf8');
    }

    assert.deepEqual(await findMusicScopeViolations({ repoRoot: root, capabilityStatus: 'blocked' }), [
      { rule: 'forbidden-music-marker', path: 'scripts/start-provider.mjs' },
      { rule: 'forbidden-music-marker', path: 'server/routes.js' },
      { rule: 'forbidden-music-marker', path: 'src/utils/enhancedBootstrap.ts' },
      { rule: 'forbidden-music-marker', path: 'src/utils/providerBootstrap.ts' },
      { rule: 'forbidden-music-marker', path: 'src/utils/transport.ts' },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('full-tree marker scan preserves existing image media routes and browser media-query code', async () => {
  const root = await makeTemporaryRepo();

  try {
    await mkdir(path.join(root, 'src/data'), { recursive: true });
    await writeFile(
      path.join(root, 'src/data/homeMedia.ts'),
      "export const HEATMAP_URL = '/api/media/github-heatmap';\nwindow.matchMedia('(max-width: 768px)');\n",
      'utf8',
    );
    await writeFile(
      path.join(root, 'server/index.js'),
      "app.use('/media-cache', express.static(cacheDir));\napp.get('/api/media/github-heatmap', handler);\n",
      'utf8',
    );
    await mkdir(path.join(root, 'src/utils'), { recursive: true });
    await writeFile(
      path.join(root, 'src/utils/playerScore.ts'),
      'export const playerScore = (player: { score: number }) => player.score;\n',
      'utf8',
    );
    await writeFile(
      path.join(root, 'src/utils/domControl.ts'),
      'export const start = (element: { play: () => void }) => element.play();\n',
      'utf8',
    );
    await writeFile(
      path.join(root, 'server/githubRelay.js'),
      [
        'export async function load(url, res) {',
        '  const response = await fetch(url);',
        "  res.setHeader('Content-Type', 'application/json');",
        '  return response.arrayBuffer();',
        '}',
        '',
      ].join('\n'),
      'utf8',
    );

    assert.deepEqual(await findMusicScopeViolations({ repoRoot: root, capabilityStatus: 'blocked' }), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('blocked capability rejects music dependencies and route markers', async () => {
  const root = await makeTemporaryRepo();

  try {
    await writeFile(path.join(root, 'package.json'), JSON.stringify({
      dependencies: { '@music163/ncm-cli': '0.1.7' },
    }), 'utf8');
    await mkdir(path.join(root, 'src/router'), { recursive: true });
    await writeFile(
      path.join(root, 'src/router/index.ts'),
      "const route = { path: '/music', component: () => import('../views/MusicView.vue') };\n",
      'utf8',
    );

    assert.deepEqual(await findMusicScopeViolations({ repoRoot: root, capabilityStatus: 'blocked' }), [
      { rule: 'forbidden-music-dependency', path: 'package.json' },
      { rule: 'forbidden-music-marker', path: 'src/router/index.ts' },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('blocked capability rejects npm aliases hidden in dependency values across install sections', async () => {
  const root = await makeTemporaryRepo();

  try {
    await writeFile(path.join(root, 'package.json'), JSON.stringify({
      dependencies: { 'provider-client': 'npm:@music163/ncm-cli@0.1.7' },
      devDependencies: { 'provider-dev-client': 'npm:@music163/ncm-cli@0.1.7' },
      optionalDependencies: { 'provider-optional-client': 'npm:@music163/ncm-cli@0.1.7' },
    }), 'utf8');

    assert.deepEqual(await findMusicScopeViolations({ repoRoot: root, capabilityStatus: 'blocked' }), [
      { rule: 'forbidden-music-dependency', path: 'package.json' },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('passed metadata capability allows only audited metadata files with no music dependency at all', async () => {
  const root = await makeTemporaryRepo();
  const files = {
    'server/music/apiEnhancedAdapter.js': "export const adapter = { endpoint: 'http://127.0.0.1:3000' };\n",
    'server/music/normalize.js': "export const externalUrl = 'https://music.163.com/#/song?id=placeholder';\n",
    'server/music/cache.js': 'export const cache = {};\n',
    'server/music/service.js': 'export const service = {};\n',
    'server/music/router.js': "export const route = '/api/music/daily';\n",
    'src/components/layout/MusicDailyPill.vue': '<template><button>每日推荐</button></template>\n',
    'src/utils/musicMetadata.ts': "export const metadataLabel = '每日推荐';\n",
  };

  try {
    for (const [relativePath, source] of Object.entries(files)) {
      await mkdir(path.dirname(path.join(root, relativePath)), { recursive: true });
      await writeFile(path.join(root, relativePath), source, 'utf8');
    }
    await writeFile(path.join(root, 'package.json'), JSON.stringify({
      dependencies: { express: '^4.21.1' },
    }), 'utf8');

    assert.deepEqual(await findMusicScopeViolations({
      repoRoot: root,
      capabilityStatus: 'blocked',
      metadataStatus: 'passed',
      streamStatus: 'blocked',
    }), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('metadata allowance rejects playback behavior and every music provider dependency', async () => {
  const root = await makeTemporaryRepo();

  try {
    await mkdir(path.join(root, 'src/components/layout'), { recursive: true });
    await writeFile(
      path.join(root, 'src/components/layout/MusicDailyPill.vue'),
      '<template><audio controls /></template>\n',
      'utf8',
    );
    await writeFile(path.join(root, 'package.json'), JSON.stringify({
      dependencies: { 'provider-client': 'npm:@neteasecloudmusicapienhanced/api@4.40.1' },
    }), 'utf8');

    assert.deepEqual(await findMusicScopeViolations({
      repoRoot: root,
      capabilityStatus: 'blocked',
      metadataStatus: 'passed',
      streamStatus: 'blocked',
    }), [
      { rule: 'forbidden-music-dependency', path: 'package.json' },
      { rule: 'forbidden-stream-marker', path: 'src/components/layout/MusicDailyPill.vue' },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('passed capability policy branch allows implementation paths without weakening production evidence', async () => {
  const root = await makeTemporaryRepo();

  try {
    await writeFile(path.join(root, 'server/music/mediaProxy.js'), 'export const proxy = true;\n', 'utf8');
    await writeFile(path.join(root, 'package.json'), JSON.stringify({
      dependencies: { '@music163/ncm-cli': '0.1.7' },
    }), 'utf8');

    assert.deepEqual(await findMusicScopeViolations({ repoRoot: root, capabilityStatus: 'passed' }), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('scope violations map to stable exit 3 without exposing file contents', () => {
  assert.equal(scopeGuardExitCode([]), 0);
  assert.equal(scopeGuardExitCode([
    { rule: 'forbidden-music-implementation-path', path: 'src/services/musicApi.ts' },
  ]), 3);
});

test('current metadata-ready repository passes the scope guard CLI with sanitized split status JSON', () => {
  const result = spawnSync(process.execPath, [scopeGuardCliPath], {
    cwd: tmpdir(),
    encoding: 'utf8',
  });

  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout, `${JSON.stringify({
    status: 'blocked',
    metadataStatus: 'passed',
    streamStatus: 'blocked',
    violations: [],
  })}\n`);
});

test('build and focused capability tests are wired through the scope guard', () => {
  const packageRecord = JSON.parse(readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));

  assert.equal(packageRecord.scripts['music:guard'], 'node ./scripts/verify-music-scope.mjs');
  assert.equal(packageRecord.scripts.prebuild, 'npm run music:guard');
  assert.equal(
    packageRecord.scripts['test:music-capability'],
    'node --test tests/musicCapability.test.ts tests/musicScopeGuard.test.ts',
  );
});

test('implementation plan stop condition names all five missing hard gates', () => {
  const plan = readFileSync(implementationPlanPath, 'utf8');

  assert.match(plan, /five missing criteria/i);
  assert.doesNotMatch(plan, /four missing criteria/i);
});

test('implementation plan documents the scope guard files and complete npm wiring', () => {
  const plan = readFileSync(implementationPlanPath, 'utf8');
  const requiredPlanEntries = [
    'server/music/scopeGuard.js',
    'scripts/verify-music-scope.mjs',
    'tests/musicScopeGuard.test.ts',
    '"prebuild": "npm run music:guard"',
    '"music:guard": "node ./scripts/verify-music-scope.mjs"',
    '"test:music-capability": "node --test tests/musicCapability.test.ts tests/musicScopeGuard.test.ts"',
  ];

  for (const entry of requiredPlanEntries) {
    assert.match(plan, new RegExp(entry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), entry);
  }
  assert.doesNotMatch(plan, /Add exactly:/i);
});

test('implementation plan stages every scope guard and package wiring file', () => {
  const plan = readFileSync(implementationPlanPath, 'utf8');

  assert.match(
    plan,
    /git add package\.json server\/music\/scopeGuard\.js scripts\/verify-music-scope\.mjs tests\/musicScopeGuard\.test\.ts/,
  );
});
