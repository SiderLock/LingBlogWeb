import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

async function loadAdapterModule() {
  try {
    return await import('../server/music/apiEnhancedAdapter.js');
  } catch {
    return null;
  }
}

async function loadNormalizeModule() {
  try {
    return await import('../server/music/normalize.js');
  } catch {
    return null;
  }
}

async function loadCacheModule() {
  try {
    return await import('../server/music/cache.js');
  } catch {
    return null;
  }
}

async function loadServiceModule() {
  try {
    return await import('../server/music/service.js');
  } catch {
    return null;
  }
}

async function loadRouterModule() {
  try {
    return await import('../server/music/router.js');
  } catch {
    return null;
  }
}

async function loadSchedulerModule() {
  try {
    return await import('../server/music/scheduler.js');
  } catch {
    return null;
  }
}

function rawTrack(overrides: Record<string, unknown> = {}) {
  return {
    id: 'a'.repeat(32),
    originalId: 347230,
    name: '测试歌曲',
    fullArtists: [{ name: '测试歌手' }],
    artists: [{ name: '测试歌手' }],
    album: '测试专辑',
    coverImgUrl: 'http://p1.music.126.net/example.jpg',
    duration: 245000,
    visible: true,
    playFlag: true,
    fee: 0,
    jumpUrl: 'orpheus://song/347230',
    openApiTraceInfo: 'provider-trace-placeholder',
    ...overrides,
  };
}

// api-enhanced 推荐歌曲/歌单接口的原始歌曲对象（weapi 字段惯例：ar/al/dt/fee/privilege）。
function providerSong(overrides: Record<string, unknown> = {}) {
  return {
    id: 347230,
    name: '测试歌曲',
    dt: 245000,
    fee: 0,
    ar: [{ id: 1, name: '测试歌手' }],
    al: { id: 2, name: '测试专辑', picUrl: 'http://p1.music.126.net/example.jpg' },
    privilege: { st: 0, pl: 999000 },
    ...overrides,
  };
}

function jsonResponse(payload: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(payload),
  };
}

test('API adapter maps login status and daily recommendations over HTTP', async () => {
  const module = await loadAdapterModule();
  assert.ok(module, 'apiEnhancedAdapter module must exist');

  const calls: Array<{ url: string; init: Record<string, unknown> }> = [];
  const fetchImpl = async (url: URL, init: Record<string, unknown>) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('/login/status')) {
      return jsonResponse({ code: 200, data: { code: 200, account: { id: 1 }, profile: { nickname: 'tester' } } });
    }
    return jsonResponse({ code: 200, data: { dailySongs: [providerSong()] } });
  };
  const adapter = module.createApiEnhancedAdapter({
    fetchImpl,
    baseUrl: 'http://127.0.0.1:3000',
    cookie: 'MUSIC_U=placeholder-cookie-value',
  });

  assert.deepEqual(await adapter.checkLogin(), { required: true, loggedIn: true });
  const daily = await adapter.fetchDaily(3);
  assert.equal(daily.code, 200);
  assert.equal(daily.data.length, 1);
  assert.deepEqual(daily.data[0], {
    id: '347230',
    originalId: 347230,
    name: '测试歌曲',
    fullArtists: [{ name: '测试歌手' }],
    artists: [{ name: '测试歌手' }],
    album: { name: '测试专辑' },
    coverImgUrl: 'http://p1.music.126.net/example.jpg',
    duration: 245000,
    visible: true,
    playFlag: true,
    fee: 0,
  });
  assert.equal(calls.length, 2);
  // 登录态走 Cookie 头而不是 query：api-enhanced 会把 originalUrl 打进 info 日志，
  // ?cookie= 会让 MUSIC_U 明文落盘。
  assert.equal(calls[0]?.url, 'http://127.0.0.1:3000/login/status');
  assert.equal(calls[1]?.url, 'http://127.0.0.1:3000/recommend/songs');
  for (const call of calls) {
    assert.equal(call.init.method, 'GET');
    assert.deepEqual(call.init.headers, {
      accept: 'application/json',
      cookie: 'MUSIC_U=placeholder-cookie-value',
    });
  }
});

test('API adapter limits daily songs and fetches a configured playlist instead', async () => {
  const module = await loadAdapterModule();
  assert.ok(module, 'apiEnhancedAdapter module must exist');

  const dailyCalls: string[] = [];
  const dailyAdapter = module.createApiEnhancedAdapter({
    fetchImpl: async (url: URL) => {
      dailyCalls.push(String(url));
      return jsonResponse({ code: 200, data: { dailySongs: [providerSong(), providerSong({ id: 347231 }), providerSong({ id: 347232 })] } });
    },
    baseUrl: 'http://127.0.0.1:3000',
    cookie: 'MUSIC_U=placeholder-cookie-value',
  });
  assert.equal((await dailyAdapter.fetchDaily(2)).data.length, 2);

  const playlistCalls: string[] = [];
  const playlistAdapter = module.createApiEnhancedAdapter({
    fetchImpl: async (url: URL) => {
      playlistCalls.push(String(url));
      return jsonResponse({ code: 200, songs: [providerSong(), providerSong({ id: 347231 })] });
    },
    baseUrl: 'http://127.0.0.1:3000',
    playlistId: '7044354223',
  });
  const playlistDaily = await playlistAdapter.fetchDaily(1);
  // 歌单模式无需登录态：limit 下推给接口，切片兜底。
  assert.equal(playlistCalls[0], 'http://127.0.0.1:3000/playlist/track/all?id=7044354223&limit=1&offset=0');
  assert.equal(playlistDaily.data.length, 1);
  assert.equal(playlistDaily.data[0]?.originalId, 347230);
});

