import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  MUSIC_CAPABILITY_CRITERIA,
  assertSafeCapabilityRecord,
  evaluateMusicCapability,
} from '../server/music/capability.ts';

const fixedInterfaceSource = 'https://github.com/NeteaseCloudMusicApiEnhanced/api-enhanced/blob/d55d92cd0031d7c7746b7068faecd7ade1d354ac/README.MD';
const providerRepoSource = 'https://github.com/NeteaseCloudMusicApiEnhanced/api-enhanced';
const unofficialHttpsSource = 'https://example.com/not-an-official-source';
const interfaceVersion = 'NeteaseCloudMusicApiEnhanced/api-enhanced@d55d92cd0031d7c7746b7068faecd7ade1d354ac';
const checkedAt = '2026-09-07T00:00:00.000Z';
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const capabilityRecordPath = path.join(repoRoot, 'data/music-capability.json');
const capabilityCliPath = path.join(repoRoot, 'scripts/verify-music-capability.mjs');
const criterionKeys = Object.keys(MUSIC_CAPABILITY_CRITERIA);
const mediaCriterionKeys = [
  'anonymousServerRetransmission',
  'sharedPlaybackTerms',
  'rangeAndSeek',
  'expiryRenewal',
  'browserSecretIsolation',
] as const;

const documentationCapabilityNames = Object.freeze({
  playableClassification: 'track-playable-classification',
  publicExternalUrl: 'public-song-link-format',
});

const mediaCapabilityNames = Object.freeze({
  anonymousServerRetransmission: 'anonymous-server-retransmission',
  sharedPlaybackTerms: 'shared-playback-terms',
  rangeAndSeek: 'single-range-and-seek',
  expiryRenewal: 'media-expiry-renewal',
  browserSecretIsolation: 'browser-secret-isolation',
});

const documentationCapabilityNotes = Object.freeze({
  playableClassification: '接口按网易惯例透传 fee 与 privilege 字段，可区分不可播曲目；适配器据 privilege.pl 判定可播。',
  publicExternalUrl: '公共歌曲外链由站点按网易公开歌曲页格式自构（music.163.com/#/song?id=），接口只需返回曲目标识。',
});

function documentationEvidence(key: keyof typeof documentationCapabilityNotes) {
  return {
    kind: 'official-documentation',
    checkedAt,
    validUntil: null,
    capabilityName: documentationCapabilityNames[key],
    interfaceVersion,
    source: fixedInterfaceSource,
    note: documentationCapabilityNotes[key],
  };
}

function mediaEvidence(key: typeof mediaCriterionKeys[number]) {
  const common = {
    kind: 'official-media-authorization',
    checkedAt,
    validUntil: '2027-09-07T00:00:00.000Z',
    capabilityName: mediaCapabilityNames[key],
    interfaceVersion: 'NetEase-open-platform@2026-09-07',
    source: providerRepoSource,
    note: `Synthetic authorization audit for ${key}`,
    termsReference: 'website-playback-terms-v1',
    applicationFingerprintSha256: 'a'.repeat(64),
    authorizationDigestSha256: 'b'.repeat(64),
    registeredDomains: ['https://example.com'],
  };

  switch (key) {
    case 'anonymousServerRetransmission':
      return { ...common, anonymousVisitors: true, serverRetransmission: true };
    case 'sharedPlaybackTerms':
      return { ...common, sharedPlayback: true };
    case 'rangeAndSeek':
      return { ...common, singleRange: true, httpStatuses: [200, 206, 416] };
    case 'expiryRenewal':
      return { ...common, expirySignal: 'expires-at', renewalBeforeHeaders: true };
    case 'browserSecretIsolation':
      return {
        ...common,
        browserReceivesAccountState: false,
        browserReceivesApplicationSecrets: false,
        browserReceivesSignedMediaUrl: false,
      };
  }
}

function makeRecord() {
  return {
    schemaVersion: 1,
    checkedAt,
    status: 'blocked',
    provider: 'NeteaseCloudMusicApiEnhanced API',
    package: { name: '@neteasecloudmusicapienhanced/api', version: '4.40.1' },
    criteria: {
      anonymousServerRetransmission: { passed: false, evidence: [] },
      sharedPlaybackTerms: { passed: false, evidence: [] },
      rangeAndSeek: { passed: false, evidence: [] },
      expiryRenewal: { passed: false, evidence: [] },
      playableClassification: { passed: true, evidence: [documentationEvidence('playableClassification')] },
      publicExternalUrl: { passed: true, evidence: [documentationEvidence('publicExternalUrl')] },
      browserSecretIsolation: { passed: false, evidence: [] },
    },
    findings: [
      '歌单元数据经由自托管的 api-enhanced 服务获取；登录态仅存于服务端配置，不进浏览器。',
      '未记录 browser media URL；媒体与安全门槛仍需不可变授权证据。',
    ],
    sources: [
      fixedInterfaceSource,
      providerRepoSource,
      'https://www.npmjs.com/package/@neteasecloudmusicapienhanced/api',
    ],
  };
}

