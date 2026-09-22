import type { ContactLink, FriendLink } from '../types/models.ts';
import { getSafeLinkAttributes, normalizeUrl as normalizeSafeUrl } from './url.ts';

const PRIME_ICON_MAP: Readonly<Record<string, string>> = {
  'pi-github': 'github',
  'pi-video': 'video',
  'pi-comments': 'message-circle',
  'pi-comment': 'message-circle',
  'pi-envelope': 'mail',
  'pi-steam': 'gamepad-2',
};

/** Contact icons currently available through AppIcon's Lucide map. */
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

const CONTROL_CHARACTER_PATTERN = /[\u0000-\u001F\u007F]/;

export interface ExternalLinkAttrs {
  target?: '_blank';
  rel?: 'noopener noreferrer';
}

function normalizeUrl(value: string): string | null {
  if (CONTROL_CHARACTER_PATTERN.test(value)) return null;
  if (value.trim().length === 0) return '';
  return normalizeSafeUrl(value)?.href ?? null;
}

function normalizeIcon(value: string): string {
  const normalized = value.trim().toLowerCase();
  const primeIcon = normalized.split(/\s+/).find((token) => PRIME_ICON_MAP[token]);

  if (primeIcon) {
    return PRIME_ICON_MAP[primeIcon] ?? 'external-link';
  }
  return CONTACT_ICON_NAMES.has(normalized) ? normalized : 'external-link';
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isContactLink(value: unknown): value is ContactLink {
  return isObjectRecord(value)
    && typeof value.label === 'string'
    && typeof value.icon === 'string'
    && typeof value.url === 'string';
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/**
 * Returns a display-safe contact link without mutating its input. Empty URLs
 * represent a contact method that has not been configured yet; unsafe URLs are rejected.
 */
export function normalizeContactLink(link: unknown): ContactLink | null {
  if (!isContactLink(link)) {
    return null;
  }

  const url = normalizeUrl(link.url);

  if (url === null) {
    return null;
  }

  return {
    label: link.label.trim(),
    icon: normalizeIcon(link.icon),
    url,
  };
}

function getDeduplicationKey(link: ContactLink): string {
  if (link.url.length > 0) {
    return `url:${link.url}`;
  }
  return `identity:${link.label.trim().toLowerCase()}:${link.icon.toLowerCase()}`;
}

/**
 * Reads the canonical contacts first, then appends legacy socials that are not
 * already represented. It intentionally performs no persistence writes.
 */
export function resolveContactLinks(profile: unknown): ContactLink[] {
  const resolved: ContactLink[] = [];
  const seen = new Set<string>();
  const candidates = isObjectRecord(profile)
    ? [...asArray(profile.contacts), ...asArray(profile.socials)]
    : [];

  for (const candidate of candidates) {
    const normalized = normalizeContactLink(candidate);
    if (!normalized) {
      continue;
    }

    const key = getDeduplicationKey(normalized);
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    resolved.push(normalized);
  }

  return resolved;
}

/**
 * Merge contacts for a persistence request without silently dropping malformed
 * entries. Rendering can fail closed through resolveContactLinks, but an edit
 * request must surface an invalid row so the server can reject the save.
 */
export function mergeContactLinksForPersistence(profile: unknown): ContactLink[] {
  if (!isObjectRecord(profile)) {
    throw new Error('个人资料必须是对象');
  }

  const contacts = profile.contacts === undefined ? [] : profile.contacts;
  const socials = profile.socials === undefined ? [] : profile.socials;
  if (!Array.isArray(contacts) || !Array.isArray(socials)) {
    throw new Error('联系人列表必须是数组');
  }

  const merged: ContactLink[] = [];
  const seen = new Set<string>();
  for (const candidate of [...contacts, ...socials]) {
    const normalized = normalizeContactLink(candidate);
    if (!normalized) {
      throw new Error('联系人包含无效字段或链接');
    }
    const key = getDeduplicationKey(normalized);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(normalized);
  }
  return merged;
}

/**
 * Canonicalizes a friend-link URL the way the homepage will read it: bare
 * domains (www.example.com / example.com/path) become https:// links and
 * protocol-relative //host gets an https: scheme. Anything still
 * unparseable — internal spaces, full-width characters, exotic protocols —
 * fails closed as null so the admin gets an explicit error instead of the
 * capsule silently disappearing from the homepage while the NODES counter
 * keeps counting it.
 */
export function canonicalizeFriendUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const direct = normalizeSafeUrl(trimmed);
  if (direct && /^(?:https?:\/\/|mailto:)/i.test(direct.href)) return direct.href;

  if (trimmed.startsWith('/')) {
    // 单斜杠相对地址不适合当友链（补协议会把路径吞成主机名，实测 /friends
    // 会变成 https://friends/）；以 // 开头的属协议相对地址，补 https: 即可。
    if (!trimmed.startsWith('//')) return null;
    return normalizeSafeUrl(`https:${trimmed}`)?.href ?? null;
  }
  if (/\s/.test(trimmed)) return null;
  // 形似 scheme:xxx 的输入（ftp: / javascript:，也包括 example.com:8080 这类
  // 裸站名带端口）不往里塞 https://——补协议会把 ftp://a.com 变成 https://ftp//a.com
  // 这种垃圾还能解析成功，宁可要求人把完整网址写清楚。
  if (/^[a-z][a-z0-9+\-.]*:/i.test(trimmed)) return null;
  return normalizeSafeUrl(`https://${trimmed}`)?.href ?? null;
}

/**
 * Persistence-boundary repair for friend links, at the same choke point the
 * contacts go through. Canonical URLs are written back so the homepage render
 * path always receives something it can display; an unrecognizable address
 * throws with the offending link's name so the admin UI can point at the
 * exact row instead of the data landing silently broken.
 */
export function canonicalizeFriendLinksForPersistence(profile: unknown): FriendLink[] {
  if (!isObjectRecord(profile)) {
    throw new Error('个人资料必须是对象');
  }
  const raw = profile.friendLinks;
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    throw new Error('友链列表必须是数组');
  }
  return raw.map((item, index) => {
    if (!isObjectRecord(item) || typeof item.name !== 'string' || typeof item.url !== 'string') {
      throw new Error(`友链第 ${index + 1} 项缺少名称或链接`);
    }
    const url = canonicalizeFriendUrl(item.url);
    if (url === null) {
      throw new Error(`友链「${item.name.trim() || index + 1}」的地址无法识别：请填写完整网址（如 https://example.com），且不含空格或全角字符`);
    }
    return { ...item, name: item.name.trim(), url } as FriendLink;
  });
}

export function getExternalLinkAttrs(url: unknown): ExternalLinkAttrs {
  if (typeof url !== 'string') {
    return {};
  }

  return getSafeLinkAttributes(url);
}
