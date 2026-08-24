const FIXED_SKILL_COMMIT = '58ff0771d6977feb847d6bfe322280eec4bec004';
const FIXED_SKILL_SOURCE = `https://github.com/NetEase/skills/blob/${FIXED_SKILL_COMMIT}/netease-music-cli/SKILL.md`;
const FIXED_INTERFACE_VERSION = `NetEase/skills@${FIXED_SKILL_COMMIT}`;
const SENSITIVE_KEY_PATTERN = /appid|appsecret|privatekey|cookie|token|qrpayload|qrcodepayload|sessionid|loginstate|mediaurl/i;
const SAFE_AUDIT_KEYS = new Set(['browserReceivesSignedMediaUrl']);
const CREDENTIAL_ASSIGNMENT_PATTERN = /(?:app[\s_-]*id|app[\s_-]*secret|private[\s_-]*key|cookie|token|session(?:[\s_-]*id)?)[\s]*[:=][\s]*\S+/i;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\b/;
const NETEASE_COOKIE_PATTERN = /\b(?:MUSIC_U|MUSIC_A|MUSIC_R_T|MUSIC_R_W|NMTID|__csrf)\s*=\s*[^\s;,]{8,}/i;
const COOKIE_HEADER_PATTERN = /\bcookie\s*:\s*[^\r\n]*=[^\s;]+/i;
const PEM_KEY_PATTERN = /-----BEGIN(?: [A-Z0-9]+)* PRIVATE KEY-----/i;
const MIIE_KEY_PATTERN = /\bMIIE[A-Za-z0-9+/=]*/;
const LONG_BASE64_PATTERN = /(?:^|[^A-Za-z0-9+/])(?:[A-Za-z0-9+/]{80,}={0,2})(?:$|[^A-Za-z0-9+/=])/;
const MEDIA_LOCATOR_PATTERN = /(?:https?:\/\/|data:audio(?:\/|;|,)|blob:)/i;
const SEMVER_LIKE_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const SHA256_PATTERN = /^[0-9a-f]{64}$/i;

export const MUSIC_CAPABILITY_CRITERIA = Object.freeze({
  anonymousServerRetransmission: 'Officially permits server fetch and retransmission to anonymous visitors',
  sharedPlaybackTerms: 'Terms permit shared playback on the registered website',
  rangeAndSeek: 'Official media response supports one HTTP Range and seek',
  expiryRenewal: 'Official provider exposes an expiry signal and permits renewal before headers',
  playableClassification: 'Official provider distinguishes unplayable tracks',
  publicExternalUrl: 'Official source documents the public song-link format',
  browserSecretIsolation: 'No account login state or application secret is sent to browsers',
});

export const MUSIC_METADATA_CRITERIA = Object.freeze([
  'playableClassification',
  'publicExternalUrl',
]);

export const MUSIC_STREAM_CRITERIA = Object.freeze([
  'anonymousServerRetransmission',
  'sharedPlaybackTerms',
  'rangeAndSeek',
  'expiryRenewal',
  'browserSecretIsolation',
]);

const CRITERION_KEYS = Object.freeze(Object.keys(MUSIC_CAPABILITY_CRITERIA));
const DOCUMENTATION_CAPABILITIES = Object.freeze({
  playableClassification: 'track-playable-classification',
  publicExternalUrl: 'public-song-link-format',
});
const MEDIA_CAPABILITIES = Object.freeze({
  anonymousServerRetransmission: 'anonymous-server-retransmission',
  sharedPlaybackTerms: 'shared-playback-terms',
  rangeAndSeek: 'single-range-and-seek',
  expiryRenewal: 'media-expiry-renewal',
  browserSecretIsolation: 'browser-secret-isolation',
});

// Each future entry must be added through code review as an exact immutable
// NetEase authorization source plus its reviewed document digest.
export const APPROVED_MEDIA_AUTHORIZATION_POLICY = Object.freeze({
  anonymousServerRetransmission: Object.freeze([]),
  sharedPlaybackTerms: Object.freeze([]),
  rangeAndSeek: Object.freeze([]),
  expiryRenewal: Object.freeze([]),
  browserSecretIsolation: Object.freeze([]),
});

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
  if (SAFE_AUDIT_KEYS.has(key)) {
    return false;
  }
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

