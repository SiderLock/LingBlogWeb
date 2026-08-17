const CONTROL_CHARACTER_PATTERN = /[\u0000-\u001F\u007F]/;
const BACKSLASH_PATTERN = /\\/;
const RELATIVE_URL_PATTERN = /^(?:\/(?!\/)|\.\.?\/|[?#])/;

export interface SafeLinkAttributes {
  target?: '_blank';
  rel?: 'noopener noreferrer';
}

export interface NormalizedUrl {
  href: string;
  isExternal: boolean;
}

/**
 * Normalizes links that may be authored in Markdown or the rich editor.
 * Relative paths, hash/query links, and http(s)/mailto URLs are accepted;
 * executable and protocol-relative URLs fail closed.
 */
export function normalizeUrl(value: unknown): NormalizedUrl | null {
  if (typeof value !== 'string') return null;
  if (CONTROL_CHARACTER_PATTERN.test(value)) return null;
  if (BACKSLASH_PATTERN.test(value)) return null;

  const trimmed = value.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  if (RELATIVE_URL_PATTERN.test(trimmed)) {
    if (trimmed.startsWith('//')) return null;
    return { href: trimmed, isExternal: false };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:' && parsed.protocol !== 'mailto:') {
      return null;
    }
    return {
      href: parsed.toString(),
      isExternal: parsed.protocol === 'http:' || parsed.protocol === 'https:',
    };
  } catch {
    return null;
  }
}

export function getSafeLinkAttributes(value: unknown): SafeLinkAttributes {
  const normalized = normalizeUrl(value);
  if (!normalized?.isExternal) return {};
  return { target: '_blank', rel: 'noopener noreferrer' };
}

export function isSafeUrl(value: unknown): value is string {
  return normalizeUrl(value) !== null;
}
