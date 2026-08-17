const TIMELINE_EVENT_TYPES = new Set([
  'milestone', 'feature', 'update', 'launch', 'optimization', 'fix', 'refactor', 'perf',
]);
const RELEASE_KINDS = new Set(['major', 'minor', 'patch', 'milestone']);
const VISIBILITIES = new Set(['public', 'hidden']);
const ICON_NAMES = new Set([
  'rocket', 'git-branch', 'sparkles', 'history', 'link', 'edit', 'zap', 'shield-check', 'file-text',
  'palette', 'smartphone', 'wrench', 'shield', 'rotate-ccw', 'sun', 'eye', 'command', 'pen-tool',
  'refresh-cw', 'menu', 'terminal', 'sun-moon', 'layout', 'settings', 'sunrise', 'type', 'compass',
  'disc', 'feather', 'image', 'monitor', 'flag', 'upload', 'bar-chart', 'globe', 'mail', 'share', 'images',
  'external-link', 'github', 'video', 'message-circle', 'twitter', 'gamepad-2', 'linkedin', 'youtube',
]);
const CONTROL_CHARACTER_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const MARKUP_PATTERN = /<\s*\/?\s*[a-z][^>]*>/i;
const ROOT_KEYS = new Set(['schemaVersion', 'meta', 'releases', 'entries']);
const META_KEYS = new Set(['title', 'intro', 'currentReleaseId', 'lastGitSyncAt']);
const RELEASE_KEYS = new Set(['id', 'version', 'kind', 'date', 'title', 'summary', 'commit', 'featured']);
const ENTRY_KEYS = new Set(['id', 'git', 'content', 'presentation']);
const GIT_KEYS = new Set(['sha', 'subject', 'date', 'type', 'source']);
const CONTENT_KEYS = new Set(['title', 'summary', 'detail', 'highlights']);
const PRESENTATION_KEYS = new Set(['releaseId', 'icon', 'featured', 'visibility']);

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalid(errors, status = 400) {
  return { ok: false, status, errors, value: undefined };
}

function valid(value) {
  return { ok: true, status: 200, errors: {}, value };
}

function ownKeysOnly(value, allowed, path, errors) {
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) errors[`${path}.${key}`] = '存在不支持的字段';
  }
}

function plainText(value, path, maxLength, errors, { nullable = false, required = false } = {}) {
  if (value === null && nullable) return null;
  if (typeof value !== 'string') {
    errors[path] = '必须是纯文本';
    return null;
  }
  const normalized = value.trim();
  if (CONTROL_CHARACTER_PATTERN.test(normalized) || MARKUP_PATTERN.test(normalized)) {
    errors[path] = '只能填写纯文本';
    return null;
  }
  if (required && normalized.length === 0) errors[path] = '不能为空';
  if (normalized.length > maxLength) errors[path] = `最多 ${maxLength} 个字符`;
  return normalized;
}

function isoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(0);
  parsed.setUTCHours(0, 0, 0, 0);
  parsed.setUTCFullYear(year, month - 1, day);
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day ? value : null;
}

function sha(value) {
  return value === null || value === undefined ? null : typeof value === 'string' && /^[a-f0-9]{7,40}$/.test(value) ? value : undefined;
}

function version(value) {
  return typeof value === 'string' && /^v\d+\.\d+\.\d+$/.test(value) ? value : null;
}

function compactSummary(value) {
  const normalized = String(value ?? '').trim();
  return normalized.length <= 240 ? normalized : `${normalized.slice(0, 237)}…`;
}

function normalizeLegacy(input) {
  const entries = input.filter(isRecord).map((item) => {
    const id = typeof item.id === 'number' || typeof item.id === 'string' ? String(item.id) : '';
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    const description = typeof item.description === 'string' ? item.description.trim() : '';
    const releaseMatch = /^(v\d+\.\d+\.\d+)\s*(?:-|—|:)?/.exec(title);
    return {
      id,
      git: { sha: null, subject: title || id, date: item.date, type: TIMELINE_EVENT_TYPES.has(item.type) ? item.type : 'update', source: 'legacy' },
      content: { title: title || id, summary: compactSummary(description), detail: description, highlights: [] },
      presentation: { releaseId: releaseMatch?.[1] ?? null, icon: typeof item.icon === 'string' && item.icon.trim() ? item.icon.trim() : 'history', featured: false, visibility: 'public' },
    };
  });
  const releases = [];
  for (const entry of entries) {
    if (!entry.presentation.releaseId || releases.some((release) => release.id === entry.presentation.releaseId)) continue;
    releases.push({
      id: entry.presentation.releaseId,
      version: entry.presentation.releaseId,
      kind: entry.git.type === 'milestone' ? 'milestone' : 'patch',
      date: entry.git.date,
      title: entry.content.title.replace(/^v\d+\.\d+\.\d+\s*(?:-|—|:)?\s*/, '').trim() || null,
      summary: entry.content.summary || null,
      commit: null,
      featured: entry.presentation.releaseId === 'v5.0.0',
    });
  }
  return { schemaVersion: 2, meta: { title: '网站编年史', intro: '', currentReleaseId: releases[0]?.id ?? null, lastGitSyncAt: null }, releases, entries };
}

