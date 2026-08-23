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
} from '../server/music/capability.js';

const criterionKeys = Object.keys(MUSIC_CAPABILITY_CRITERIA);
const officialSource = 'https://developer.music.163.com/st/developer/apply/account?type=INDIVIDUAL';
const officialSkillSource = 'https://github.com/NetEase/skills/blob/58ff0771d6977feb847d6bfe322280eec4bec004/netease-music-cli/SKILL.md';
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const capabilityRecordPath = path.join(repoRoot, 'data/music-capability.json');
const capabilityCliPath = path.join(repoRoot, 'scripts/verify-music-capability.mjs');

function readCheckedInCapabilityRecord() {
  assert.equal(existsSync(capabilityRecordPath), true, 'checked-in music capability record is required');
  return JSON.parse(readFileSync(capabilityRecordPath, 'utf8'));
}

function makeRecord(
  overrides: Record<string, { passed: boolean; evidence: Array<{ source: string; note: string }> }> = {},
) {
  const criteria = Object.fromEntries(
    criterionKeys.map((key) => [
      key,
      overrides[key] ?? {
        passed: true,
        evidence: [{ source: officialSource, note: `Evidence for ${key}` }],
      },
    ]),
  );

  const status = criterionKeys.every((key) => criteria[key].passed === true && criteria[key].evidence.length > 0)
    ? 'passed'
    : 'blocked';

  return {
    schemaVersion: 1,
    checkedAt: '2026-08-24T00:00:00.000Z',
    status,
    provider: 'synthetic',
    package: { name: '@music163/ncm-cli', version: '0.1.6' },
    criteria,
    findings: ['Synthetic validation finding'],
    sources: [officialSource],
  };
}

function makeCompleteRecord() {
  const record = makeRecord();
  return {
    ...record,
    checkedAt: '2026-08-24T00:00:00.000Z',
    status: 'passed',
    package: { name: '@music163/ncm-cli', version: '0.1.6' },
    findings: ['Synthetic validation finding'],
    sources: [officialSource],
  };
}

test('checked-in music capability record is safe and blocked', () => {
  const record = readCheckedInCapabilityRecord();

  assert.doesNotThrow(() => assertSafeCapabilityRecord(record));
  assert.equal(evaluateMusicCapability(record).status, 'blocked');
});

test('checked-in passed criteria use the fixed official skill evidence source', () => {
  const record = readCheckedInCapabilityRecord();

  assert.equal(record.criteria.playableClassification.evidence[0].source, officialSkillSource);
  assert.equal(record.criteria.publicExternalUrl.evidence[0].source, officialSkillSource);
});

test('checked-in music capability record contains no sensitive raw terms', () => {
  assert.doesNotMatch(readFileSync(capabilityRecordPath, 'utf8'), /AppSecret|PrivateKey|MIIE|cookie|token/i);
});

test('capability CLI emits the blocked result as one JSON line', () => {
  const record = readCheckedInCapabilityRecord();
  const expected = evaluateMusicCapability(record);
  const result = spawnSync(process.execPath, [capabilityCliPath], {
    cwd: repoRoot,
    encoding: 'utf8',
  });

  assert.equal(result.status, 2);
  assert.equal(result.stderr, '');
  const expectedOutput = {
    status: 'blocked',
    checkedAt: record.checkedAt,
    missingCriteria: expected.missingCriteria,
  };
  assert.equal(result.stdout, `${JSON.stringify(expectedOutput)}\n`);
  assert.deepEqual(JSON.parse(result.stdout), expectedOutput);
});

test('capability CLI hides invalid-record details', () => {
  const result = spawnSync(process.execPath, [capabilityCliPath, 'data/does-not-exist.json'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });

  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, 'MUSIC_CAPABILITY_RECORD_INVALID\n');
});

test('requires canonical v1 metadata and rejects metadata drift', () => {
  const invalidCases = [
    {
      name: 'missing checkedAt',
      mutate: (record: Record<string, unknown>) => { delete record.checkedAt; },
      message: /checkedAt/i,
    },
    {
      name: 'invalid checkedAt',
      mutate: (record: Record<string, unknown>) => { record.checkedAt = '2026-08-24T00:00:00+00:00'; },
      message: /checkedAt/i,
    },
    {
      name: 'typed checkedAt',
      mutate: (record: Record<string, unknown>) => { record.checkedAt = 20260824; },
      message: /checkedAt/i,
    },
    {
      name: 'status mismatch',
      mutate: (record: Record<string, unknown>) => { record.status = 'blocked'; },
      message: /status/i,
    },
    {
      name: 'bad provider',
      mutate: (record: Record<string, unknown>) => { record.provider = ''; },
      message: /provider/i,
    },
    {
      name: 'bad package',
      mutate: (record: Record<string, unknown>) => { record.package = {}; },
      message: /package/i,
    },
    {
      name: 'bad findings',
      mutate: (record: Record<string, unknown>) => { record.findings = ['']; },
      message: /findings/i,
    },
    {
      name: 'bad sources',
      mutate: (record: Record<string, unknown>) => { record.sources = ['https://example.com/not-approved']; },
      message: /source|official/i,
    },
  ];

  for (const invalidCase of invalidCases) {
    const record = JSON.parse(JSON.stringify(makeCompleteRecord())) as Record<string, unknown>;
    invalidCase.mutate(record);
    assert.throws(() => assertSafeCapabilityRecord(record), invalidCase.message, invalidCase.name);
  }
});

