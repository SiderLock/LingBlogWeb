const SENSITIVE_KEY_PATTERN = /appid|appsecret|privatekey|cookie|token|qrpayload|qrcodepayload|sessionid|loginstate|mediaurl/i;
const DEVELOPER_PATHS = new Set(['/st/developer/apply/account']);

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

function isSensitiveKey(key) {
  return SENSITIVE_KEY_PATTERN.test(key.replace(/[^a-z0-9]/gi, '').toLowerCase());
}

function decodeUriPart(value, path, part) {
  try {
    return decodeURIComponent(value);
  } catch {
    throw new TypeError(`${path} contains an undecodable ${part}`);
  }
}

function assertDataProperty(value, key, path) {
  if (!Object.hasOwn(value, key)) {
    throw new TypeError(`${path}.${key} must be an own data property`);
  }
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  if (!descriptor || !Object.hasOwn(descriptor, 'value') || descriptor.enumerable !== true) {
    throw new TypeError(`${path}.${key} must be an enumerable data property`);
  }
  return descriptor.value;
}

function isArrayIndexKey(key) {
  if (!/^(?:0|[1-9][0-9]*)$/.test(key)) {
    return false;
  }
  const index = Number(key);
  return Number.isSafeInteger(index) && index >= 0 && index < 2 ** 32 - 1;
}

function assertJsonArray(value, path, ancestors) {
  if (Object.getPrototypeOf(value) !== Array.prototype) {
    throw new TypeError(`${path} must use a plain array prototype`);
  }
  if (ancestors.has(value)) {
    throw new TypeError(`${path} must not contain cycles`);
  }

  ancestors.add(value);
  const lengthDescriptor = Object.getOwnPropertyDescriptor(value, 'length');
  if (!lengthDescriptor || !Object.hasOwn(lengthDescriptor, 'value')) {
    throw new TypeError(`${path}.length must be a data property`);
  }

  for (const key of Reflect.ownKeys(value)) {
    if (typeof key === 'symbol') {
      throw new TypeError(`${path} must not contain Symbol properties`);
    }
    if (key === 'length') {
      continue;
    }
    if (isSensitiveKey(key)) {
      throw new TypeError(`${path}.${key} is a sensitive field`);
    }
    if (!isArrayIndexKey(key) || Number(key) >= value.length) {
      throw new TypeError(`${path} must not contain extra array properties`);
    }
    assertDataProperty(value, key, path);
  }

  for (let index = 0; index < value.length; index += 1) {
    const key = String(index);
    if (!Object.hasOwn(value, key)) {
      throw new TypeError(`${path} must be dense with own array elements`);
    }
    const item = assertDataProperty(value, key, path);
    assertJsonValue(item, `${path}[${index}]`, ancestors);
  }
  ancestors.delete(value);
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
    assertJsonArray(value, path, ancestors);
    return;
  }

  if (typeof value === 'object') {
    assertPlainObject(value, path);
    if (ancestors.has(value)) {
      throw new TypeError(`${path} must not contain cycles`);
    }
    ancestors.add(value);
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key === 'symbol') {
        throw new TypeError(`${path} must not contain Symbol properties`);
      }
      if (isSensitiveKey(key)) {
        throw new TypeError(`${path}.${key} is a sensitive field`);
      }
      const child = assertDataProperty(value, key, path);
      assertJsonValue(child, `${path}.${key}`, ancestors);
    }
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
  if (url.username !== '' || url.password !== '' || url.port !== '') {
    throw new TypeError(`${path} must not contain credentials or a non-default port`);
  }
  for (const key of url.searchParams.keys()) {
    if (isSensitiveKey(key)) {
      throw new TypeError(`${path} contains a sensitive query key`);
    }
  }

  const hostname = url.hostname.toLowerCase();
  const decodedPath = decodeUriPart(url.pathname, path, 'path');
  const decodedFragment = decodeUriPart(url.hash.slice(1), path, 'fragment');
  if (isSensitiveKey(decodedFragment)) {
    throw new TypeError(`${path} contains a sensitive fragment marker`);
  }

  const isDeveloperSource = hostname === 'developer.music.163.com' && DEVELOPER_PATHS.has(decodedPath);
  const isNetEaseGithubRoot = hostname === 'github.com'
    && (decodedPath === '/NetEase/skills' || decodedPath === '/NetEase/skills/');
  const isNetEaseGithubBlob = hostname === 'github.com'
    && /^\/NetEase\/skills\/blob\/(?:master|[0-9a-fA-F]{40})\/(?:README\.md|netease-music-cli\/SKILL\.md|ncm-cli-setup\/SKILL\.md)$/.test(decodedPath);
  const npmPath = decodedPath.replace(/\/+$/, '');
  const isNpmPackage = (hostname === 'npmjs.com' || hostname === 'www.npmjs.com')
    && npmPath === '/package/@music163/ncm-cli';
  if (!isDeveloperSource && !isNetEaseGithubRoot && !isNetEaseGithubBlob && !isNpmPackage) {
    throw new TypeError(`${path} must point to an official source`);
  }

  const queryEntries = [...url.searchParams.entries()];
  if (isNpmPackage || isNetEaseGithubRoot || isNetEaseGithubBlob) {
    if (queryEntries.length > 0) {
      throw new TypeError(`${path} does not permit query parameters for this source`);
    }
  } else if (isDeveloperSource && queryEntries.length > 0) {
    const isAccountApplyPath = decodedPath === '/st/developer/apply/account';
    const isAllowedTypeQuery = queryEntries.length === 1
      && queryEntries[0][0] === 'type'
      && queryEntries[0][1] === 'INDIVIDUAL';
    if (!isAccountApplyPath || !isAllowedTypeQuery) {
      throw new TypeError(`${path} contains an unsupported query parameter schema`);
    }
  }
}