export function normalizeTimelineDocument(input) {
  if (Array.isArray(input)) return normalizeLegacy(input);
  return input;
}

export function validateTimelineDocument(input) {
  const document = normalizeTimelineDocument(input);
  if (!isRecord(document)) return invalid({ timeline: 'Timeline 必须是对象或旧数组' });
  const errors = {};
  ownKeysOnly(document, ROOT_KEYS, 'timeline', errors);
  if (document.schemaVersion !== 2) errors.schemaVersion = '只支持 schemaVersion 2';
  if (!isRecord(document.meta)) errors.meta = 'meta 必须是对象';
  if (!Array.isArray(document.releases)) errors.releases = 'releases 必须是数组';
  if (!Array.isArray(document.entries)) errors.entries = 'entries 必须是数组';
  if (Object.keys(errors).length) return invalid(errors);

  ownKeysOnly(document.meta, META_KEYS, 'meta', errors);
  const meta = {
    title: plainText(document.meta.title, 'meta.title', 120, errors, { required: true }),
    intro: plainText(document.meta.intro, 'meta.intro', 500, errors),
    currentReleaseId: document.meta.currentReleaseId === null ? null : typeof document.meta.currentReleaseId === 'string' ? document.meta.currentReleaseId : undefined,
    lastGitSyncAt: document.meta.lastGitSyncAt === null ? null : typeof document.meta.lastGitSyncAt === 'string' ? document.meta.lastGitSyncAt : undefined,
  };
  if (meta.lastGitSyncAt && Number.isNaN(Date.parse(meta.lastGitSyncAt))) errors['meta.lastGitSyncAt'] = '必须是 ISO 时间';
  const releaseIds = new Set();
  const releases = document.releases.map((release, index) => {
    const path = `releases.${index}`;
    if (!isRecord(release)) { errors[path] = 'release 必须是对象'; return null; }
    ownKeysOnly(release, RELEASE_KEYS, path, errors);
    const releaseId = version(release.id);
    if (!releaseId || releaseIds.has(releaseId)) errors[`${path}.id`] = 'release id 必须唯一且为 semver';
    releaseIds.add(releaseId);
    if (release.version !== releaseId) errors[`${path}.version`] = 'version 必须与 id 一致';
    if (!RELEASE_KINDS.has(release.kind)) errors[`${path}.kind`] = 'release kind 不受支持';
    if (release.date !== null && !isoDate(release.date)) errors[`${path}.date`] = '日期必须为 YYYY-MM-DD';
    if (release.commit !== null && sha(release.commit) === undefined) errors[`${path}.commit`] = 'commit 必须是 SHA 或 null';
    plainText(release.title, `${path}.title`, 120, errors, { nullable: true });
    plainText(release.summary, `${path}.summary`, 240, errors, { nullable: true });
    if (typeof release.featured !== 'boolean') errors[`${path}.featured`] = 'featured 必须是布尔值';
    return release;
  }).filter(Boolean);
  if (meta.currentReleaseId !== null && !releaseIds.has(meta.currentReleaseId)) errors['meta.currentReleaseId'] = '必须引用现有 release';
  const seenEntryIds = new Set();
  const seenShas = new Set();
  const entries = document.entries.map((entry, index) => {
    const path = `entries.${index}`;
    if (!isRecord(entry)) { errors[path] = 'entry 必须是对象'; return null; }
    ownKeysOnly(entry, ENTRY_KEYS, path, errors);
    if (typeof entry.id !== 'string' || !entry.id || seenEntryIds.has(entry.id)) errors[`${path}.id`] = 'entry id 必须是唯一非空字符串';
    seenEntryIds.add(entry.id);
    if (!isRecord(entry.git) || !isRecord(entry.content) || !isRecord(entry.presentation)) { errors[path] = 'entry 缺少 git/content/presentation'; return null; }
    ownKeysOnly(entry.git, GIT_KEYS, `${path}.git`, errors);
    ownKeysOnly(entry.content, CONTENT_KEYS, `${path}.content`, errors);
    ownKeysOnly(entry.presentation, PRESENTATION_KEYS, `${path}.presentation`, errors);
    const entrySha = sha(entry.git.sha);
    if (entry.git.sha !== null && entrySha === undefined) errors[`${path}.git.sha`] = 'sha 必须是小写十六进制或 null';
    if (entrySha && seenShas.has(entrySha)) errors[`${path}.git.sha`] = '事实 SHA 必须唯一';
    if (entrySha) seenShas.add(entrySha);
    if (typeof entry.git.subject !== 'string' || !entry.git.subject.trim() || entry.git.subject.length > 200) errors[`${path}.git.subject`] = 'subject 长度不合法';
    if (!isoDate(entry.git.date)) errors[`${path}.git.date`] = '日期必须为 YYYY-MM-DD';
    if (!TIMELINE_EVENT_TYPES.has(entry.git.type)) errors[`${path}.git.type`] = '事件类型不受支持';
    if (entry.git.source !== 'git' && entry.git.source !== 'legacy') errors[`${path}.git.source`] = 'source 不受支持';
    plainText(entry.content.title, `${path}.content.title`, 120, errors, { nullable: true });
    plainText(entry.content.summary, `${path}.content.summary`, 240, errors, { nullable: true });
    plainText(entry.content.detail, `${path}.content.detail`, 4000, errors, { nullable: true });
    if (!Array.isArray(entry.content.highlights) || entry.content.highlights.length > 8) errors[`${path}.content.highlights`] = 'highlights 数量不合法';
    else entry.content.highlights.forEach((highlight, highlightIndex) => plainText(highlight, `${path}.content.highlights.${highlightIndex}`, 160, errors, { required: true }));
    if (entry.presentation.releaseId !== null && !releaseIds.has(entry.presentation.releaseId)) errors[`${path}.presentation.releaseId`] = '必须引用现有 release 或 null';
    if (!ICON_NAMES.has(entry.presentation.icon)) errors[`${path}.presentation.icon`] = '图标不受支持';
    if (typeof entry.presentation.featured !== 'boolean') errors[`${path}.presentation.featured`] = 'featured 必须是布尔值';
    if (!VISIBILITIES.has(entry.presentation.visibility)) errors[`${path}.presentation.visibility`] = 'visibility 不受支持';
    return entry;
  }).filter(Boolean);
  if (Object.keys(errors).length) return invalid(errors);
  const value = { schemaVersion: 2, meta, releases, entries };
  return valid(value);
}