test('capability CLI accepts a complete passing record with exit 0', async () => {
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), 'music-capability-passing-'));
  const recordPath = path.join(temporaryDirectory, 'record.json');
  const record = makeCompleteRecord();

  try {
    await writeFile(recordPath, JSON.stringify(record), 'utf8');
    const result = spawnSync(process.execPath, [capabilityCliPath, recordPath], {
      cwd: repoRoot,
      encoding: 'utf8',
    });
    const expectedOutput = {
      status: 'passed',
      checkedAt: record.checkedAt,
      missingCriteria: [],
    };

    assert.equal(result.status, 0);
    assert.equal(result.stderr, '');
    assert.equal(result.stdout, `${JSON.stringify(expectedOutput)}\n`);
    assert.deepEqual(JSON.parse(result.stdout), expectedOutput);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});

test('capability CLI hides invalid JSON parse details', async () => {
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), 'music-capability-invalid-json-'));
  const recordPath = path.join(temporaryDirectory, 'record.json');

  try {
    await writeFile(recordPath, '{ invalid json', 'utf8');
    const result = spawnSync(process.execPath, [capabilityCliPath, recordPath], {
      cwd: repoRoot,
      encoding: 'utf8',
    });

    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, 'MUSIC_CAPABILITY_RECORD_INVALID\n');
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});

test('capability CLI hides validation failure details', async () => {
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), 'music-capability-invalid-record-'));
  const recordPath = path.join(temporaryDirectory, 'record.json');

  try {
    await writeFile(recordPath, '{}', 'utf8');
    const result = spawnSync(process.execPath, [capabilityCliPath, recordPath], {
      cwd: repoRoot,
      encoding: 'utf8',
    });

    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, 'MUSIC_CAPABILITY_RECORD_INVALID\n');
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});

test('returns every unmet criterion in declaration order and fails closed', () => {
  const record = makeRecord({
    sharedPlaybackTerms: { passed: false, evidence: [{ source: officialSource, note: 'Not granted' }] },
    playableClassification: { passed: false, evidence: [] },
  });

  assert.deepEqual(evaluateMusicCapability(record), {
    status: 'blocked',
    missingCriteria: ['sharedPlaybackTerms', 'playableClassification'],
  });
});

test('passes only when every criterion is true and has evidence', () => {
  assert.deepEqual(evaluateMusicCapability(makeRecord()), {
    status: 'passed',
    missingCriteria: [],
  });
});

test('fails closed when a passed criterion has no evidence', () => {
  const record = makeRecord({
    rangeAndSeek: { passed: true, evidence: [] },
  });
  record.status = 'blocked';

  assert.deepEqual(evaluateMusicCapability(record), {
    status: 'blocked',
    missingCriteria: ['rangeAndSeek'],
  });
});

test('rejects secret-shaped keys recursively', () => {
  const record = makeRecord();
  record.criteria.anonymousServerRetransmission.evidence[0].details = {
    nestedMediaUrl: 'https://example.com/audio.mp3',
  };

  assert.throws(() => assertSafeCapabilityRecord(record), /sensitive field|media.?url/i);
});

test('rejects malformed schema and criterion keys', () => {
  const wrongVersion = makeRecord();
  wrongVersion.schemaVersion = 2;
  assert.throws(() => assertSafeCapabilityRecord(wrongVersion), /schemaVersion/i);

  const extraCriterion = makeRecord();
  extraCriterion.criteria.unexpected = {
    passed: true,
    evidence: [{ source: officialSource, note: 'Unexpected' }],
  };
  assert.throws(() => assertSafeCapabilityRecord(extraCriterion), /criterion|criteria/i);
});

test('requires HTTPS source and non-empty evidence note', () => {
  const invalidSource = makeRecord();
  invalidSource.criteria.rangeAndSeek.evidence[0].source = 'http://music.163.com/terms';
  assert.throws(() => assertSafeCapabilityRecord(invalidSource), /HTTPS|source/i);

  const invalidNote = makeRecord();
  invalidNote.criteria.rangeAndSeek.evidence[0].note = '   ';
  assert.throws(() => assertSafeCapabilityRecord(invalidNote), /note/i);
});

