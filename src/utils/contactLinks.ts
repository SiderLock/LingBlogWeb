import type { ContactLink } from '../types/models.ts';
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

export function getExternalLinkAttrs(url: unknown): ExternalLinkAttrs {
  if (typeof url !== 'string') {
    return {};
  }

  return getSafeLinkAttributes(url);
}