function allowedPatchKeys(value, allowed, path, errors) {
  if (!isRecord(value)) { errors[path] = '必须是对象'; return; }
  ownKeysOnly(value, allowed, path, errors);
}

function validatePatchText(value, path, maxLength, errors, nullable = true) {
  if (value === undefined) return;
  plainText(value, path, maxLength, errors, { nullable });
}

export function validateTimelinePatch(input, current) {
  if (!isRecord(input)) return invalid({ timeline: 'patch 请求必须是对象' });
  const errors = {};
  if (input.baseSchemaVersion !== 2) errors.baseSchemaVersion = '只支持 schemaVersion 2';
  if (typeof input.baseLastGitSyncAt !== 'string' && input.baseLastGitSyncAt !== null) errors.baseLastGitSyncAt = '必须是 ISO 时间或 null';
  if (typeof input.scope !== 'string' || !/^(meta|release:v\d+\.\d+\.\d+|month:\d{4}-\d{2})$/.test(input.scope)) errors.scope = 'scope 不受支持';
  if (!isRecord(input.patch)) errors.patch = 'patch 必须是对象';
  if (Object.keys(errors).length) return invalid(errors);
  const scope = input.scope;
  const patch = input.patch;
  if (scope === 'meta') {
    allowedPatchKeys(patch, new Set(['meta']), 'patch', errors);
    if (isRecord(patch.meta)) {
      allowedPatchKeys(patch.meta, new Set(['title', 'intro', 'currentReleaseId']), 'patch.meta', errors);
      validatePatchText(patch.meta.title, 'patch.meta.title', 120, errors, false);
      validatePatchText(patch.meta.intro, 'patch.meta.intro', 500, errors);
      if (patch.meta.currentReleaseId !== undefined && patch.meta.currentReleaseId !== null && !current.releases.some(release => release.id === patch.meta.currentReleaseId)) errors['patch.meta.currentReleaseId'] = '必须引用现有 release';
    }
  } else if (scope.startsWith('release:')) {
    const releaseId = scope.slice('release:'.length);
    allowedPatchKeys(patch, new Set(['release', 'entries']), 'patch', errors);
    if (patch.release !== undefined) {
      allowedPatchKeys(patch.release, new Set(['id', 'title', 'summary', 'featured']), 'patch.release', errors);
      if (patch.release.id !== releaseId) errors['patch.release.id'] = 'release id 与 scope 不一致';
      validatePatchText(patch.release.title, 'patch.release.title', 120, errors);
      validatePatchText(patch.release.summary, 'patch.release.summary', 240, errors);
      if (patch.release.featured !== undefined && typeof patch.release.featured !== 'boolean') errors['patch.release.featured'] = 'featured 必须是布尔值';
    }
    validateEntryPatches(patch.entries, current, errors, entry => entry.presentation.releaseId === releaseId, 'release');
  } else {
    allowedPatchKeys(patch, new Set(['entries']), 'patch', errors);
    const month = scope.slice('month:'.length);
    validateEntryPatches(patch.entries, current, errors, entry => entry.git.date.startsWith(month), 'month');
  }
  if (Object.keys(errors).length) return invalid(errors);
  return valid(patch);
}

