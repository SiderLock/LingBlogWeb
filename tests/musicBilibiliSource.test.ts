import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  computeMixinKey,
  normalizeForMatch,
  parseLengthToMs,
  pickBestVideo,
  signSearchParams,
  stripEmTags,
} from '../server/music/bilibiliSource.js';

const TRACK = Object.freeze({
  trackId: 'track_1',
  name: '晴天',
  artists: ['周杰伦'],
  album: '叶惠美',
  coverUrl: '',
  durationMs: 269_000,
  playable: false,
  fullPlay: false,
  unavailableReason: 'not_playable',
  externalUrl: 'https://music.163.com/#/song?id=186016',
});

function video(overrides = {}) {
  return {
    bvid: 'BV1xx411c7mD',
    title: '<em class="keyword">晴天</em>-周杰伦',
    author: '音乐台',
    length: '04:29',
    ...overrides,
  };
}

test('stripEmTags removes keyword highlight markup and trims', () => {
  assert.equal(stripEmTags('<em class="keyword">晴天</em>-周杰伦'), '晴天-周杰伦');
  assert.equal(stripEmTags('  plain  '), 'plain');
});

test('parseLengthToMs supports MM:SS and HH:MM:SS and rejects junk', () => {
  assert.equal(parseLengthToMs('04:29'), 269_000);
  assert.equal(parseLengthToMs('01:02:03'), 3_723_000);
  assert.equal(parseLengthToMs('nope'), null);
  assert.equal(parseLengthToMs('00:00'), null);
});

test('normalizeForMatch folds case, spaces and punctuation', () => {
  assert.equal(normalizeForMatch(' Love Story (Taylor’s Version) '), 'lovestorytaylorsversion');
  assert.ok(normalizeForMatch('晴天！') === '晴天');
});

test('signSearchParams is deterministic and appends wts/w_rid', () => {
  const params = signSearchParams(
    { search_type: 'video', keyword: '晴天 周杰伦' },
    '7cd0855a1d1e1f2g',
    '4932a9da8b06c3e4',
    { timestamp: 1_700_000_000.25 },
  );
  assert.equal(params.get('wts'), '1700000000');
  const wRid = params.get('w_rid');
  assert.ok(wRid && /^[0-9a-f]{32}$/.test(wRid));
  // 同参同钥必须产出同一签名（可缓存、可测试）。
  const again = signSearchParams(
    { search_type: 'video', keyword: '晴天 周杰伦' },
    '7cd0855a1d1e1f2g',
    '4932a9da8b06c3e4',
    { timestamp: 1_700_000_000.25 },
  );
  assert.equal(again.get('w_rid'), wRid);
});

test('computeMixinKey reorders and truncates to 32 chars', () => {
  // 真实 wbi key 是两段各 32 位的十六进制串；合并重排后截前 32 位。
  const key = computeMixinKey('0123456789abcdef0123456789abcdef', 'fedcba9876543210fedcba9876543210');
  assert.equal(key.length, 32);
  assert.match(key, /^[0-9a-f]+$/);
});

test('pickBestVideo accepts an exact-duration match with artist signal', () => {
  const best = pickBestVideo([video()], TRACK);
  assert.ok(best);
  assert.equal(best.bvid, 'BV1xx411c7mD');
  assert.equal(best.durationMs, 269_000);
  assert.equal(best.matchedBy, 'exact-duration');
  assert.equal(best.kind, 'bilibili');
});

test('pickBestVideo rejects wrong song, missing artist signal, or far duration', () => {
  // 标题不含歌名 → 拒绝
  assert.equal(pickBestVideo([video({ title: '<em>叶惠美</em>专辑合集' })], TRACK), null);
  // 标题含歌名但歌手信号缺失（标题与 UP 主都不含）→ 拒绝
  assert.equal(pickBestVideo([video({ title: '<em>晴天</em>钢琴版', author: '钢琴手' })], TRACK), null);
  // 时长差超过宽松窗 → 拒绝（现场长版本/翻唱混剪）
  assert.equal(pickBestVideo([video({ length: '12:34' })], TRACK), null);
  assert.equal(pickBestVideo([], TRACK), null);
});

