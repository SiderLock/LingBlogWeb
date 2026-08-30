const CONTROL_CHARACTER_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const MARKUP_PATTERN = /<\s*\/?\s*[a-z][^>]*>/i;
const BACKSLASH_PATTERN = /\\/;

const PAGE_COPY_RULES = Object.freeze({
  about: Object.freeze({
    eyebrow: { maxLength: 40 },
    supportingText: { maxLength: 500 },
    statusText: { maxLength: 40 },
    highlightText: { maxLength: 80, disallowLineBreaks: true },
    aboutMoreLabel: { maxLength: 40, disallowLineBreaks: true },
  }),
  blog: Object.freeze({
    eyebrow: { maxLength: 40 },
    title: { maxLength: 120, maxLineBreaks: 2, required: true },
    intro: { maxLength: 500 },
  }),
  friends: Object.freeze({
    title: { maxLength: 120, maxLineBreaks: 2, required: true },
    intro: { maxLength: 500 },
  }),
  chronicle: Object.freeze({
    coverEyebrow: { maxLength: 40 },
    coverTitle: { maxLength: 120, maxLineBreaks: 2, required: true },
    coverIntro: { maxLength: 500 },
    openLabel: { maxLength: 40, required: true },
    scoreTitle: { maxLength: 120, maxLineBreaks: 2, required: true },
    scoreHighlightText: { maxLength: 80, disallowLineBreaks: true },
  }),
});

const PRIME_ICON_MAP = Object.freeze({
  'pi-github': 'github',
  'pi-video': 'video',
  'pi-comments': 'message-circle',
  'pi-comment': 'message-circle',
  'pi-envelope': 'mail',
  'pi-steam': 'gamepad-2',
});

const CONTACT_ICON_NAMES = new Set([
  'external-link',
  'facebook',
  'gamepad-2',
  'github',
  'instagram',
  'linkedin',
  'mail',
  'message-circle',
  'twitter',
  'video',
  'youtube',
]);

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalid(errors) {
  return { ok: false, errors, value: undefined };
}

function valid(value) {
  return { ok: true, errors: {}, value };
}

function validatePlainText(value, path, rule, errors) {
  if (typeof value !== 'string') {
    errors[path] = '必须是纯文本';
    return undefined;
  }

  const normalized = value.trim();
  if (CONTROL_CHARACTER_PATTERN.test(normalized) || MARKUP_PATTERN.test(normalized)) {
    errors[path] = '只能填写纯文本';
    return undefined;
  }

  if (rule.required && normalized.length === 0) {
    errors[path] = '此展示文案不能为空';
    return undefined;
  }

  if (normalized.length > rule.maxLength) {
    errors[path] = `最多 ${rule.maxLength} 个字符`;
    return undefined;
  }

  const lineBreaks = normalized.match(/\r\n|\r|\n/g)?.length ?? 0;
  if (rule.disallowLineBreaks && lineBreaks > 0) {
    errors[path] = '不能包含换行';
    return undefined;
  }
  if (rule.maxLineBreaks !== undefined && lineBreaks > rule.maxLineBreaks) {
    errors[path] = `最多 ${rule.maxLineBreaks} 个换行`;
    return undefined;
  }

  return normalized;
}

/**
 * Validate and normalize the editable page-copy payload. Missing sections and
 * fields are intentionally allowed because the client deep-merges defaults;
 * an explicitly supplied empty optional field remains empty.
 */
export function validatePageCopy(input) {
  if (input === undefined) {
    return valid(undefined);
  }
  if (!isRecord(input)) {
    return invalid({ pageCopy: '页面文案必须是对象' });
  }

  const errors = {};
  const normalized = {};

  for (const [sectionName, sectionValue] of Object.entries(input)) {
    if (!Object.prototype.hasOwnProperty.call(PAGE_COPY_RULES, sectionName)) {
      errors[`pageCopy.${sectionName}`] = '存在不支持的页面文案分组';
      continue;
    }
    const rules = PAGE_COPY_RULES[sectionName];
    if (!isRecord(sectionValue)) {
      errors[`pageCopy.${sectionName}`] = '页面文案分组必须是对象';
      continue;
    }

    const normalizedSection = {};
    for (const [fieldName, fieldValue] of Object.entries(sectionValue)) {
      const path = `pageCopy.${sectionName}.${fieldName}`;
      if (!Object.prototype.hasOwnProperty.call(rules, fieldName)) {
        errors[path] = '存在不支持的页面文案字段';
        continue;
      }
      const rule = rules[fieldName];
      const normalizedValue = validatePlainText(fieldValue, path, rule, errors);
      if (normalizedValue !== undefined) {
        normalizedSection[fieldName] = normalizedValue;
      }
    }
    normalized[sectionName] = normalizedSection;
  }

  return Object.keys(errors).length > 0 ? invalid(errors) : valid(normalized);
}