function validateEntryPatches(value, current, errors, belongs, scopeName) {
  if (!Array.isArray(value)) { errors['patch.entries'] = 'entries 必须是数组'; return; }
  const seen = new Set();
  value.forEach((patch, index) => {
    const path = `patch.entries.${index}`;
    if (!isRecord(patch) || typeof patch.id !== 'string') { errors[path] = 'entry patch 必须包含 id'; return; }
    if (seen.has(patch.id)) errors[`${path}.id`] = 'entry patch id 不得重复';
    seen.add(patch.id);
    const entry = current.entries.find(candidate => candidate.id === patch.id);
    if (!entry) { errors[`${path}.id`] = 'entry 不存在'; return; }
    if (!belongs(entry)) { errors[`${path}.id`] = `entry 不属于 ${scopeName} scope`; return; }
    allowedPatchKeys(patch, new Set(['id', 'content', 'presentation']), path, errors);
    if (patch.content !== undefined) {
      allowedPatchKeys(patch.content, CONTENT_KEYS, `${path}.content`, errors);
      validatePatchText(patch.content.title, `${path}.content.title`, 120, errors);
      validatePatchText(patch.content.summary, `${path}.content.summary`, 240, errors);
      validatePatchText(patch.content.detail, `${path}.content.detail`, 4000, errors);
      if (patch.content.highlights !== undefined && (!Array.isArray(patch.content.highlights) || patch.content.highlights.length > 8)) errors[`${path}.content.highlights`] = 'highlights 数量不合法';
      if (Array.isArray(patch.content.highlights)) patch.content.highlights.forEach((highlight, highlightIndex) => plainText(highlight, `${path}.content.highlights.${highlightIndex}`, 160, errors, { required: true }));
    }
    if (patch.presentation !== undefined) {
      allowedPatchKeys(patch.presentation, PRESENTATION_KEYS, `${path}.presentation`, errors);
      if (patch.presentation.releaseId !== undefined && patch.presentation.releaseId !== null && !current.releases.some(release => release.id === patch.presentation.releaseId)) errors[`${path}.presentation.releaseId`] = '必须引用现有 release 或 null';
      if (patch.presentation.icon !== undefined && !ICON_NAMES.has(patch.presentation.icon)) errors[`${path}.presentation.icon`] = '图标不受支持';
      if (patch.presentation.featured !== undefined && typeof patch.presentation.featured !== 'boolean') errors[`${path}.presentation.featured`] = 'featured 必须是布尔值';
      if (patch.presentation.visibility !== undefined && !VISIBILITIES.has(patch.presentation.visibility)) errors[`${path}.presentation.visibility`] = 'visibility 不受支持';
    }
  });
}

export function mergeTimelinePatch(current, patch) {
  const next = JSON.parse(JSON.stringify(current));
  if (patch.meta) {
    next.meta = { ...next.meta };
    for (const [key, value] of Object.entries(patch.meta)) next.meta[key] = typeof value === 'string' ? value.trim() : value;
  }
  if (patch.release) {
    const target = next.releases.find((release) => release.id === patch.release.id);
    if (target) {
      for (const key of ['title', 'summary', 'featured']) {
        if (Object.prototype.hasOwnProperty.call(patch.release, key)) target[key] = typeof patch.release[key] === 'string' ? patch.release[key].trim() : patch.release[key];
      }
    }
  }
  for (const entryPatch of patch.entries ?? []) {
    const target = next.entries.find((entry) => entry.id === entryPatch.id);
    if (!target) continue;
    if (entryPatch.content) {
      for (const [key, value] of Object.entries(entryPatch.content)) {
        target.content[key] = Array.isArray(value) ? value.map(item => typeof item === 'string' ? item.trim() : item) : typeof value === 'string' ? value.trim() : value;
      }
    }
    if (entryPatch.presentation) Object.assign(target.presentation, entryPatch.presentation);
  }
  return next;
}

export { ICON_NAMES, TIMELINE_EVENT_TYPES };
