import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  computeMixinKey,
  normalizeForMatch,
  parseLengthToMs,
  pickBestVideo,
  signSearchParams,
  stripEmTags,
} from '../server/music/bilibiliSource.ts';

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
    duration: '04:29',
    ...overrides,
  };
}

test('stripEmTags removes keyword highlight markup and trims', () => {
  assert.equal(stripEmTags('<em class="keyword">晴天</em>-周杰伦'), '晴天-周杰伦');
  assert.equal(stripEmTags('  plain  '), 'plain');
});

test('parseLengthToMs supports M:SS / MM:SS / HH:MM:SS and rejects junk', () => {
  assert.equal(parseLengthToMs('04:29'), 269_000);
  assert.equal(parseLengthToMs('1:02:03'), 3_723_000);
  assert.equal(parseLengthToMs('nope'), null);
  assert.equal(parseLengthToMs(undefined), null);
});

test('normalizeForMatch folds case, spaces and punctuation', () => {
  assert.equal(normalizeForMatch(' Love Story (Taylor’s Version) '), 'lovestorytaylorsversion');
  assert.equal(normalizeForMatch('晴天！'), '晴天');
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

test('pickBestVideo reads the duration field and accepts an exact match', () => {
  const best = pickBestVideo([video()], TRACK);
  assert.ok(best);
  assert.equal(best.bvid, 'BV1xx411c7mD');
  assert.equal(best.durationMs, 269_000);
  assert.equal(best.matchedBy, 'exact-duration');
  assert.equal(best.kind, 'bilibili');
});

test('pickBestVideo falls back to the legacy length field', () => {
  const best = pickBestVideo([video({ duration: undefined, length: '04:29' })], TRACK);
  assert.equal(best?.durationMs, 269_000);
});

test('pickBestVideo rejects covers, tutorials and other non-master variants', () => {
  // 翻唱/cover：标题与歌手信号都成立、时长吻合，但负向词命中 → 拒绝
  assert.equal(pickBestVideo([video({ title: '<em>晴天</em> 周杰伦 cover' })], TRACK), null);
  assert.equal(pickBestVideo([video({ title: '<em>晴天</em>周杰伦 翻唱版' })], TRACK), null);
  // 教学向：钢琴教程即使时长接近也不是原曲
  assert.equal(pickBestVideo([video({ title: '<em>晴天</em>周杰伦 钢琴教程', duration: '04:30' })], TRACK), null);
  // 变体：slowed/remix 一律拒绝
  assert.equal(pickBestVideo([video({ title: '<em>晴天</em> slowed + reverb' })], TRACK), null);
});

test('pickBestVideo rejects wrong song, missing artist signal, or far duration', () => {
  // 标题不含歌名 → 拒绝
  assert.equal(pickBestVideo([video({ title: '<em>叶惠美</em>专辑合集' })], TRACK), null);
  // 标题含歌名但歌手信号缺失（标题与 UP 主都不含）→ 拒绝
  assert.equal(pickBestVideo([video({ title: '<em>晴天</em>纯音乐版', author: '钢琴手' })], TRACK), null);
  // 时长差超过宽松窗 → 拒绝（现场长版本/混剪）
  assert.equal(pickBestVideo([video({ duration: '12:34' })], TRACK), null);
  assert.equal(pickBestVideo([], TRACK), null);
});

test('pickBestVideo prefers exact tier over loose and smaller delta within a tier', () => {
  const loose = video({ bvid: 'BV_loose', duration: '04:40' }); // Δ≈11s → 宽松档
  const exactFarther = video({ bvid: 'BV_exact', duration: '04:31' }); // Δ=2s → 精确档
  const best = pickBestVideo([loose, exactFarther], TRACK);
  assert.equal(best?.bvid, 'BV_exact');

  const nearExact = video({ bvid: 'BV_near', duration: '04:29' });
  const fartherExact = video({ bvid: 'BV_far', duration: '04:35' });
  const bestTwo = pickBestVideo([fartherExact, nearExact], TRACK);
  assert.equal(bestTwo?.bvid, 'BV_near');
});

test('resolveDocument caches per revision, retries errored tracks, and never caches errors', async () => {
  const { createBilibiliSourceResolver } = await import('../server/music/bilibiliSource.ts');
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');

  const cacheDirectory = await mkdtemp(path.join(tmpdir(), 'bili-src-'));
  const document = {
    date: '2026-08-24',
    playlistRevision: 'rev_1',
    tracks: [
      { ...TRACK },
      { ...TRACK, trackId: 'track_2', name: '稻香' },
      { ...TRACK, trackId: 'track_flaky', name: '易失败歌' },
    ],
  };
  const nextDayDocument = {
    date: '2026-08-25',
    playlistRevision: 'rev_2',
    tracks: [{ ...TRACK, trackId: 'track_4', name: '另一首' }],
  };

  const searchedKeywords = [];
  let failingKeywordPrefix = '易失败歌'; // 首轮该曲检索抛错
  const fetchImpl = async (url) => {
    const target = String(url);
    if (target.includes('/frontend/finger/spi')) {
      return { ok: true, json: async () => ({ code: 0, data: { b_3: 'paired-3', b_4: 'paired-4' } }) };
    }
    if (target.includes('/web-interface/nav')) {
      return {
        ok: true,
        json: async () => ({ code: 0, data: { wbi_img: { img_url: 'https://a.b/x.png', sub_url: 'https://a.b/y.png' } } }),
      };
    }
    if (target === 'https://www.bilibili.com/') {
      return { ok: true, headers: { getSetCookie: () => ['buvid3=home; path=/'] }, json: async () => ({}) };
    }
    if (target.includes('search/type')) {
      const keyword = new URL(target).searchParams.get('keyword') ?? '';
      searchedKeywords.push(keyword);
      if (keyword.startsWith(failingKeywordPrefix)) throw new Error('-412 risk control');
      // 按关键词生成同名同长结果，模拟真实检索的对应关系。
      const songName = keyword.split(' ')[0] ?? '晴天';
      return {
        ok: true,
        json: async () => ({ code: 0, data: { result: [video({ title: `<em>${songName}</em>-周杰伦` })] } }),
      };
    }
    throw new Error(`unexpected url ${target}`);
  };

  try {
    const resolver = createBilibiliSourceResolver({ fetchImpl, cacheDirectory });

    // 首轮：两曲成功、一曲异常。响应仍完整（异常曲置 null），但异常不入缓存。
    const first = await resolver.resolveDocument(document);
    assert.equal(first.sources.track_1?.matchedBy, 'exact-duration');
    assert.equal(first.sources.track_2?.matchedBy, 'exact-duration');
    assert.equal(first.sources.track_flaky, null);

    // 第二轮同文档：只有此前异常的曲目被补查（缓存命中不发请求）。
    const afterFirstRound = searchedKeywords.length;
    const second = await resolver.resolveDocument(document);
    assert.equal(searchedKeywords.length - afterFirstRound, 1);
    assert.equal(second.sources.track_1?.matchedBy, 'exact-duration');

    // 异常恢复后：补查成功并写入缓存；第三轮零请求。
    failingKeywordPrefix = '\u0000';
    const third = await resolver.resolveDocument(document);
    assert.equal(third.sources.track_flaky?.matchedBy, 'exact-duration');
    const afterThirdRound = searchedKeywords.length;
    const fourth = await resolver.resolveDocument(document);
    assert.equal(searchedKeywords.length, afterThirdRound);
    assert.equal(fourth.sources.track_flaky?.bvid, 'BV1xx411c7mD');

    // 新 revision：全部重新解析。
    const fresh = await resolver.resolveDocument(nextDayDocument);
    assert.equal(fresh.playlistRevision, 'rev_2');
    assert.deepEqual(searchedKeywords.at(-1), '另一首 周杰伦');
  } finally {
    await rm(cacheDirectory, { recursive: true, force: true });
  }
});