function cloneRecord() {
  return JSON.parse(JSON.stringify(makeRecord()));
}

function readCheckedInCapabilityRecord() {
  assert.equal(existsSync(capabilityRecordPath), true, 'checked-in music capability record is required');
  return JSON.parse(readFileSync(capabilityRecordPath, 'utf8'));
}

test('declares all seven criteria in stable order and freezes the map', () => {
  assert.deepEqual(criterionKeys, [
    'anonymousServerRetransmission',
    'sharedPlaybackTerms',
    'rangeAndSeek',
    'expiryRenewal',
    'playableClassification',
    'publicExternalUrl',
    'browserSecretIsolation',
  ]);
  assert.equal(Object.isFrozen(MUSIC_CAPABILITY_CRITERIA), true);
});

test('checked-in record is valid, blocked, and reports all five hard-gate criteria', () => {
  const record = readCheckedInCapabilityRecord();

  assert.doesNotThrow(() => assertSafeCapabilityRecord(record));
  assert.deepEqual(evaluateMusicCapability(record), {
    status: 'blocked',
    metadataStatus: 'passed',
    streamStatus: 'blocked',
    missingCriteria: [...mediaCriterionKeys],
    missingMetadataCriteria: [],
    missingStreamCriteria: [...mediaCriterionKeys],
  });
  assert.equal(record.provider, 'NeteaseCloudMusicApiEnhanced API');
});

test('checked-in documentation evidence carries criterion-specific immutable audit metadata', () => {
  const record = readCheckedInCapabilityRecord();

  for (const key of Object.keys(documentationCapabilityNames) as Array<keyof typeof documentationCapabilityNames>) {
    assert.deepEqual(record.criteria[key].evidence[0], documentationEvidence(key));
  }
});

test('checked-in record contains no raw secrets or media locator schemes', () => {
  const raw = readFileSync(capabilityRecordPath, 'utf8');

  assert.doesNotMatch(raw, /-----BEGIN|MIIE[A-Za-z0-9+/=]|(?:app.?id|app.?secret|private.?key|cookie|token|session)\s*[:=]/i);
  assert.doesNotMatch(raw, /data:audio|blob:/i);
});

test('generic application evidence cannot fabricate an all-passed record', () => {
  const record = cloneRecord();
  for (const key of mediaCriterionKeys) {
    record.criteria[key] = {
      passed: true,
      evidence: [{ source: providerRepoSource, note: `Generic note for ${key}` }],
    };
  }
  record.status = 'passed';

  assert.throws(() => assertSafeCapabilityRecord(record), /authorization|audit|approved|status|kind/i);
});

test('well-formed future media audits remain blocked while the approved digest policy is empty', () => {
  const record = cloneRecord();
  for (const key of mediaCriterionKeys) {
    record.criteria[key] = { passed: true, evidence: [mediaEvidence(key)] };
  }

  assert.doesNotThrow(() => assertSafeCapabilityRecord(record));
  assert.deepEqual(evaluateMusicCapability(record), {
    status: 'blocked',
    metadataStatus: 'passed',
    streamStatus: 'blocked',
    missingCriteria: [...mediaCriterionKeys],
    missingMetadataCriteria: [],
    missingStreamCriteria: [...mediaCriterionKeys],
  });
});

test('documentation evidence is exact and criterion-specific', () => {
  const invalidCases = [
    ['kind', 'generic-documentation'],
    ['checkedAt', '2026-08-24T00:00:00+00:00'],
    ['capabilityName', 'generic-capability'],
    ['interfaceVersion', ''],
    ['validUntil', checkedAt],
    ['source', unofficialHttpsSource],
  ] as const;

  for (const key of Object.keys(documentationCapabilityNames) as Array<keyof typeof documentationCapabilityNames>) {
    for (const [field, value] of invalidCases) {
      const record = cloneRecord();
      record.criteria[key].evidence[0][field] = value;
      assert.throws(
        () => assertSafeCapabilityRecord(record),
        /kind|checkedAt|capabilityName|interfaceVersion|validUntil|source|official|immutable/i,
        `${key}.${field}`,
      );
    }
  }
});

