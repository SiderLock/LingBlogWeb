const UNSAFE_KEY_PATTERN = /app.?secret|private.?key|cookie|token|qr.?payload|media.?url/i;

export const MUSIC_CAPABILITY_CRITERIA = Object.freeze({
  anonymousServerRetransmission: 'Officially permits server fetch and retransmission to anonymous visitors',
  sharedPlaybackTerms: 'Terms permit shared playback on the registered website',
  rangeAndSeek: 'Official media response supports one HTTP Range and seek',
  expiryRenewal: 'Official provider exposes an expiry signal and permits renewal before headers',
  playableClassification: 'Official provider distinguishes unplayable tracks',
  publicExternalUrl: 'Official source documents the public song-link format',
  browserSecretIsolation: 'No account login state or application secret is sent to browsers',
});

const CRITERION_KEYS = Object.freeze(Object.keys(MUSIC_CAPABILITY_CRITERIA));

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertPlainObject(value, path) {
  if (!isPlainObject(value)) {
    throw new TypeError(`${path} must be a plain object`);
  }
}

function assertJsonValue(value, path, ancestors) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return;
  }

  if (typeof value === 'number') {
    if (Number.isFinite(value)) {
      return;
    }
    throw new TypeError(`${path} must contain JSON values`);
  }

  if (Array.isArray(value)) {
    if (ancestors.has(value)) {
      throw new TypeError(`${path} must not contain cycles`);
    }
    ancestors.add(value);
    value.forEach((item, index) => assertJsonValue(item, `${path}[${index}]`, ancestors));
    ancestors.delete(value);
    return;
  }

  if (typeof value === 'object') {
    assertPlainObject(value, path);
    if (ancestors.has(value)) {
      throw new TypeError(`${path} must not contain cycles`);
    }
    ancestors.add(value);
    Object.keys(value).forEach((key) => {
      if (UNSAFE_KEY_PATTERN.test(key)) {
        throw new TypeError(`${path}.${key} is a sensitive field`);
      }
      assertJsonValue(value[key], `${path}.${key}`, ancestors);
    });
    ancestors.delete(value);
    return;
  }

  throw new TypeError(`${path} must contain JSON values`);
}

function assertHttpsUrl(value, path) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${path} must be a non-empty HTTPS URL`);
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new TypeError(`${path} must be a valid HTTPS URL`);
  }

  if (url.protocol !== 'https:' || url.hostname === '') {
    throw new TypeError(`${path} must be a valid HTTPS URL`);
  }
}

export function assertSafeCapabilityRecord(record) {
  assertPlainObject(record, 'record');
  assertJsonValue(record, 'record', new Set());

  if (record.schemaVersion !== 1) {
    throw new TypeError('record.schemaVersion must equal 1');
  }

  assertPlainObject(record.criteria, 'record.criteria');
  const actualKeys = Object.keys(record.criteria);
  const unexpectedKeys = actualKeys.filter((key) => !CRITERION_KEYS.includes(key));
  const missingKeys = CRITERION_KEYS.filter((key) => !Object.hasOwn(record.criteria, key));
  if (unexpectedKeys.length > 0 || missingKeys.length > 0) {
    throw new TypeError('record.criteria must contain exactly the declared criteria');
  }

  CRITERION_KEYS.forEach((key) => {
    const criterion = record.criteria[key];
    assertPlainObject(criterion, `record.criteria.${key}`);
    if (!Array.isArray(criterion.evidence)) {
      throw new TypeError(`record.criteria.${key}.evidence must be an array`);
    }

    criterion.evidence.forEach((evidence, index) => {
      const evidencePath = `record.criteria.${key}.evidence[${index}]`;
      assertPlainObject(evidence, evidencePath);
      assertHttpsUrl(evidence.source, `${evidencePath}.source`);
      if (typeof evidence.note !== 'string' || evidence.note.trim() === '') {
        throw new TypeError(`${evidencePath}.note must be non-empty`);
      }
    });
  });

  return record;
}

export function evaluateMusicCapability(record) {
  assertSafeCapabilityRecord(record);

  const missingCriteria = CRITERION_KEYS.filter((key) => {
    const criterion = record.criteria[key];
    return criterion.passed !== true || criterion.evidence.length === 0;
  });

  return {
    status: missingCriteria.length === 0 ? 'passed' : 'blocked',
    missingCriteria,
  };
}
