type PlainTextRule = {
  maxLength: number;
  required?: boolean;
  disallowLineBreaks?: boolean;
  maxLineBreaks?: number;
};
type ValidationErrors = Record<string, string>;
type ValidationFailure = { ok: false; errors: ValidationErrors; value: undefined };
type ValidationSuccess<T> = { ok: true; errors: ValidationErrors; value: T };
type ValidationResult<T> = ValidationSuccess<T> | ValidationFailure;
type ContactLike = { label: string; icon: string; url: string; [key: string]: unknown };
type FriendLinkLike = { name: string; url: string; [key: string]: unknown };

const CONTROL_CHARACTER_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const MARKUP_PATTERN = /<\s*\/?\s*[a-z][^>]*>/i;
const BACKSLASH_PATTERN = /\\/;

const PAGE_COPY_RULES: Record<string, Record<string, PlainTextRule>> = Object.freeze({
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

const PRIME_ICON_MAP: Record<string, string> = Object.freeze({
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalid(errors: ValidationErrors): ValidationFailure {
  return { ok: false, errors, value: undefined };
}

function valid<T>(value: T): ValidationSuccess<T> {
  return { ok: true, errors: {}, value };
}

function validatePlainText(value: unknown, path: string, rule: PlainTextRule, errors: ValidationErrors): string | undefined {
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
export function validatePageCopy(input: unknown): ValidationResult<Record<string, Record<string, string>> | undefined> {
  if (input === undefined) {
    return valid(undefined);
  }
  if (!isRecord(input)) {
    return invalid({ pageCopy: '页面文案必须是对象' });
  }

  const errors: ValidationErrors = {};
  const normalized: Record<string, Record<string, string>> = {};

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

    const normalizedSection: Record<string, string> = {};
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

function normalizeIcon(value: string): string {
  const normalized = value.trim().toLowerCase();
  const primeIcon = normalized.split(/\s+/).find((token) => PRIME_ICON_MAP[token]);
  if (primeIcon) {
    return PRIME_ICON_MAP[primeIcon];
  }
  return CONTACT_ICON_NAMES.has(normalized) ? normalized : 'external-link';
}

function normalizeSocialUrl(value: string): string | null {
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

function normalizeContact(value: unknown, path: string, errors: ValidationErrors, { canonicalize = true }: { canonicalize?: boolean } = {}): ContactLike | undefined {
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
    return { ...value } as ContactLike;
  }
  return { ...value, label, icon: normalizeIcon(icon), url: url as string } as ContactLike;
}

function normalizeContacts(value: unknown, path: string, errors: ValidationErrors, { allowMissing = true, canonicalize = true }: { allowMissing?: boolean; canonicalize?: boolean } = {}): ContactLike[] | undefined {
  if (value === undefined && allowMissing) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    errors[path] = '联系人列表必须是数组';
    return undefined;
  }
  const normalized: ContactLike[] = [];
  value.forEach((item, index) => {
    const contact = normalizeContact(item, `${path}.${index}`, errors, { canonicalize });
    if (contact) normalized.push(contact);
  });
  return normalized;
}

function contactKey(contact: ContactLike): string {
  if (contact.url) return `url:${contact.url}`;
  return `identity:${String(contact.label).toLowerCase()}:${String(contact.icon).toLowerCase()}`;
}

function mergeContacts(contacts: ContactLike[] | undefined, socials: ContactLike[] | undefined): ContactLike[] {
  const merged: ContactLike[] = [];
  const seen = new Set<string>();
  for (const contact of [...(contacts ?? []), ...(socials ?? [])]) {
    const key = contactKey(contact);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(contact);
  }
  return merged;
}

/**
 * Canonicalize a friend-link URL so profile.json never stores something the
 * homepage would silently refuse to render (the capsule is behind a fail-closed
 * v-if while the NODES counter counts the raw array). Bare domains get an
 * https:// prefix; anything still unparseable returns null and the caller
 * records a per-row error. Mirrors src/utils/contactLinks.ts canonicalizeFriendUrl.
 */
function canonicalizeFriendUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const direct = normalizeSocialUrl(trimmed);
  if (direct && /^(?:https?:\/\/|mailto:)/i.test(direct)) return direct;
  if (trimmed.startsWith('/')) {
    // 单斜杠相对地址补协议会把路径吞成主机名（/friends → https://friends/），拒绝；
    // //host 属协议相对地址，补 https: 即可
    if (!trimmed.startsWith('//')) return null;
    const withScheme = normalizeSocialUrl(`https:${trimmed}`);
    return withScheme || null;
  }
  if (/\s/.test(trimmed)) return null;
  // 形似 scheme:xxx 的输入（ftp: / javascript:，也含裸站名带端口）不补协议：
  // 补了反而可能解析出 https://ftp//a.com 这种垃圾，要求写完整网址
  if (/^[a-z][a-z0-9+\-.]*:/i.test(trimmed)) return null;
  const repaired = normalizeSocialUrl(`https://${trimmed}`);
  return repaired || null;
}

function normalizeFriendLinks(value: unknown, path: string, errors: ValidationErrors): FriendLinkLike[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    errors[path] = '友链列表必须是数组';
    return undefined;
  }
  const normalized: FriendLinkLike[] = [];
  value.forEach((item, index) => {
    const itemPath = `${path}.${index}`;
    if (!isRecord(item)) {
      errors[itemPath] = '友链必须是对象';
      return;
    }
    const nameOk = typeof item.name === 'string' && item.name.trim().length > 0 && item.name.length <= 120;
    if (!nameOk) {
      errors[`${itemPath}.name`] = '友链名称不能为空且最多 120 个字符';
    }
    const url = typeof item.url === 'string' ? canonicalizeFriendUrl(item.url) : null;
    if (url === null || (typeof item.url === 'string' && item.url.length > 2048)) {
      errors[`${itemPath}.url`] = '链接无法识别或长度超限（需要完整网址，不能有空格或全角字符）';
    }
    if (!nameOk || url === null) return;
    normalized.push({ ...(item as FriendLinkLike), name: (item.name as string).trim(), url });
  });
  return normalized;
}

/**
 * Validate a profile payload. The mergeLegacySocials marker is transport-only
 * and is removed from the returned value, never persisted to profile.json.
 */
export function validateProfilePayload(input: unknown): ValidationResult<Record<string, any>> {
  if (!isRecord(input)) {
    return invalid({ profile: '个人资料必须是对象' });
  }

  const inputRecord = input as Record<string, any>;
  const errors: ValidationErrors = {};
  if (Object.prototype.hasOwnProperty.call(inputRecord, 'mergeLegacySocials')
    && typeof inputRecord.mergeLegacySocials !== 'boolean') {
    errors.mergeLegacySocials = '归并标记必须是布尔值';
  }
  if (Object.prototype.hasOwnProperty.call(inputRecord, 'aboutPostSlug')
    && inputRecord.aboutPostSlug !== null
    && typeof inputRecord.aboutPostSlug !== 'string') {
    errors.aboutPostSlug = '详细介绍文章 slug 必须是字符串';
  }
  const shouldMerge = inputRecord.mergeLegacySocials === true;
  const contacts = normalizeContacts(inputRecord.contacts, 'contacts', errors, {
    allowMissing: shouldMerge,
    canonicalize: shouldMerge,
  });
  const socials = normalizeContacts(inputRecord.socials, 'socials', errors, { canonicalize: shouldMerge });
  const friendLinks = normalizeFriendLinks(inputRecord.friendLinks, 'friendLinks', errors);

  if (Object.keys(errors).length > 0) {
    return invalid(errors);
  }

  const value: Record<string, any> = { ...input };
  delete value.mergeLegacySocials;
  if (shouldMerge && contacts !== undefined) value.contacts = contacts;
  if (shouldMerge && socials !== undefined) value.socials = socials;
  if (friendLinks !== undefined) value.friendLinks = friendLinks;
  if (shouldMerge) {
    value.contacts = mergeContacts(contacts, socials);
    delete value.socials;
  }
  return valid(value);
}

export { CONTACT_ICON_NAMES, PAGE_COPY_RULES };