function tokenEntropy(value) {
  const counts = new Map();
  for (const character of value) {
    counts.set(character, (counts.get(character) ?? 0) + 1);
  }
  let entropy = 0;
  for (const count of counts.values()) {
    const probability = count / value.length;
    entropy -= probability * Math.log2(probability);
  }
  return entropy;
}

function looksLikeCredentialToken(value) {
  if (typeof value !== 'string' || value.length < 12) {
    return false;
  }
  if (JWT_PATTERN.test(value) || /[0-9._~+/=-]/.test(value)) {
    return true;
  }
  return value.length >= 24 && tokenEntropy(value) >= 3.5;
}

function containsBearerCredential(value) {
  for (const match of value.matchAll(/\bbearer\s+([^\s,;]+)/gi)) {
    if (looksLikeCredentialToken(match[1])) {
      return true;
    }
  }
  return false;
}

function containsAuthorizationCredential(value) {
  for (const match of value.matchAll(/\bauthorization\s*([:=])\s*(?:bearer\s+)?([^\s,;]+)/gi)) {
    if (match[1] === '=' || looksLikeCredentialToken(match[2])) {
      return true;
    }
  }
  return false;
}

function containsNaturalLoginToken(value) {
  for (const match of value.matchAll(/\blogin[\s_-]+token\s+([^\s,;]+)/gi)) {
    if (looksLikeCredentialToken(match[1])) {
      return true;
    }
  }
  return false;
}

function assertSafeFreeText(value, path) {
  if (PEM_KEY_PATTERN.test(value) || MIIE_KEY_PATTERN.test(value) || LONG_BASE64_PATTERN.test(value)) {
    throw new TypeError(`${path} contains private key material`);
  }
  if (CREDENTIAL_ASSIGNMENT_PATTERN.test(value)
    || containsAuthorizationCredential(value)
    || containsBearerCredential(value)
    || JWT_PATTERN.test(value)
    || NETEASE_COOKIE_PATTERN.test(value)
    || COOKIE_HEADER_PATTERN.test(value)
    || containsNaturalLoginToken(value)) {
    throw new TypeError(`${path} contains a credential assignment`);
  }
  if (MEDIA_LOCATOR_PATTERN.test(value)) {
    throw new TypeError(`${path} contains an actual media URL`);
  }
}

function assertJsonArray(value, path, ancestors, stringKind) {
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
    assertJsonValue(item, `${path}[${index}]`, ancestors, stringKind);
  }
  ancestors.delete(value);
}

function assertJsonValue(value, path, ancestors, stringKind = 'free-text') {
  if (value === null || typeof value === 'boolean') {
    return;
  }

  if (typeof value === 'string') {
    if (stringKind === 'official-source') {
      assertOfficialSourceUrl(value, path);
    } else if (stringKind === 'registered-domain') {
      assertHttpsOrigin(value, path);
    } else {
      assertSafeFreeText(value, path);
    }
    return;
  }

  if (typeof value === 'number') {
    if (Number.isFinite(value)) {
      return;
    }
    throw new TypeError(`${path} must contain JSON values`);
  }

  if (Array.isArray(value)) {
    assertJsonArray(value, path, ancestors, stringKind);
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
      const childStringKind = key === 'source' || key === 'sources'
        ? 'official-source'
        : key === 'registeredDomains'
          ? 'registered-domain'
          : 'free-text';
      assertJsonValue(child, `${path}.${key}`, ancestors, childStringKind);
    }
    ancestors.delete(value);
    return;
  }

  throw new TypeError(`${path} must contain JSON values`);
}