test('future media evidence requires the common authorization audit schema', () => {
  const requiredFields = [
    'kind',
    'checkedAt',
    'validUntil',
    'capabilityName',
    'interfaceVersion',
    'termsReference',
    'applicationFingerprintSha256',
    'authorizationDigestSha256',
    'registeredDomains',
  ];

  for (const field of requiredFields) {
    const record = cloneRecord();
    const evidence = mediaEvidence('rangeAndSeek');
    delete evidence[field];
    record.criteria.rangeAndSeek = { passed: true, evidence: [evidence] };
    assert.throws(
      () => assertSafeCapabilityRecord(record),
      /authorization|audit|checkedAt|validUntil|capability|interface|terms|fingerprint|digest|domain|source|kind/i,
      field,
    );
  }
});

test('future media evidence enforces criterion-specific affirmative capabilities', () => {
  const mutations = {
    anonymousServerRetransmission: (evidence) => { evidence.serverRetransmission = false; },
    sharedPlaybackTerms: (evidence) => { evidence.sharedPlayback = false; },
    rangeAndSeek: (evidence) => { evidence.httpStatuses = [200, 206]; },
    expiryRenewal: (evidence) => { evidence.expirySignal = ''; },
    browserSecretIsolation: (evidence) => { evidence.browserReceivesSignedMediaUrl = true; },
  };

  for (const key of mediaCriterionKeys) {
    const record = cloneRecord();
    const evidence = mediaEvidence(key);
    mutations[key](evidence);
    record.criteria[key] = { passed: true, evidence: [evidence] };
    assert.throws(() => assertSafeCapabilityRecord(record), /criterion|authorization|range|status|expiry|browser|retransmission|playback/i, key);
  }
});

test('requires the exact provider, package name, and a semver-like package version', () => {
  const invalidCases = [
    ['provider', 'NetEase Cloud Music'],
    ['package.name', 'ncm-cli'],
    ['package.version', 'latest'],
  ] as const;

  for (const [field, value] of invalidCases) {
    const record = cloneRecord();
    if (field === 'provider') record.provider = value;
    if (field === 'package.name') record.package.name = value;
    if (field === 'package.version') record.package.version = value;
    assert.throws(() => assertSafeCapabilityRecord(record), /provider|package|version/i, field);
  }
});

test('rejects sensitive material hidden in findings, notes, and safely named fields', () => {
  const cases = [
    (record) => { record.findings[0] = 'appId = placeholder-credential'; },
    (record) => { record.findings[0] = 'Authorization: Bearer fake-header-credential'; },
    (record) => { record.findings[0] = 'Bearer fake-standalone-credential'; },
    (record) => { record.findings[0] = 'eyJmYWtlIjoidGVzdCJ9.ZmFrZS1wYXlsb2Fk.ZmFrZS1zaWduYXR1cmU'; },
    (record) => { record.findings[0] = 'MUSIC_U=fake-netease-cookie-value'; },
    (record) => { record.findings[0] = 'Cookie: MUSIC_U=fake-cookie-header-value'; },
    (record) => { record.findings[0] = 'login token fake-natural-language-value'; },
    (record) => { record.criteria.playableClassification.evidence[0].note = '-----BEGIN PRIVATE KEY----- placeholder'; },
    (record) => { record.audit = { summary: `MIIE${'A'.repeat(32)}` }; },
    (record) => { record.audit = { summary: 'A'.repeat(96) }; },
    (record) => { record.audit = { summary: 'https://cdn.example.invalid/audio.mp3' }; },
    (record) => { record.audit = { summary: 'data:audio/mpeg;base64,AAAA' }; },
    (record) => { record.audit = { summary: 'blob:https://example.com/placeholder' }; },
  ];

  for (const mutate of cases) {
    const record = cloneRecord();
    mutate(record);
    assert.throws(() => assertSafeCapabilityRecord(record), /sensitive|credential|secret|key material|media URL/i);
  }
});

test('does not confuse explanatory media-URL text with an actual locator', () => {
  const record = cloneRecord();
  record.findings = ['未记录 browser media URL，也没有将签名地址发送到浏览器。'];

  assert.doesNotThrow(() => assertSafeCapabilityRecord(record));
});

test('accepts security prose that names absent authentication mechanisms without credential values', () => {
  const safeFindings = [
    'Bearer authentication remains unsupported.',
    'Authorization: unavailable for anonymous visitors.',
    'Login token handling remains server-side.',
  ];

  for (const finding of safeFindings) {
    const record = cloneRecord();
    record.findings = [finding];
    assert.doesNotThrow(() => assertSafeCapabilityRecord(record), finding);
  }
});