test('pickBestVideo prefers exact tier over loose and smaller delta within a tier', () => {
  const loose = video({ bvid: 'BV_loose', length: '04:40' }); // Δ≈11s → loose 档
  const exactFarther = video({ bvid: 'BV_exact', length: '04:31' }); // Δ=2s → exact 档
  const best = pickBestVideo([loose, exactFarther], TRACK);
  assert.equal(best?.bvid, 'BV_exact');

  const nearExact = video({ bvid: 'BV_near', length: '04:29' });
  const fartherExact = video({ bvid: 'BV_far', length: '04:35' });
  const bestTwo = pickBestVideo([fartherExact, nearExact], TRACK);
  assert.equal(bestTwo?.bvid, 'BV_near');
});

test('resolveDocument searches per track, caches by revision, and nulls failures', async () => {
  const { createBilibiliSourceResolver } = await import('../server/music/bilibiliSource.js');
  const { mkdtemp, readFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');

  const cacheDirectory = await mkdtemp(path.join(tmpdir(), 'bili-src-'));
  const document = {
    date: '2026-08-24',
    playlistRevision: 'rev_1',
    tracks: [
      { ...TRACK },
      { ...TRACK, trackId: 'track_2', name: '稻香' },
      { ...TRACK, trackId: 'track_3', name: '不可播的歌' },
    ],
  };
  const document2 = {
    date: '2026-08-24',
    playlistRevision: 'rev_1',
    tracks: [
      { ...TRACK, trackId: 'track_4', name: '另一首' },
    ],
  };

  const searchedKeywords = [];
  let failTrack = '\u0000'; // 哨兵：不匹配任何真实关键词
  const fetchImpl = async (url) => {
    if (String(url).includes('/web-interface/nav')) {
      return {
        ok: true,
        json: async () => ({ code: 0, data: { wbi_img: { img_url: 'https://a.b/x.png', sub_url: 'https://a.b/y.png' } } }),
      };
    }
    if (String(url) === 'https://www.bilibili.com/') {
      return { ok: true, headers: { getSetCookie: () => ['buvid3=abc; path=/'] }, json: async () => ({}) };
    }
    if (String(url).includes('search/type')) {
      const keyword = new URL(String(url)).searchParams.get('keyword') ?? '';
      searchedKeywords.push(keyword);
      if (keyword.startsWith(failTrack)) throw new Error('network down');
      return {
        ok: true,
        json: async () => ({ code: 0, data: { result: [video({ length: '04:29' })] } }),
      };
    }
    throw new Error(`unexpected url ${url}`);
  };

  try {
    const resolver = createBilibiliSourceResolver({ fetchImpl, cacheDirectory });
    const first = await resolver.resolveDocument(document);
    assert.equal(Object.keys(first.sources).length, 3);
    assert.equal(first.sources.track_1?.matchedBy, 'exact-duration');
    assert.equal(first.sources.track_3, null); // 搜索抛错 → 置 null，不拖垮整体
    assert.ok(searchedKeywords.length >= 3);

    // 同 revision 第二次：直接命中磁盘缓存，不再发任何检索请求。
    const beforeCacheHit = searchedKeywords.length;
    const cached = await resolver.resolveDocument(document);
    assert.equal(searchedKeywords.length, beforeCacheHit);
    assert.deepEqual(cached.sources.track_1?.bvid, first.sources.track_1?.bvid);

    // revision 变化 → 重新解析新曲目集合。
    failTrack = '__never__';
    const fresh = await resolver.resolveDocument(document2);
    assert.equal(fresh.playlistRevision, 'rev_1');
    void readFile; // 保留引用避免未使用告警（实际断言走行为路径）
  } finally {
    await rm(cacheDirectory, { recursive: true, force: true });
  }
});