test('API adapter reports unauthenticated cookies across response shapes', async () => {
  const module = await loadAdapterModule();
  assert.ok(module, 'apiEnhancedAdapter module must exist');

  for (const payload of [
    { code: 301, message: 'no login' },
    { data: { code: 301 } },
    { code: 200, data: { code: 200 } },
  ]) {
    const adapter = module.createApiEnhancedAdapter({
      fetchImpl: async () => jsonResponse(payload),
      baseUrl: 'http://127.0.0.1:3000',
      cookie: 'MUSIC_U=placeholder-cookie-value',
    });
    assert.deepEqual(await adapter.checkLogin(), { required: true, loggedIn: false }, JSON.stringify(payload));
  }
});

test('API adapter reads top-level privileges from playlist responses', async () => {
  const module = await loadAdapterModule();
  assert.ok(module, 'apiEnhancedAdapter module must exist');

  // /playlist/track/all 底层转发 /api/v3/song/detail：privileges 是顶层独立数组，
  // 歌曲对象里没有 privilege。此前只读 song.privilege 会让灰歌被误判为可播。
  const adapter = module.createApiEnhancedAdapter({
    baseUrl: 'http://127.0.0.1:3000',
    playlistId: '7044354223',
    fetchImpl: async () => jsonResponse({
      code: 200,
      songs: [
        { id: 1, name: '可播歌', dt: 200000, fee: 0, ar: [{ name: 'A' }], al: { name: 'X', picUrl: 'http://p1.music.126.net/a.jpg' } },
        { id: 2, name: '灰歌', dt: 200000, fee: 0, ar: [{ name: 'B' }], al: { name: 'Y', picUrl: 'http://p1.music.126.net/b.jpg' } },
        { id: 3, name: '无权限记录', dt: 200000, fee: 0, ar: [{ name: 'C' }], al: { name: 'Z', picUrl: 'http://p1.music.126.net/c.jpg' } },
      ],
      privileges: [
        { id: 1, st: 0, pl: 999000, fee: 0 },
        { id: 2, st: -200, pl: 0, fee: 0 },
      ],
    }),
  });

  const daily = await adapter.fetchDaily(10);
  assert.deepEqual(
    daily.data.map((track: { originalId: number; playFlag: boolean }) => [track.originalId, track.playFlag]),
    // 顶层数组按 id 对齐；缺失权限记录的曲目保守放行（交给 B 站回退兜底）。
    [[1, true], [2, false], [3, true]],
  );
});

test('API adapter skips the login gate for a configured public playlist', async () => {
  const module = await loadAdapterModule();
  assert.ok(module, 'apiEnhancedAdapter module must exist');

  const calls: string[] = [];
  const adapter = module.createApiEnhancedAdapter({
    baseUrl: 'http://127.0.0.1:3000',
    playlistId: '7044354223',
    fetchImpl: async (url: URL) => {
      calls.push(String(url));
      return jsonResponse({ code: 200, songs: [providerSong()], privileges: [{ id: 347230, pl: 999000 }] });
    },
  });

  // 公开歌单不需要账号授权，也不该白跑一次 login/status。
  assert.deepEqual(await adapter.checkLogin(), { required: false, loggedIn: false });
  assert.deepEqual(calls, []);
  assert.equal((await adapter.fetchDaily(5)).data.length, 1);
});

test('API adapter classifies a 301 business response as an authorization failure', async () => {
  const module = await loadAdapterModule();
  assert.ok(module, 'apiEnhancedAdapter module must exist');

  const adapter = module.createApiEnhancedAdapter({
    baseUrl: 'http://127.0.0.1:3000',
    cookie: 'MUSIC_U=expired-placeholder',
    // api-enhanced 未登录时返回 301 + JSON body；这属于授权问题而非服务不可用。
    fetchImpl: async () => jsonResponse({ code: 301, msg: '需要登录' }, 301),
  });

  await assert.rejects(
    () => adapter.fetchDaily(3),
    (error: unknown) => {
      assert.equal(error instanceof module.MusicMetadataProviderError, true);
      assert.equal((error as { code?: string }).code, 'MUSIC_PROVIDER_AUTH_REQUIRED');
      return true;
    },
  );
});

test('mergeCookieStrings keeps untouched pairs and strips set-cookie attributes', async () => {
  const module = await loadAdapterModule();
  assert.ok(module, 'apiEnhancedAdapter module must exist');

  const merged = module.mergeCookieStrings(
    'MUSIC_U=old-token; __csrf=csrf-keep; os=pc',
    // 续期响应是 Set-Cookie 形态：属性必须被剔除，未回传的键要保留。
    'MUSIC_U=new-token; Path=/; HttpOnly; Max-Age=1296000; __csrf=csrf-keep',
  );
  assert.match(merged, /MUSIC_U=new-token/);
  assert.match(merged, /__csrf=csrf-keep/);
  assert.match(merged, /os=pc/);
  assert.doesNotMatch(merged, /Path=|HttpOnly|Max-Age=/i);
  assert.doesNotMatch(merged, /MUSIC_U=old-token/);
});

