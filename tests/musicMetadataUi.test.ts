import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relativePath: string) => {
  const filePath = path.join(repoRoot, relativePath);
  return existsSync(filePath) ? readFileSync(filePath, 'utf8') : '';
};

async function loadPresentationModule() {
  try {
    return await import('../src/utils/musicMetadata.ts');
  } catch {
    return null;
  }
}

function documentFixture() {
  return {
    date: '2026-08-24',
    playlistRevision: 'revision_public',
    fetchedAt: '2026-08-24T01:00:00.000Z',
    stale: false,
    metadataCapability: 'ready' as const,
    streamCapability: 'blocked' as const,
    tracks: [
      {
        trackId: 'track_unavailable',
        name: '不可播歌曲',
        artists: ['歌手甲'],
        album: '专辑甲',
        coverUrl: '',
        durationMs: 125000,
        playable: false,
        fullPlay: false,
        unavailableReason: 'not_visible' as const,
        externalUrl: 'https://music.163.com/#/song?id=1',
      },
      {
        trackId: 'track_ready',
        name: '今日歌曲',
        artists: ['歌手乙'],
        album: '专辑乙',
        coverUrl: 'https://p1.music.126.net/example.jpg',
        durationMs: 245000,
        playable: true,
        fullPlay: true,
        unavailableReason: null,
        externalUrl: 'https://music.163.com/#/song?id=2',
      },
    ],
  };
}

test('presentation model selects the first provider-playable recommendation and formats compact copy', async () => {
  const module = await loadPresentationModule();
  assert.ok(module, 'musicMetadata presentation module must exist');

  assert.deepEqual(module.resolveMusicPillPresentation('loading', null), {
    label: '每日推荐',
    title: '正在同步',
    detail: '网易云音乐',
    count: 0,
    playableCount: 0,
    primaryTrack: null,
  });
  assert.deepEqual(module.resolveMusicPillPresentation('error', null), {
    label: '每日推荐',
    title: '暂时离线',
    detail: '稍后自动重试',
    count: 0,
    playableCount: 0,
    primaryTrack: null,
  });

  const ready = module.resolveMusicPillPresentation('ready', documentFixture());
  assert.equal(ready.title, '今日歌曲');
  assert.equal(ready.detail, '歌手乙 · 2 首');
  assert.equal(ready.count, 2);
  assert.equal(ready.playableCount, 1);
  assert.equal(ready.primaryTrack?.trackId, 'track_ready');
  assert.equal(module.formatMusicDuration(245000), '4:05');
});

test('metadata component is external-link only and implements accessible desktop/mobile disclosure', () => {
  const component = read('src/components/layout/MusicDailyPill.vue');

  assert.notEqual(component, '', 'MusicDailyPill component must exist');
  assert.match(component, /target="_blank"/);
  assert.match(component, /rel="noopener noreferrer"/);
  assert.match(component, /<Teleport to="body">/);
  assert.match(component, /role="dialog"/);
  assert.match(component, /aria-modal="true"/);
  assert.match(component, /网易云打开/);
  assert.match(component, /@media \(max-width: 768px\)[\s\S]*bottom:/);
  // 试听走网易云官方外链播放器（仓库层持有 URL 规则），不允许出现任何自制音频链路。
  // 沉浸式顶栏条：会话开始整根接管顶栏，可收起回胶囊；声源宿主独立于 UI 形态。
  assert.match(component, /music-dock/);
  // 声源宿主已上移仓库级常驻节点（跨页面不断声），组件内不允许再挂声源 iframe。
  assert.doesNotMatch(component, /music-audio-host|music-mini__frame/);
  const utilsSource = read('src/utils/musicMetadata.ts');
  assert.match(utilsSource, /dsh-live-frame-host/);
  assert.match(utilsSource, /player\.bilibili\.com/);
  assert.match(component, /music-eq/);
  assert.match(component, /claimMiniBar/);
  assert.match(component, /dockVisible/);
  assert.match(component, /music-daily-pill__act/);
  assert.match(component, /pillThumb/);
  assert.match(component, /music-dock__vinyl/);
  assert.match(component, /skipLiveTrial/);
  assert.match(component, /prevLiveTrial/);
  assert.match(component, /toggleLivePause/);
  assert.match(component, /data-track-id="track\.trackId"/);
  // 动效：列表交错入场 + 换曲 out-in 跨淡（reduced-motion 全量降级）。
  assert.match(component, /music-row-in/);
  assert.match(component, /mode="out-in"/);
  assert.doesNotMatch(component, /<audio\b|new\s+Audio\s*\(|AudioContext|new\s+Howl\s*\(|from\s+['"]howler['"]/i);
  // 胶囊自试听会话并入后拥有暂停态文案（已暂停/点击暂停），不再禁播放/暂停字样；
  // 进度条与音量仍归常驻甲板，胶囊不得越界。
  assert.doesNotMatch(component, /进度|音量/);
});

test('shared session module owns the outchain URL rule and the page-live flag', () => {
  const utils = read('src/utils/musicMetadata.ts');

  assert.notEqual(utils, '', 'musicMetadata shared session module must exist');
  assert.match(utils, /music\.163\.com\/outchain\/player/);
  assert.match(utils, /试听结束，自动切到下一首/);
  assert.match(utils, /musicLive/);
  assert.match(utils, /TRIAL_SLOT_MS = 37_000/);
  assert.doesNotMatch(utils, /<audio\b|new\s+Audio\s*\(|AudioContext|new\s+Howl\s*\(|from\s+['"]howler['"]/i);
  assert.doesNotMatch(utils, /播放|暂停|进度|音量/);
});

test('site topbar mounts daily metadata in the home bridge, mobile home tools, and public island', () => {
  const topbar = read('src/components/layout/SiteTopBar.vue');

  assert.match(topbar, /import MusicDailyPill from '.\/MusicDailyPill\.vue'/);
  assert.match(topbar, /site-topbar__music--bridge[\s\S]*<MusicDailyPill/);
  assert.match(topbar, /site-topbar__music--mobile[\s\S]*<MusicDailyPill/);
  assert.match(topbar, /site-topbar__music--public[\s\S]*<MusicDailyPill/);
});

test('public API client fetches music metadata without attaching admin authorization', () => {
  const api = read('src/services/api.ts');

  assert.match(api, /'\/music\/daily'/);
  assert.match(api, /fetchDailyMusic\(\): Promise<DailyMusicResponse>/);
  assert.match(api, /client\.get<DailyMusicResponse>\('\/music\/daily'\)/);
});