test('rejects sensitive key variants and unsafe official-source URL forms recursively', () => {
  const sensitiveRecord = cloneRecord();
  sensitiveRecord.criteria.playableClassification.evidence[0].safeContainer = { session_id: 'placeholder' };
  assert.throws(() => assertSafeCapabilityRecord(sensitiveRecord), /sensitive field/i);

  const rejectedSources = [
    'http://github.com/NeteaseCloudMusicApiEnhanced/api-enhanced',
    'https://example.com/NeteaseCloudMusicApiEnhanced/api-enhanced',
    'https://user:password@github.com/NeteaseCloudMusicApiEnhanced/api-enhanced',
    'https://github.com:8443/NeteaseCloudMusicApiEnhanced/api-enhanced',
    'https://github.com/NeteaseCloudMusicApiEnhanced/api-enhanced?token=placeholder',
    'https://github.com/NeteaseCloudMusicApiEnhanced/api-enhanced/blob/master/README.MD',
  ];
  for (const source of rejectedSources) {
    const record = cloneRecord();
    record.sources[0] = source;
    assert.throws(() => assertSafeCapabilityRecord(record), /official|HTTPS|URL|credential|port|query|sensitive/i, source);
  }
});

test('rejects malformed JSON object shapes before semantic validation', () => {
  const sparseRecord = cloneRecord();
  sparseRecord.criteria.playableClassification.evidence = new Array(1);
  assert.throws(() => assertSafeCapabilityRecord(sparseRecord), /dense|own|array/i);

  const accessorRecord = cloneRecord();
  Object.defineProperty(accessorRecord, 'checkedAt', {
    configurable: true,
    enumerable: true,
    get: () => checkedAt,
  });
  assert.throws(() => assertSafeCapabilityRecord(accessorRecord), /accessor|data|JSON/i);

  const customPrototype = cloneRecord();
  Object.setPrototypeOf(customPrototype.criteria.rangeAndSeek, { inherited: true });
  assert.throws(() => assertSafeCapabilityRecord(customPrototype), /plain object/i);
});

test('capability CLI resolves its default record from the repository, not caller cwd', async () => {
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), 'music-capability-cwd-'));

  try {
    const result = spawnSync(process.execPath, [capabilityCliPath], {
      cwd: temporaryDirectory,
      encoding: 'utf8',
    });

    assert.equal(result.status, 2);
    assert.equal(result.stderr, '');
    assert.equal(JSON.parse(result.stdout).status, 'blocked');
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});

test('capability CLI keeps explicit relative record paths relative to caller cwd', async () => {
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), 'music-capability-explicit-'));
  const recordPath = path.join(temporaryDirectory, 'record.json');

  try {
    await writeFile(recordPath, JSON.stringify(makeRecord()), 'utf8');
    const result = spawnSync(process.execPath, [capabilityCliPath, 'record.json'], {
      cwd: temporaryDirectory,
      encoding: 'utf8',
    });

    assert.equal(result.status, 2);
    assert.equal(result.stderr, '');
    assert.equal(JSON.parse(result.stdout).status, 'blocked');
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});

test('capability CLI emits one sanitized blocked JSON line and hides invalid details', () => {
  const record = readCheckedInCapabilityRecord();
  const expected = evaluateMusicCapability(record);
  const blocked = spawnSync(process.execPath, [capabilityCliPath], { cwd: repoRoot, encoding: 'utf8' });

  assert.equal(blocked.status, 2);
  assert.equal(blocked.stderr, '');
  assert.equal(blocked.stdout, `${JSON.stringify({
    status: 'blocked',
    checkedAt: record.checkedAt,
    missingCriteria: expected.missingCriteria,
  })}\n`);

  const invalid = spawnSync(process.execPath, [capabilityCliPath, 'does-not-exist.json'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  assert.equal(invalid.status, 1);
  assert.equal(invalid.stdout, '');
  assert.equal(invalid.stderr, 'MUSIC_CAPABILITY_RECORD_INVALID\n');
});

test('status-to-exit mapping is independently testable without a fabricated passed record', async () => {
  const capabilityModule = await import('../server/music/capability.ts') as Record<string, unknown>;
  const mapStatus = capabilityModule.capabilityStatusToExitCode;

  assert.equal(typeof mapStatus, 'function');
  assert.equal(mapStatus('passed'), 0);
  assert.equal(mapStatus('blocked'), 2);
});