function normalizeIcon(value) {
  const normalized = value.trim().toLowerCase();
  const primeIcon = normalized.split(/\s+/).find((token) => PRIME_ICON_MAP[token]);
  if (primeIcon) {
    return PRIME_ICON_MAP[primeIcon];
  }
  return CONTACT_ICON_NAMES.has(normalized) ? normalized : 'external-link';
}

function normalizeSocialUrl(value) {
  if (CONTROL_CHARACTER_PATTERN.test(value) || BACKSLASH_PATTERN.test(value)) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return '';
  }
  if (/\s/.test(trimmed)) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:' && parsed.protocol !== 'mailto:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function normalizeContact(value, path, errors, { canonicalize = true } = {}) {
  if (!isRecord(value)) {
    errors[path] = '联系人必须是对象';
    return undefined;
  }
  if (typeof value.label !== 'string' || typeof value.icon !== 'string' || typeof value.url !== 'string') {
    errors[path] = '联系人名称、图标和链接必须是字符串';
    return undefined;
  }

  const label = value.label.trim();
  const icon = value.icon.trim();
  const url = normalizeSocialUrl(value.url);
  if (!label || label.length > 120) {
    errors[`${path}.label`] = '联系人名称不能为空且最多 120 个字符';
  }
  if (!icon || icon.length > 80) {
    errors[`${path}.icon`] = '联系人图标不能为空且最多 80 个字符';
  }
  if (url === null || value.url.length > 2048) {
    errors[`${path}.url`] = '链接协议不受支持或长度超限';
  }
  if (Object.keys(errors).some((key) => key === path || key.startsWith(`${path}.`))) {
    return undefined;
  }

  if (!canonicalize) {
    return { ...value };
  }
  return { label, icon: normalizeIcon(icon), url };
}

function normalizeContacts(value, path, errors, { allowMissing = true, canonicalize = true } = {}) {
  if (value === undefined && allowMissing) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    errors[path] = '联系人列表必须是数组';
    return undefined;
  }
  const normalized = [];
  value.forEach((item, index) => {
    const contact = normalizeContact(item, `${path}.${index}`, errors, { canonicalize });
    if (contact) normalized.push(contact);
  });
  return normalized;
}

function contactKey(contact) {
  if (contact.url) return `url:${contact.url}`;
  return `identity:${contact.label.toLowerCase()}:${contact.icon.toLowerCase()}`;
}

function mergeContacts(contacts, socials) {
  const merged = [];
  const seen = new Set();
  for (const contact of [...(contacts ?? []), ...(socials ?? [])]) {
    const key = contactKey(contact);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(contact);
  }
  return merged;
}

/**
 * Validate a profile payload. The mergeLegacySocials marker is transport-only
 * and is removed from the returned value, never persisted to profile.json.
 */
export function validateProfilePayload(input) {
  if (!isRecord(input)) {
    return invalid({ profile: '个人资料必须是对象' });
  }

  const errors = {};
  if (Object.prototype.hasOwnProperty.call(input, 'mergeLegacySocials')
    && typeof input.mergeLegacySocials !== 'boolean') {
    errors.mergeLegacySocials = '归并标记必须是布尔值';
  }
  if (Object.prototype.hasOwnProperty.call(input, 'aboutPostSlug')
    && input.aboutPostSlug !== null
    && typeof input.aboutPostSlug !== 'string') {
    errors.aboutPostSlug = '详细介绍文章 slug 必须是字符串';
  }
  const shouldMerge = input.mergeLegacySocials === true;
  const contacts = normalizeContacts(input.contacts, 'contacts', errors, {
    allowMissing: shouldMerge,
    canonicalize: shouldMerge,
  });
  const socials = normalizeContacts(input.socials, 'socials', errors, { canonicalize: shouldMerge });

  if (Object.keys(errors).length > 0) {
    return invalid(errors);
  }

  const value = { ...input };
  delete value.mergeLegacySocials;
  if (shouldMerge && contacts !== undefined) value.contacts = contacts;
  if (shouldMerge && socials !== undefined) value.socials = socials;
  if (shouldMerge) {
    value.contacts = mergeContacts(contacts, socials);
    delete value.socials;
  }
  return valid(value);
}

export { CONTACT_ICON_NAMES, PAGE_COPY_RULES };