function assertOfficialSourceUrl(value, path) {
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
  if (url.hash !== '') {
    throw new TypeError(`${path} must not contain a fragment`);
  }
  for (const key of url.searchParams.keys()) {
    if (isSensitiveKey(key)) {
      throw new TypeError(`${path} contains a sensitive query key`);
    }
  }

  const hostname = url.hostname.toLowerCase();
  const decodedPath = decodeUriPart(url.pathname, path, 'path');
  const isDeveloperSource = hostname === 'developer.music.163.com'
    && decodedPath === '/st/developer/apply/account';
  const isNetEaseGithubRoot = hostname === 'github.com'
    && (decodedPath === '/NetEase/skills' || decodedPath === '/NetEase/skills/');
  const isFixedNetEaseGithubBlob = hostname === 'github.com'
    && decodedPath === `/NetEase/skills/blob/${FIXED_SKILL_COMMIT}/netease-music-cli/SKILL.md`;
  const npmPath = decodedPath.replace(/\/+$/, '');
  const isNpmPackage = (hostname === 'npmjs.com' || hostname === 'www.npmjs.com')
    && npmPath === '/package/@music163/ncm-cli';
  if (!isDeveloperSource && !isNetEaseGithubRoot && !isFixedNetEaseGithubBlob && !isNpmPackage) {
    throw new TypeError(`${path} must point to an official immutable source`);
  }

  const queryEntries = [...url.searchParams.entries()];
  if (isDeveloperSource) {
    const allowed = queryEntries.length === 0
      || (queryEntries.length === 1 && queryEntries[0][0] === 'type' && queryEntries[0][1] === 'INDIVIDUAL');
    if (!allowed) {
      throw new TypeError(`${path} contains an unsupported query parameter schema`);
    }
  } else if (queryEntries.length > 0) {
    throw new TypeError(`${path} does not permit query parameters for this source`);
  }
}