function assertNonEmptyString(value, path) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${path} must be a non-empty string`);
  }
}

function assertCanonicalTimestamp(value, path) {
  assertNonEmptyString(value, path);

  let canonicalValue;
  try {
    canonicalValue = new Date(value).toISOString();
  } catch {
    throw new TypeError(`${path} must be a canonical UTC ISO timestamp`);
  }
  if (value !== canonicalValue) {
    throw new TypeError(`${path} must be a canonical UTC ISO timestamp`);
  }
}

function getMissingCriteria(criteria) {
  return CRITERION_KEYS.filter((key) => {
    const criterion = criteria[key];
    return !Object.hasOwn(criterion, 'passed') || criterion.passed !== true || criterion.evidence.length === 0;
  });
}

export function assertSafeCapabilityRecord(record) {
  assertPlainObject(record, 'record');
  assertJsonValue(record, 'record', new Set());

  if (assertDataProperty(record, 'schemaVersion', 'record') !== 1) {
    throw new TypeError('record.schemaVersion must equal 1');
  }

  const checkedAt = assertDataProperty(record, 'checkedAt', 'record');
  assertCanonicalTimestamp(checkedAt, 'record.checkedAt');

  const status = assertDataProperty(record, 'status', 'record');
  if (status !== 'passed' && status !== 'blocked') {
    throw new TypeError('record.status must be passed or blocked');
  }

  const provider = assertDataProperty(record, 'provider', 'record');
  assertNonEmptyString(provider, 'record.provider');

  const packageRecord = assertDataProperty(record, 'package', 'record');
  assertPlainObject(packageRecord, 'record.package');
  assertNonEmptyString(assertDataProperty(packageRecord, 'name', 'record.package'), 'record.package.name');
  assertNonEmptyString(assertDataProperty(packageRecord, 'version', 'record.package'), 'record.package.version');

  const findings = assertDataProperty(record, 'findings', 'record');
  if (!Array.isArray(findings)) {
    throw new TypeError('record.findings must be an array');
  }
  findings.forEach((finding, index) => {
    assertNonEmptyString(finding, `record.findings[${index}]`);
  });

  const sources = assertDataProperty(record, 'sources', 'record');
  if (!Array.isArray(sources)) {
    throw new TypeError('record.sources must be an array');
  }
  sources.forEach((source, index) => {
    assertHttpsUrl(source, `record.sources[${index}]`);
  });

  const criteria = assertDataProperty(record, 'criteria', 'record');
  assertPlainObject(criteria, 'record.criteria');
  const actualKeys = Object.keys(criteria);
  const unexpectedKeys = actualKeys.filter((key) => !CRITERION_KEYS.includes(key));
  const missingKeys = CRITERION_KEYS.filter((key) => !Object.hasOwn(criteria, key));
  if (unexpectedKeys.length > 0 || missingKeys.length > 0) {
    throw new TypeError('record.criteria must contain exactly the declared criteria');
  }

  CRITERION_KEYS.forEach((key) => {
    const criterion = assertDataProperty(criteria, key, 'record.criteria');
    assertPlainObject(criterion, `record.criteria.${key}`);
    const evidence = assertDataProperty(criterion, 'evidence', `record.criteria.${key}`);
    if (!Array.isArray(evidence)) {
      throw new TypeError(`record.criteria.${key}.evidence must be an array`);
    }

    evidence.forEach((evidenceItem, index) => {
      const evidencePath = `record.criteria.${key}.evidence[${index}]`;
      assertPlainObject(evidenceItem, evidencePath);
      assertHttpsUrl(assertDataProperty(evidenceItem, 'source', evidencePath), `${evidencePath}.source`);
      const note = assertDataProperty(evidenceItem, 'note', evidencePath);
      if (typeof note !== 'string' || note.trim() === '') {
        throw new TypeError(`${evidencePath}.note must be non-empty`);
      }
    });
  });

  const missingCriteria = getMissingCriteria(criteria);
  const expectedStatus = missingCriteria.length === 0 ? 'passed' : 'blocked';
  if (status !== expectedStatus) {
    throw new TypeError('record.status must match criteria evaluation');
  }

  return record;
}

export function evaluateMusicCapability(record) {
  assertSafeCapabilityRecord(record);

  const missingCriteria = getMissingCriteria(record.criteria);

  return {
    status: missingCriteria.length === 0 ? 'passed' : 'blocked',
    missingCriteria,
  };
}