test('API adapter renews an expired session and writes the new cookie back to config', async () => {
  const module = await loadAdapterModule();
  assert.ok(module, 'apiEnhancedAdapter module must exist');
  const directory = await mkdtemp(path.join(tmpdir(), 'music-renewal-'));
  const configPath = path.join(directory, 'ncm-api.json');
  await writeFile(configPath, JSON.stringify({ baseUrl: 'http://127.0.0.1:3000', cookie: 'MUSIC_U=stale-token' }), 'utf8');

  const seenCookies: string[] = [];
  let loginChecks = 0;
  const fetchImpl = async (url: URL, init: Record<string, any>) => {
    const pathname = new URL(String(url)).pathname;
    seenCookies.push(init?.headers?.cookie ?? '');
    if (pathname === '/login/status') {
      loginChecks += 1;
      // 第一次带旧 cookie 失败，续期后用新 cookie 复查成功。
      return loginChecks === 1
        ? jsonResponse({ data: { code: 301 } })
        : jsonResponse({ data: { code: 200, account: { id: 1 } } });
    }
    return jsonResponse({ code: 200, cookie: 'MUSIC_U=fresh-token; Path=/; HttpOnly' });
  };

  try {
    const adapter = module.createApiEnhancedAdapter({ fetchImpl, configPath });
    assert.deepEqual(await adapter.checkLogin(), { required: true, loggedIn: true });
    assert.deepEqual(seenCookies, [
      'MUSIC_U=stale-token',
      'MUSIC_U=stale-token',
      'MUSIC_U=fresh-token',
    ]);

    // 续期结果原子写回配置文件，且保留其它字段。
    const persisted = JSON.parse(await readFile(configPath, 'utf8'));
    assert.equal(persisted.cookie, 'MUSIC_U=fresh-token');
    assert.equal(persisted.baseUrl, 'http://127.0.0.1:3000');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('API adapter does not renew while the session is still valid', async () => {
  const module = await loadAdapterModule();
  assert.ok(module, 'apiEnhancedAdapter module must exist');

  const calls: string[] = [];
  const adapter = module.createApiEnhancedAdapter({
    baseUrl: 'http://127.0.0.1:3000',
    cookie: 'MUSIC_U=valid-token',
    fetchImpl: async (url: URL) => {
      calls.push(new URL(String(url)).pathname);
      return jsonResponse({ data: { code: 200, account: { id: 1 } } });
    },
  });

  assert.deepEqual(await adapter.checkLogin(), { required: true, loggedIn: true });
  assert.deepEqual(calls, ['/login/status']);
});

test('API adapter throttles repeated renewal attempts to avoid provider risk control', async () => {
  const module = await loadAdapterModule();
  assert.ok(module, 'apiEnhancedAdapter module must exist');

  let refreshCalls = 0;
  let clock = 1_000_000;
  const adapter = module.createApiEnhancedAdapter({
    baseUrl: 'http://127.0.0.1:3000',
    cookie: 'MUSIC_U=stale-token',
    now: () => clock,
    fetchImpl: async (url: URL) => {
      if (new URL(String(url)).pathname === '/login/refresh') {
        refreshCalls += 1;
        return jsonResponse({ code: 200, cookie: 'MUSIC_U=fresh-token' });
      }
      return jsonResponse({ data: { code: 301 } });
    },
  });

  // 连续两次检查：第一次续期，第二次落在节流窗口内不再打登录接口。
  await adapter.checkLogin();
  assert.equal(refreshCalls, 1);
  clock += 60_000;
  await adapter.checkLogin();
  assert.equal(refreshCalls, 1, '节流窗口内不应重复续期');

  // 越过节流窗口后允许再试一次。
  clock += 10 * 60_000;
  await adapter.checkLogin();
  assert.equal(refreshCalls, 2);
});

test('API adapter keeps env-injected credentials in memory without writing config', async () => {
  const module = await loadAdapterModule();
  assert.ok(module, 'apiEnhancedAdapter module must exist');
  const directory = await mkdtemp(path.join(tmpdir(), 'music-renewal-env-'));
  const configPath = path.join(directory, 'ncm-api.json');
  // 环境变量来源的 cookie 不应被写回磁盘；配置里只保留 baseUrl。
  await writeFile(configPath, JSON.stringify({ baseUrl: 'http://127.0.0.1:3000' }), 'utf8');
  const previous = process.env.NCM_API_COOKIE;
  process.env.NCM_API_COOKIE = 'MUSIC_U=env-token';

  try {
    let loginChecks = 0;
    const adapter = module.createApiEnhancedAdapter({
      configPath,
      fetchImpl: async (url: URL) => {
        const pathname = new URL(String(url)).pathname;
        if (pathname === '/login/status') {
          loginChecks += 1;
          return loginChecks === 1
            ? jsonResponse({ data: { code: 301 } })
            : jsonResponse({ data: { code: 200, account: { id: 1 } } });
        }
        return jsonResponse({ code: 200, cookie: 'MUSIC_U=fresh-token' });
      },
    });

    assert.deepEqual(await adapter.checkLogin(), { required: true, loggedIn: true });
    const persisted = JSON.parse(await readFile(configPath, 'utf8'));
    assert.equal(persisted.cookie, undefined, '环境变量凭据不得写入配置文件');
  } finally {
    if (previous === undefined) delete process.env.NCM_API_COOKIE;
    else process.env.NCM_API_COOKIE = previous;
    await rm(directory, { recursive: true, force: true });
  }
});

test('API adapter retries the daily recommendation once after renewing the session', async () => {
  const module = await loadAdapterModule();
  assert.ok(module, 'apiEnhancedAdapter module must exist');

  const paths: string[] = [];
  const adapter = module.createApiEnhancedAdapter({
    baseUrl: 'http://127.0.0.1:3000',
    cookie: 'MUSIC_U=stale-token',
    fetchImpl: async (url: URL) => {
      const pathname = new URL(String(url)).pathname;
      paths.push(pathname);
      if (pathname === '/login/refresh') {
        return jsonResponse({ code: 200, cookie: 'MUSIC_U=fresh-token' });
      }
      if (pathname === '/recommend/songs') {
        // 首次带旧 cookie 被拒，续期后重试成功。
        return paths.filter((item) => item === '/recommend/songs').length === 1
          ? jsonResponse({ code: 301, msg: '需要登录' }, 301)
          : jsonResponse({ code: 200, data: { dailySongs: [providerSong()] } });
      }
      return jsonResponse({ code: 200 });
    },
  });

  const daily = await adapter.fetchDaily(3);
  assert.equal(daily.data.length, 1);
  assert.deepEqual(paths, ['/recommend/songs', '/login/refresh', '/recommend/songs']);
});

test('API adapter rejects unsafe limits and sanitizes provider failures', async () => {
  const module = await loadAdapterModule();
  assert.ok(module, 'apiEnhancedAdapter module must exist');

  const adapter = module.createApiEnhancedAdapter({
    baseUrl: 'http://127.0.0.1:3000',
    cookie: 'MUSIC_U=placeholder-cookie-value',
    fetchImpl: async () => {
      throw new Error('provider failed with credential=placeholder-secret');
    },
  });

  await assert.rejects(() => adapter.fetchDaily(0), /limit must be an integer from 1 to 40/i);
  await assert.rejects(() => adapter.fetchDaily(41), /limit must be an integer from 1 to 40/i);
  await assert.rejects(
    () => adapter.fetchDaily(3),
    (error: unknown) => {
      assert.equal(error instanceof module.MusicMetadataProviderError, true);
      assert.equal((error as { code?: string }).code, 'MUSIC_PROVIDER_UNAVAILABLE');
      assert.doesNotMatch(String(error), /placeholder-secret/);
      return true;
    },
  );

  const httpFailure = module.createApiEnhancedAdapter({
    baseUrl: 'http://127.0.0.1:3000',
    fetchImpl: async () => jsonResponse({ message: 'private provider detail' }, 502),
  });
  await assert.rejects(
    () => httpFailure.checkLogin(),
    (error: unknown) => {
      assert.equal((error as { code?: string }).code, 'MUSIC_PROVIDER_UNAVAILABLE');
      return true;
    },
  );

  const malformed = module.createApiEnhancedAdapter({
    baseUrl: 'http://127.0.0.1:3000',
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => 'not-json provider-token-placeholder' }),
  });
  await assert.rejects(
    () => malformed.fetchDaily(3),
    (error: unknown) => {
      assert.equal((error as { code?: string }).code, 'MUSIC_PROVIDER_INVALID_RESPONSE');
      assert.doesNotMatch(String(error), /not-json|provider-token/);
      return true;
    },
  );
});

test('API adapter skips malformed tracks instead of failing the whole refresh', async () => {
  const module = await loadAdapterModule();
  assert.ok(module, 'apiEnhancedAdapter module must exist');

  const adapter = module.createApiEnhancedAdapter({
    baseUrl: 'http://127.0.0.1:3000',
    fetchImpl: async () => jsonResponse({
      code: 200,
      data: {
        dailySongs: [
          providerSong(),
          { id: 347231, name: '', dt: 245000 },
          providerSong({ id: 347232, dt: 0 }),
          'not-an-object',
          providerSong({ id: 347233, privilege: { st: -200, pl: 0 } }),
        ],
      },
    }),
  });

  const daily = await adapter.fetchDaily(10);
  assert.deepEqual(daily.data.map((track: { originalId: number; playFlag: boolean }) => [track.originalId, track.playFlag]), [
    [347230, true],
    [347233, false],
  ]);
});

test('normalizer emits the stable public model and removes provider-only fields', async () => {
  const module = await loadNormalizeModule();
  assert.ok(module, 'normalize module must exist');

  const result = module.normalizeDailyRecommendations(
    { code: 200, data: [rawTrack()] },
    {
      now: new Date('2026-08-23T16:01:02.000Z'),
      revision: 'revision_opaque',
      createTrackId: () => 'track_opaque',
    },
  );

  assert.deepEqual(result, {
    date: '2026-08-24',
    playlistRevision: 'revision_opaque',
    fetchedAt: '2026-08-23T16:01:02.000Z',
    stale: false,
    metadataCapability: 'ready',
    streamCapability: 'blocked',
    tracks: [{
      trackId: 'track_opaque',
      name: '测试歌曲',
      artists: ['测试歌手'],
      album: '测试专辑',
      coverUrl: 'https://p1.music.126.net/example.jpg',
      durationMs: 245000,
      playable: true,
      fullPlay: true,
      unavailableReason: null,
      externalUrl: 'https://music.163.com/#/song?id=347230',
    }],
  });
  const serialized = JSON.stringify(result);
  assert.doesNotMatch(serialized, /"id"|"originalId"|jumpUrl|openApiTraceInfo|orpheus|provider-trace/);
});

test('normalizer classifies unavailable tracks and rejects unsafe covers', async () => {
  const module = await loadNormalizeModule();
  assert.ok(module, 'normalize module must exist');

  const result = module.normalizeDailyRecommendations({
    code: 200,
    data: [
      rawTrack({ visible: false, playFlag: false, coverImgUrl: 'https://evil.example/cover.jpg' }),
      rawTrack({ originalId: 347231, visible: true, playFlag: false, album: { name: '对象专辑' } }),
    ],
  }, {
    now: new Date('2026-08-24T03:00:00.000Z'),
    revision: 'revision_opaque',
    createTrackId: (_track: unknown, index: number) => `track_${index}`,
  });

  assert.equal(result.tracks[0]?.playable, false);
  assert.equal(result.tracks[0]?.unavailableReason, 'not_visible');
  assert.equal(result.tracks[0]?.coverUrl, '');
  assert.equal(result.tracks[1]?.playable, false);
  assert.equal(result.tracks[1]?.unavailableReason, 'not_playable');
  assert.equal(result.tracks[1]?.album, '对象专辑');
});

test('normalizer rejects non-success and malformed provider documents', async () => {
  const module = await loadNormalizeModule();
  assert.ok(module, 'normalize module must exist');

  assert.throws(
    () => module.normalizeDailyRecommendations({ code: 500, data: [] }, {
      now: new Date(), revision: 'revision', createTrackId: () => 'track',
    }),
    /provider document/i,
  );
  assert.throws(
    () => module.normalizeDailyRecommendations({ code: 200, data: [{}] }, {
      now: new Date(), revision: 'revision', createTrackId: () => 'track',
    }),
    /track/i,
  );
});

function dailyDocument(overrides: Record<string, unknown> = {}) {
  return {
    date: '2026-08-24',
    playlistRevision: 'revision_cached',
    fetchedAt: '2026-08-24T01:00:00.000Z',
    stale: false,
    metadataCapability: 'ready',
    streamCapability: 'blocked',
    tracks: [],
    ...overrides,
  };
}

// 快照/缓存校验用的单首曲目（满足公开模型严格键集）
function dailyTrack(overrides: Record<string, unknown> = {}) {
  return {
    trackId: 'track_cache',
    name: '测试歌曲',
    artists: ['测试歌手'],
    album: '测试专辑',
    coverUrl: '',
    durationMs: 245000,
    playable: true,
    fullPlay: true,
    unavailableReason: null,
    externalUrl: 'https://music.163.com/#/song?id=347230',
    ...overrides,
  };
}

test('cache atomically persists and restores one safe daily document', async () => {
  const module = await loadCacheModule();
  assert.ok(module, 'cache module must exist');
  const directory = await mkdtemp(path.join(tmpdir(), 'music-metadata-cache-'));

  try {
    const cache = module.createMusicMetadataCache({ directory });
    assert.equal(await cache.readCurrent(), null);
    await cache.writeCurrent(dailyDocument());
    assert.deepEqual(await cache.readCurrent(), dailyDocument());
    // 双写：current 指针 + 当日不可变快照。
    assert.deepEqual((await readdir(directory)).sort(), ['daily.json', 'snapshot.2026-08-24.json']);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('cache retains only the newest three dated snapshots', async () => {
  const module = await loadCacheModule();
  assert.ok(module, 'cache module must exist');
  const directory = await mkdtemp(path.join(tmpdir(), 'music-metadata-cache-retention-'));

  try {
    const cache = module.createMusicMetadataCache({ directory });
    for (const day of ['2026-08-21', '2026-08-22', '2026-08-23', '2026-08-24']) {
      await cache.writeCurrent(dailyDocument({
        date: day,
        playlistRevision: `revision_${day}`,
        tracks: [dailyTrack({ trackId: `track_${day}` })],
      }));
    }
    assert.deepEqual((await readdir(directory)).sort(), [
      'daily.json',
      'snapshot.2026-08-22.json',
      'snapshot.2026-08-23.json',
      'snapshot.2026-08-24.json',
    ]);

    const recent = await (cache as {
      readRecentSnapshot(options?: { now?: Date }): Promise<{ date: string } | null>;
    }).readRecentSnapshot({ now: new Date('2026-08-24T12:00:00.000Z') });
    assert.equal(recent?.date, '2026-08-24');

    // 窗口收紧到 2 天时，最老的可见快照随之变化；损坏的快照文件被跳过而非中断。
    await writeFile(path.join(directory, 'snapshot.2026-08-24.json'), '{ broken', 'utf8');
    const fallback = await (cache as {
      readRecentSnapshot(options?: { now?: Date; withinDays?: number }): Promise<{ date: string } | null>;
    }).readRecentSnapshot({ now: new Date('2026-08-24T12:00:00.000Z'), withinDays: 2 });
    assert.equal(fallback?.date, '2026-08-23');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('cache migrates legacy documents missing fullPlay instead of rejecting them', async () => {
  const module = await loadCacheModule();
  assert.ok(module, 'cache module must exist');
  const directory = await mkdtemp(path.join(tmpdir(), 'music-metadata-cache-migrate-'));

  try {
    const legacy = dailyDocument({
      tracks: [dailyTrack({ fullPlay: undefined })],
    }) as Record<string, unknown>;
    const legacyTracks = (legacy.tracks as Array<Record<string, unknown>>).map((track) => {
      const { fullPlay: _dropped, ...rest } = track;
      return rest;
    });
    legacy.tracks = legacyTracks;
    await writeFile(path.join(directory, 'daily.json'), JSON.stringify(legacy), 'utf8');

    const cache = module.createMusicMetadataCache({ directory });
    const restored = await cache.readCurrent();
    assert.equal(restored?.date, '2026-08-24');
    assert.equal((restored?.tracks as Array<{ fullPlay: boolean }>)[0]?.fullPlay, false, '缺省 fullPlay 应回填保守值 false');

    // 完全损坏的指针：不再抛错，按无缓存处理（交给快照回退/刷新）
    await writeFile(path.join(directory, 'daily.json'), '{"date":"nope"}', 'utf8');
    assert.equal(await cache.readCurrent(), null);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('service serves a same-day cache without invoking the provider', async () => {
  const module = await loadServiceModule();
  assert.ok(module, 'service module must exist');
  let providerCalls = 0;
  const service = module.createMusicMetadataService({
    adapter: {
      checkLogin: async () => ({ loggedIn: true }),
      fetchDaily: async () => { providerCalls += 1; return { code: 200, data: [] }; },
    },
    cache: {
      readCurrent: async () => dailyDocument(),
      writeCurrent: async () => undefined,
    },
    now: () => new Date('2026-08-24T06:00:00.000Z'),
    createRevision: () => 'revision_new',
  });

  assert.deepEqual(await service.getDaily(), dailyDocument());
  assert.equal(providerCalls, 0);
});

test('service coalesces concurrent refreshes and writes one normalized revision', async () => {
  const module = await loadServiceModule();
  assert.ok(module, 'service module must exist');
  let providerCalls = 0;
  let releaseProvider: (() => void) | undefined;
  const providerReady = new Promise<void>((resolve) => { releaseProvider = resolve; });
  const writes: unknown[] = [];
  const service = module.createMusicMetadataService({
    adapter: {
      checkLogin: async () => ({ loggedIn: true }),
      fetchDaily: async () => {
        providerCalls += 1;
        await providerReady;
        return { code: 200, data: [rawTrack()] };
      },
    },
    cache: {
      readCurrent: async () => null,
      writeCurrent: async (value: unknown) => { writes.push(value); },
    },
    now: () => new Date('2026-08-24T06:00:00.000Z'),
    createRevision: () => 'revision_new',
  });

  const first = service.getDaily();
  const second = service.getDaily();
  releaseProvider?.();
  const [left, right] = await Promise.all([first, second]);

  assert.equal(providerCalls, 1);
  assert.equal(writes.length, 1);
  assert.deepEqual(left, right);
  assert.equal(left.playlistRevision, 'revision_new');
});

test('service returns stale cache on refresh failure and a stable error without cache', async () => {
  const module = await loadServiceModule();
  assert.ok(module, 'service module must exist');
  const old = dailyDocument({ date: '2026-08-23' });
  const failingAdapter = {
    checkLogin: async () => ({ loggedIn: true }),
    fetchDaily: async () => { throw new Error('provider detail must stay private'); },
  };
  const staleService = module.createMusicMetadataService({
    adapter: failingAdapter,
    cache: { readCurrent: async () => old, writeCurrent: async () => undefined },
    now: () => new Date('2026-08-24T06:00:00.000Z'),
    createRevision: () => 'revision_new',
  });
  assert.deepEqual(await staleService.getDaily(), { ...old, stale: true });

  const emptyService = module.createMusicMetadataService({
    adapter: failingAdapter,
    cache: { readCurrent: async () => null, writeCurrent: async () => undefined },
    now: () => new Date('2026-08-24T06:00:00.000Z'),
    createRevision: () => 'revision_new',
  });
  await assert.rejects(
    () => emptyService.getDaily(),
    (error: unknown) => {
      assert.equal(error instanceof module.MusicMetadataServiceError, true);
      assert.equal((error as { code?: string }).code, 'MUSIC_METADATA_UNAVAILABLE');
      assert.doesNotMatch(String(error), /provider detail/);
      return true;
    },
  );
});

test('service maps a provider authorization failure to MUSIC_AUTH_REQUIRED', async () => {
  const module = await loadServiceModule();
  assert.ok(module, 'service module must exist');
  const adapterModule = await loadAdapterModule();
  assert.ok(adapterModule, 'apiEnhancedAdapter module must exist');

  const service = module.createMusicMetadataService({
    adapter: {
      checkLogin: async () => ({ required: true, loggedIn: true }),
      // provider 在 fetchDaily 阶段才回报需要登录（例如 cookie 中途失效）。
      fetchDaily: async () => {
        throw new adapterModule.MusicMetadataProviderError('MUSIC_PROVIDER_AUTH_REQUIRED');
      },
    },
    cache: { readCurrent: async () => null, writeCurrent: async () => undefined },
    now: () => new Date('2026-08-24T06:00:00.000Z'),
    createRevision: () => 'revision_new',
  });

  await assert.rejects(
    () => service.getDaily(),
    (error: unknown) => {
      assert.equal(error instanceof module.MusicMetadataServiceError, true);
      assert.equal((error as { code?: string }).code, 'MUSIC_AUTH_REQUIRED');
      return true;
    },
  );
});

test('service refreshes a public playlist without requiring login', async () => {
  const module = await loadServiceModule();
  assert.ok(module, 'service module must exist');

  let providerCalls = 0;
  const service = module.createMusicMetadataService({
    adapter: {
      // 固定歌单模式：checkLogin 明确回报无需授权。
      checkLogin: async () => ({ required: false, loggedIn: false }),
      fetchDaily: async () => { providerCalls += 1; return { code: 200, data: [rawTrack()] }; },
    },
    cache: { readCurrent: async () => null, writeCurrent: async () => undefined },
    now: () => new Date('2026-08-24T06:00:00.000Z'),
    createRevision: () => 'revision_new',
  });

  const document = await service.getDaily();
  assert.equal(providerCalls, 1);
  assert.equal(document.tracks.length, 1);
  assert.equal(document.playlistRevision, 'revision_new');
});

test('service rejects stale fallback beyond the three-day retention window', async () => {
  const module = await loadServiceModule();
  assert.ok(module, 'service module must exist');
  const ancient = dailyDocument({ date: '2026-08-19', playlistRevision: 'revision_ancient' });
  const service = module.createMusicMetadataService({
    adapter: {
      checkLogin: async () => ({ loggedIn: true }),
      fetchDaily: async () => { throw new Error('provider failure stays private'); },
    },
    cache: { readCurrent: async () => ancient, writeCurrent: async () => undefined },
    now: () => new Date('2026-08-24T06:00:00.000Z'),
    createRevision: () => 'revision_new',
  });

  await assert.rejects(
    () => service.getDaily(),
    (error: unknown) => {
      assert.equal((error as { code?: string }).code, 'MUSIC_METADATA_UNAVAILABLE');
      return true;
    },
  );
});

test('service falls back to a retained snapshot when the current pointer is missing', async () => {
  const module = await loadServiceModule();
  assert.ok(module, 'service module must exist');
  let providerCalls = 0;
  const snapshot = dailyDocument({ date: '2026-08-24', playlistRevision: 'revision_snapshot' });
  const service = module.createMusicMetadataService({
    adapter: {
      checkLogin: async () => ({ loggedIn: true }),
      fetchDaily: async () => { providerCalls += 1; return { code: 200, data: [] }; },
    },
    cache: {
      readCurrent: async () => null,
      readRecentSnapshot: async () => snapshot,
      writeCurrent: async () => undefined,
    },
    // 北京时间 08-24 正午：指针缺失但当日快照存在 → 直接命中，不触发 provider。
    now: () => new Date('2026-08-24T04:00:00.000Z'),
    createRevision: () => 'revision_new',
  });

  // 指针缺失但快照仍是当日（北京时间）→ 直接命中，不触发 provider。
  assert.deepEqual(await service.getDaily(), snapshot);
  assert.equal(providerCalls, 0);
});

test('refreshIfOutdated skips the provider while today’s cache is fresh', async () => {
  const module = await loadServiceModule();
  assert.ok(module, 'service module must exist');
  let providerCalls = 0;
  const service = module.createMusicMetadataService({
    adapter: {
      checkLogin: async () => ({ loggedIn: true }),
      fetchDaily: async () => { providerCalls += 1; return { code: 200, data: [] }; },
    },
    cache: {
      readCurrent: async () => dailyDocument({ date: '2026-08-24' }),
      writeCurrent: async () => undefined,
    },
    // 北京时间 08-24 18:00：当日缓存仍新鲜。
    now: () => new Date('2026-08-24T10:00:00.000Z'),
    createRevision: () => 'revision_new',
  });

  await service.refreshIfOutdated();
  assert.equal(providerCalls, 0);

  // 跨日之后（北京时间已到 08-25）同一次调用改为触发刷新。
  const rolloverService = module.createMusicMetadataService({
    adapter: {
      checkLogin: async () => ({ loggedIn: true }),
      fetchDaily: async () => { providerCalls += 1; return { code: 200, data: [] }; },
    },
    cache: {
      readCurrent: async () => dailyDocument({ date: '2026-08-24' }),
      writeCurrent: async () => undefined,
    },
    now: () => new Date('2026-08-24T23:30:00.000Z'),
    createRevision: () => 'revision_new',
  });
  await rolloverService.refreshIfOutdated();
  assert.equal(providerCalls, 1);
});

function createFakeResponse() {
  const headers = new Map<string, string>();
  return {
    statusCode: 200,
    body: undefined as unknown,
    setHeader(name: string, value: string) { headers.set(name.toLowerCase(), value); },
    getHeader(name: string) { return headers.get(name.toLowerCase()); },
    status(code: number) { this.statusCode = code; return this; },
    json(value: unknown) { this.body = value; return this; },
  };
}

test('daily handler returns cacheable public data and stable no-store failures', async () => {
  const module = await loadRouterModule();
  assert.ok(module, 'router module must exist');

  const successResponse = createFakeResponse();
  await module.createDailyMusicHandler({
    getDaily: async () => dailyDocument(),
  })({}, successResponse);
  assert.equal(successResponse.statusCode, 200);
  assert.equal(successResponse.getHeader('cache-control'), 'public, max-age=300, stale-while-revalidate=3600');
  assert.equal(successResponse.getHeader('etag'), '"revision_cached"');
  assert.deepEqual(successResponse.body, dailyDocument());

  const failureResponse = createFakeResponse();
  await module.createDailyMusicHandler({
    getDaily: async () => { throw new Error('private provider failure'); },
  })({}, failureResponse);
  assert.equal(failureResponse.statusCode, 503);
  assert.equal(failureResponse.getHeader('cache-control'), 'no-store');
  assert.deepEqual(failureResponse.body, {
    error: {
      code: 'MUSIC_METADATA_UNAVAILABLE',
      message: '每日推荐暂时不可用',
      retryable: true,
    },
  });
});

async function flushMicrotasks() {
  await new Promise<void>((resolve) => setImmediate(resolve));
}

test('scheduler computes the delay to the next 06:00 Beijing time', async () => {
  const module = await loadSchedulerModule();
  assert.ok(module, 'scheduler module must exist');

  const HOUR_MS = 3_600_000;
  // 13:00 CST → 当日 06:00 已过，等 17 小时。
  assert.equal(
    module.computeNextMorningRefreshDelay(new Date('2026-08-24T05:00:00.000Z')),
    17 * HOUR_MS,
  );
  // 07:00 CST（次日）→ 距下一个 06:00 还差 23 小时。
  assert.equal(
    module.computeNextMorningRefreshDelay(new Date('2026-08-24T23:00:00.000Z')),
    23 * HOUR_MS,
  );
  // 恰好到点时按“已触发”处理，顺延一整天。
  assert.equal(
    module.computeNextMorningRefreshDelay(new Date('2026-08-24T22:00:00.000Z')),
    24 * HOUR_MS,
  );
  assert.throws(() => module.computeNextMorningRefreshDelay(new Date('not-a-date')), /valid Date/i);
});

test('scheduler runs a catch-up refresh on start and re-arms after each tick', async () => {
  const module = await loadSchedulerModule();
  assert.ok(module, 'scheduler module must exist');

  const calls: string[] = [];
  interface FakeTimer { cb: () => void; delay: number; cancelled?: boolean }
  const timers: FakeTimer[] = [];
  const scheduler = module.createDailyMusicRefreshScheduler({
    service: { refreshIfOutdated: async () => { calls.push('refresh'); } },
    now: () => new Date('2026-08-24T10:00:00.000Z'),
    scheduleTimer: (cb: () => void, delayMs: number) => {
      const timer: FakeTimer = { cb, delay: delayMs };
      timers.push(timer);
      return timer;
    },
    cancelTimer: (timer: FakeTimer) => { timer.cancelled = true; },
  });

  scheduler.start();
  await flushMicrotasks();
  assert.deepEqual(calls, ['refresh'], '启动补跑应立即执行一次');
  assert.equal(timers.length, 1);
  assert.equal(
    timers[0]?.delay,
    module.computeNextMorningRefreshDelay(new Date('2026-08-24T10:00:00.000Z')),
  );

  timers[0]?.cb();
  await flushMicrotasks();
  assert.deepEqual(calls, ['refresh', 'refresh'], '到点触发后应再次刷新并重排');
  assert.equal(timers.length, 2);

  scheduler.stop();
  assert.equal(timers[1]?.cancelled, true);

  // 停止后允许重新启动（例如测试或受控运维场景）。
  scheduler.start();
  assert.equal(timers.length, 3);
  scheduler.stop();
});

test('scheduler keeps scheduling when the refresh fails and never leaks provider errors', async () => {
  const module = await loadSchedulerModule();
  assert.ok(module, 'scheduler module must exist');

  const timers: Array<{ cb: () => void; delay: number }> = [];
  const scheduler = module.createDailyMusicRefreshScheduler({
    service: { refreshIfOutdated: async () => { throw new Error('private provider failure'); } },
    now: () => new Date('2026-08-24T10:00:00.000Z'),
    scheduleTimer: (cb: () => void, delayMs: number) => {
      const timer = { cb, delay: delayMs };
      timers.push(timer);
      return timer;
    },
    cancelTimer: () => undefined,
  });

  scheduler.start();
  await flushMicrotasks();
  timers[0]?.cb();
  await flushMicrotasks();

  assert.equal(timers.length >= 2, true, '刷新失败后仍必须排下一次');
  scheduler.stop();
});