test('declares all seven criteria in order and freezes the criteria map', () => {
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

test('accepts only documented official evidence source URL forms', () => {
  const allowedSources = [
    'https://developer.music.163.com/st/developer/apply/account?type=INDIVIDUAL',
    'https://developer.music.163.com/st/developer/apply/account',
    'https://www.npmjs.com/package/@music163/ncm-cli',
    'https://npmjs.com/package/@music163/ncm-cli',
    'https://npmjs.com/package/@music163/ncm-cli/',
    'https://github.com/NetEase/skills',
    'https://github.com/NetEase/skills/',
    'https://github.com/NetEase/skills/blob/master/README.md',
    'https://github.com/NetEase/skills/blob/0123456789abcdef0123456789abcdef01234567/README.md',
    'https://github.com/NetEase/skills/blob/master/netease-music-cli/SKILL.md',
    'https://github.com/NetEase/skills/blob/master/ncm-cli-setup/SKILL.md',
  ];

  for (const source of allowedSources) {
    const record = makeRecord();
    record.criteria.rangeAndSeek.evidence[0].source = source;
    assert.doesNotThrow(() => assertSafeCapabilityRecord(record), source);
  }
});

test('rejects non-official, credentialed, non-default-port, sensitive-query, and media URLs', () => {
  const rejectedSources = [
    'https://example.com/official',
    'https://music.163.com/song?id=1',
    'https://developer.music.163.com/docs/capability',
    'https://user:password@music.163.com/docs',
    'https://music.163.com:8443/docs',
    'https://music.163.com/song?id=1&token=secret',
    'https://music.163.com/audio/song.mp3',
    'https://music.163.com/audio/song%2Emp3',
    'https://music.163.com/audio/song',
    'https://developer.music.163.com/st/developer/audio/song.mp3',
    'https://developer.music.163.com/st/developer/audio/song%2Emp3',
    'https://developer.music.163.com/st/developer/audio/song',
    'https://developer.music.163.com/st/developer/not-a-documented-source',
    'https://github.com/OtherOrg/ncm-cli/blob/main/README.md',
    'https://github.com/NetEase/ncm-cli/issues/1',
    'https://github.com/NetEase/skills/issues/1',
    'https://github.com/NetEase/skills/discussions/1',
    'https://github.com/NetEase/skills/pull/1',
    'https://github.com/NetEase/skills/blob/main/README.md',
    'https://github.com/NetEase/skills/blob/0123456789abcdef0123456789abcdef0123456/README.md',
    'https://github.com/NetEase/skills/blob/master/CONTRIBUTING.md',
    'https://npmjs.com/package/other-package',
  ];

  for (const source of rejectedSources) {
    const record = makeRecord();
    record.criteria.rangeAndSeek.evidence[0].source = source;
    assert.throws(() => assertSafeCapabilityRecord(record), /official|HTTPS|URL|sensitive|media|credential|port/i, source);
  }
});

test('rejects sensitive fragment markers after decoding', () => {
  const sensitiveFragments = ['appId', 'app%2Dsecret', 'privateKey', 'cookie', 'token', 'qrCodePayload', 'session_id', 'login-state', 'mediaUrl'];

  for (const fragment of sensitiveFragments) {
    const record = makeRecord();
    record.criteria.rangeAndSeek.evidence[0].source = `${officialSource}#section-${fragment}`;
    assert.throws(() => assertSafeCapabilityRecord(record), /sensitive|fragment/i, fragment);
  }

  const safeFragment = makeRecord();
  safeFragment.criteria.rangeAndSeek.evidence[0].source = `${officialSource}#type-individual`;
  assert.doesNotThrow(() => assertSafeCapabilityRecord(safeFragment));

  const malformedFragment = makeRecord();
  malformedFragment.criteria.rangeAndSeek.evidence[0].source = `${officialSource}#bad%ZZ`;
  assert.throws(() => assertSafeCapabilityRecord(malformedFragment), /decode|URL|fragment/i);
});

test('enforces per-source query schemas', () => {
  const rejectedSources = [
    'https://developer.music.163.com/st/developer/apply/account?redirect=https%3A%2F%2Fevil.example%2Faudio.mp3',
    'https://developer.music.163.com/st/developer/apply/account?type=demo-token-value',
    'https://developer.music.163.com/st/developer/apply/account?type=INDIVIDUAL&type=INDIVIDUAL',
    'https://developer.music.163.com/st/developer/apply/account?type=INDIVIDUAL&extra=1',
    'https://developer.music.163.com/st/developer/docs?type=INDIVIDUAL',
    'https://npmjs.com/package/@music163/ncm-cli?download=1',
    'https://github.com/NetEase/skills?ref=master',
  ];

  for (const source of rejectedSources) {
    const record = makeRecord();
    record.criteria.rangeAndSeek.evidence[0].source = source;
    assert.throws(() => assertSafeCapabilityRecord(record), /query|parameter|type|official/i, source);
  }

  const allowedSources = [
    'https://developer.music.163.com/st/developer/apply/account',
    'https://developer.music.163.com/st/developer/apply/account?type=INDIVIDUAL',
  ];
  for (const source of allowedSources) {
    const record = makeRecord();
    record.criteria.rangeAndSeek.evidence[0].source = source;
    assert.doesNotThrow(() => assertSafeCapabilityRecord(record), source);
  }
});

test('rejects malformed percent-encoded official paths', () => {
  const record = makeRecord();
  record.criteria.rangeAndSeek.evidence[0].source = 'https://developer.music.163.com/st/developer/apply%ZZ?type=INDIVIDUAL';
  assert.throws(() => assertSafeCapabilityRecord(record), /decode|URL|path/i);
});

test('rejects every sensitive key variant at root, object, and array depth', () => {
  const sensitiveKeys = [
    'appId', 'app_id', 'app-id', 'appSecret', 'privateKey', 'cookie', 'token',
    'qrPayload', 'qr_code_payload', 'qrCodePayload', 'sessionId', 'loginState', 'mediaUrl',
  ];

  for (const key of sensitiveKeys) {
    const rootRecord = makeRecord();
    rootRecord[key] = 'secret';
    assert.throws(() => assertSafeCapabilityRecord(rootRecord), /sensitive field/i, `root ${key}`);

    const objectRecord = makeRecord();
    objectRecord.findings = { nested: { [key]: 'secret' } };
    assert.throws(() => assertSafeCapabilityRecord(objectRecord), /sensitive field/i, `object ${key}`);

    const arrayRecord = makeRecord();
    arrayRecord.sources = [{ nested: { [key]: 'secret' } }];
    assert.throws(() => assertSafeCapabilityRecord(arrayRecord), /sensitive field/i, `array ${key}`);
  }
});

test('rejects sparse, accessor, symbol, and extra-property arrays', () => {
  const sparseRecord = makeRecord();
  sparseRecord.criteria.rangeAndSeek.evidence = new Array(1);
  assert.throws(() => assertSafeCapabilityRecord(sparseRecord), /dense|own|array/i);

  const extraPropertyRecord = makeRecord();
  extraPropertyRecord.criteria.rangeAndSeek.evidence.extra = 'unexpected';
  assert.throws(() => assertSafeCapabilityRecord(extraPropertyRecord), /array|property/i);

  const symbolRecord = makeRecord();
  symbolRecord.criteria.rangeAndSeek.evidence[Symbol('extra')] = 'unexpected';
  assert.throws(() => assertSafeCapabilityRecord(symbolRecord), /Symbol|array/i);

  const accessorRecord = makeRecord();
  Object.defineProperty(accessorRecord.criteria.rangeAndSeek.evidence, 0, {
    configurable: true,
    enumerable: true,
    get: () => ({ source: officialSource, note: 'Accessor evidence' }),
  });
  assert.throws(() => assertSafeCapabilityRecord(accessorRecord), /accessor|data|array/i);
});

test('rejects null, custom prototypes, and non-JSON object properties', () => {
  const nullCriterion = makeRecord();
  nullCriterion.criteria.rangeAndSeek = null;
  assert.throws(() => assertSafeCapabilityRecord(nullCriterion), /plain object/i);

  const customPrototype = makeRecord();
  Object.setPrototypeOf(customPrototype.criteria.rangeAndSeek, { inherited: true });
  assert.throws(() => assertSafeCapabilityRecord(customPrototype), /plain object/i);

  const customArrayPrototype = makeRecord();
  Object.setPrototypeOf(customArrayPrototype.criteria.rangeAndSeek.evidence, { inherited: true });
  assert.throws(() => assertSafeCapabilityRecord(customArrayPrototype), /plain object|array/i);

  const accessorObject = makeRecord();
  Object.defineProperty(accessorObject, 'checkedAt', {
    configurable: true,
    enumerable: true,
    get: () => '2026-08-24T00:00:00.000Z',
  });
  assert.throws(() => assertSafeCapabilityRecord(accessorObject), /accessor|data|JSON/i);

  const hiddenObjectProperty = makeRecord();
  Object.defineProperty(hiddenObjectProperty, 'findings', {
    configurable: true,
    enumerable: false,
    value: [],
  });
  assert.throws(() => assertSafeCapabilityRecord(hiddenObjectProperty), /enumerable|JSON|property/i);
});
