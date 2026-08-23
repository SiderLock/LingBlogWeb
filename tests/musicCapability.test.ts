import assert from 'node:assert/strict';
import test from 'node:test';

import {
  MUSIC_CAPABILITY_CRITERIA,
  assertSafeCapabilityRecord,
  evaluateMusicCapability,
} from '../server/music/capability.js';

const criterionKeys = Object.keys(MUSIC_CAPABILITY_CRITERIA);

function makeRecord(
  overrides: Record<string, { passed: boolean; evidence: Array<{ source: string; note: string }> }> = {},
) {
  const criteria = Object.fromEntries(
    criterionKeys.map((key) => [
      key,
      overrides[key] ?? {
        passed: true,
        evidence: [{ source: 'https://example.com/official', note: `Evidence for ${key}` }],
      },
    ]),
  );

  return { schemaVersion: 1, provider: 'synthetic', criteria };
}

test('returns every unmet criterion in declaration order and fails closed', () => {
  const record = makeRecord({
    sharedPlaybackTerms: { passed: false, evidence: [{ source: 'https://example.com/terms', note: 'Not granted' }] },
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
    evidence: [{ source: 'https://example.com/official', note: 'Unexpected' }],
  };
  assert.throws(() => assertSafeCapabilityRecord(extraCriterion), /criterion|criteria/i);
});

test('requires HTTPS source and non-empty evidence note', () => {
  const invalidSource = makeRecord();
  invalidSource.criteria.rangeAndSeek.evidence[0].source = 'http://example.com/terms';
  assert.throws(() => assertSafeCapabilityRecord(invalidSource), /HTTPS|source/i);

  const invalidNote = makeRecord();
  invalidNote.criteria.rangeAndSeek.evidence[0].note = '   ';
  assert.throws(() => assertSafeCapabilityRecord(invalidNote), /note/i);
});