function assertHttpsOrigin(value, path) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${path} must be a non-empty HTTPS origin`);
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new TypeError(`${path} must be a valid HTTPS origin`);
  }
  if (url.protocol !== 'https:' || url.hostname === '' || url.username !== '' || url.password !== '') {
    throw new TypeError(`${path} must be a valid HTTPS origin`);
  }
  if (url.pathname !== '/' || url.search !== '' || url.hash !== '' || value !== url.origin) {
    throw new TypeError(`${path} must be a canonical HTTPS origin`);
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

function assertValidityWindow(checkedAt, validUntil, path) {
  if (validUntil === null) {
    return;
  }
  assertCanonicalTimestamp(validUntil, path);
  if (Date.parse(validUntil) <= Date.parse(checkedAt)) {
    throw new TypeError(`${path} must be later than checkedAt`);
  }
}

function assertEvidenceCommon(evidence, path, expectedKind, expectedCapabilityName) {
  if (assertDataProperty(evidence, 'kind', path) !== expectedKind) {
    throw new TypeError(`${path}.kind must equal ${expectedKind}`);
  }
  const evidenceCheckedAt = assertDataProperty(evidence, 'checkedAt', path);
  assertCanonicalTimestamp(evidenceCheckedAt, `${path}.checkedAt`);
  const validUntil = assertDataProperty(evidence, 'validUntil', path);
  assertValidityWindow(evidenceCheckedAt, validUntil, `${path}.validUntil`);
  if (assertDataProperty(evidence, 'capabilityName', path) !== expectedCapabilityName) {
    throw new TypeError(`${path}.capabilityName does not match its criterion`);
  }
  assertNonEmptyString(assertDataProperty(evidence, 'interfaceVersion', path), `${path}.interfaceVersion`);
  assertOfficialSourceUrl(assertDataProperty(evidence, 'source', path), `${path}.source`);
  assertNonEmptyString(assertDataProperty(evidence, 'note', path), `${path}.note`);
}

function assertDocumentationEvidence(key, evidence, path) {
  assertEvidenceCommon(evidence, path, 'official-documentation', DOCUMENTATION_CAPABILITIES[key]);
  if (evidence.interfaceVersion !== FIXED_INTERFACE_VERSION) {
    throw new TypeError(`${path}.interfaceVersion must identify the fixed official skill commit`);
  }
  if (evidence.source !== FIXED_SKILL_SOURCE) {
    throw new TypeError(`${path}.source must equal the fixed official skill source`);
  }
}

function assertSha256(value, path) {
  if (typeof value !== 'string' || !SHA256_PATTERN.test(value)) {
    throw new TypeError(`${path} must be a 64-character SHA-256 digest`);
  }
}

function assertMediaEvidence(key, evidence, path) {
  assertEvidenceCommon(evidence, path, 'official-media-authorization', MEDIA_CAPABILITIES[key]);
  assertNonEmptyString(assertDataProperty(evidence, 'termsReference', path), `${path}.termsReference`);
  assertSha256(
    assertDataProperty(evidence, 'applicationFingerprintSha256', path),
    `${path}.applicationFingerprintSha256`,
  );
  assertSha256(
    assertDataProperty(evidence, 'authorizationDigestSha256', path),
    `${path}.authorizationDigestSha256`,
  );

  const registeredDomains = assertDataProperty(evidence, 'registeredDomains', path);
  if (!Array.isArray(registeredDomains) || registeredDomains.length === 0) {
    throw new TypeError(`${path}.registeredDomains must be a non-empty array of HTTPS origins`);
  }
  registeredDomains.forEach((domain, index) => assertHttpsOrigin(domain, `${path}.registeredDomains[${index}]`));

  if (key === 'anonymousServerRetransmission') {
    if (assertDataProperty(evidence, 'anonymousVisitors', path) !== true
      || assertDataProperty(evidence, 'serverRetransmission', path) !== true) {
      throw new TypeError(`${path} must affirm anonymous visitors and server retransmission`);
    }
  } else if (key === 'sharedPlaybackTerms') {
    if (assertDataProperty(evidence, 'sharedPlayback', path) !== true) {
      throw new TypeError(`${path} must affirm shared playback`);
    }
  } else if (key === 'rangeAndSeek') {
    if (assertDataProperty(evidence, 'singleRange', path) !== true) {
      throw new TypeError(`${path} must affirm one HTTP Range`);
    }
    const statuses = assertDataProperty(evidence, 'httpStatuses', path);
    if (!Array.isArray(statuses) || statuses.length !== 3
      || statuses[0] !== 200 || statuses[1] !== 206 || statuses[2] !== 416) {
      throw new TypeError(`${path}.httpStatuses must equal 200, 206, 416`);
    }
  } else if (key === 'expiryRenewal') {
    assertNonEmptyString(assertDataProperty(evidence, 'expirySignal', path), `${path}.expirySignal`);
    if (assertDataProperty(evidence, 'renewalBeforeHeaders', path) !== true) {
      throw new TypeError(`${path} must affirm renewal before response headers`);
    }
  } else if (key === 'browserSecretIsolation') {
    const falseFields = [
      'browserReceivesAccountState',
      'browserReceivesApplicationSecrets',
      'browserReceivesSignedMediaUrl',
    ];
    for (const field of falseFields) {
      if (assertDataProperty(evidence, field, path) !== false) {
        throw new TypeError(`${path}.${field} must be false for browser isolation`);
      }
    }
  }
}

function isApprovedMediaEvidence(key, evidence) {
  return APPROVED_MEDIA_AUTHORIZATION_POLICY[key].some((approval) => (
    approval.source === evidence.source
      && approval.authorizationDigestSha256 === evidence.authorizationDigestSha256
  ));
}

function criterionHasApprovedEvidence(key, criterion) {
  if (criterion.passed !== true || criterion.evidence.length === 0) {
    return false;
  }
  if (Object.hasOwn(DOCUMENTATION_CAPABILITIES, key)) {
    return true;
  }
  return criterion.evidence.some((evidence) => isApprovedMediaEvidence(key, evidence));
}

function getMissingCriteria(criteria, keys = CRITERION_KEYS) {
  return keys.filter((key) => !criterionHasApprovedEvidence(key, criteria[key]));
}

export function assertSafeCapabilityRecord(record) {
  assertPlainObject(record, 'record');
  assertJsonValue(record, 'record', new Set());

  if (assertDataProperty(record, 'schemaVersion', 'record') !== 1) {
    throw new TypeError('record.schemaVersion must equal 1');
  }

  const recordCheckedAt = assertDataProperty(record, 'checkedAt', 'record');
  assertCanonicalTimestamp(recordCheckedAt, 'record.checkedAt');

  const status = assertDataProperty(record, 'status', 'record');
  if (status !== 'passed' && status !== 'blocked') {
    throw new TypeError('record.status must be passed or blocked');
  }

  if (assertDataProperty(record, 'provider', 'record') !== 'NetEase Cloud Music Open Platform') {
    throw new TypeError('record.provider must equal NetEase Cloud Music Open Platform');
  }

  const packageRecord = assertDataProperty(record, 'package', 'record');
  assertPlainObject(packageRecord, 'record.package');
  if (assertDataProperty(packageRecord, 'name', 'record.package') !== '@music163/ncm-cli') {
    throw new TypeError('record.package.name must equal @music163/ncm-cli');
  }
  const packageVersion = assertDataProperty(packageRecord, 'version', 'record.package');
  if (typeof packageVersion !== 'string' || !SEMVER_LIKE_PATTERN.test(packageVersion)) {
    throw new TypeError('record.package.version must be semver-like');
  }

  const findings = assertDataProperty(record, 'findings', 'record');
  if (!Array.isArray(findings)) {
    throw new TypeError('record.findings must be an array');
  }
  findings.forEach((finding, index) => assertNonEmptyString(finding, `record.findings[${index}]`));

  const sources = assertDataProperty(record, 'sources', 'record');
  if (!Array.isArray(sources)) {
    throw new TypeError('record.sources must be an array');
  }
  sources.forEach((source, index) => assertOfficialSourceUrl(source, `record.sources[${index}]`));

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
    const passed = assertDataProperty(criterion, 'passed', `record.criteria.${key}`);
    if (typeof passed !== 'boolean') {
      throw new TypeError(`record.criteria.${key}.passed must be boolean`);
    }
    const evidence = assertDataProperty(criterion, 'evidence', `record.criteria.${key}`);
    if (!Array.isArray(evidence)) {
      throw new TypeError(`record.criteria.${key}.evidence must be an array`);
    }

    evidence.forEach((evidenceItem, index) => {
      const evidencePath = `record.criteria.${key}.evidence[${index}]`;
      assertPlainObject(evidenceItem, evidencePath);
      if (Object.hasOwn(DOCUMENTATION_CAPABILITIES, key)) {
        assertDocumentationEvidence(key, evidenceItem, evidencePath);
      } else {
        assertMediaEvidence(key, evidenceItem, evidencePath);
      }
    });
  });

  const missingCriteria = getMissingCriteria(criteria);
  const expectedStatus = missingCriteria.length === 0 ? 'passed' : 'blocked';
  if (status !== expectedStatus) {
    throw new TypeError('record.status must match approved criterion evidence');
  }

  return record;
}

export function evaluateMusicCapability(record) {
  assertSafeCapabilityRecord(record);
  const missingCriteria = getMissingCriteria(record.criteria);
  const missingMetadataCriteria = getMissingCriteria(record.criteria, MUSIC_METADATA_CRITERIA);
  const missingStreamCriteria = getMissingCriteria(record.criteria, MUSIC_STREAM_CRITERIA);

  return {
    status: missingCriteria.length === 0 ? 'passed' : 'blocked',
    metadataStatus: missingMetadataCriteria.length === 0 ? 'passed' : 'blocked',
    streamStatus: missingStreamCriteria.length === 0 ? 'passed' : 'blocked',
    missingCriteria,
    missingMetadataCriteria,
    missingStreamCriteria,
  };
}

export function capabilityStatusToExitCode(status) {
  if (status === 'passed') {
    return 0;
  }
  if (status === 'blocked') {
    return 2;
  }
  throw new TypeError('unknown music capability status');
}
