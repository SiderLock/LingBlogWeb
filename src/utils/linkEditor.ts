import { normalizeUrl } from './url.ts';

export type LinkEditorMode = 'link' | 'image';

export interface EditorAttributeReader {
  getAttributes: (name: string) => Record<string, unknown>;
}

export interface EditorCommandFocus {
  commands: { focus: () => unknown };
}

export type LinkEditorResolution =
  | { kind: 'set'; href: string }
  | { kind: 'remove' }
  | { kind: 'noop' }
  | { kind: 'error'; message: string };

export function readEditorUrl(editor: EditorAttributeReader, mode: LinkEditorMode): string {
  const attributes = editor.getAttributes(mode);
  const value = mode === 'image' ? attributes.src ?? attributes.href : attributes.href;
  return typeof value === 'string' ? value : '';
}

export function resolveLinkEditorInput(
  value: unknown,
  mode: LinkEditorMode,
  hasExistingValue: boolean,
): LinkEditorResolution {
  if (typeof value !== 'string') {
    return { kind: 'error', message: '请输入有效的站内路径或 http(s)/mailto 链接。' };
  }

  const trimmed = value.trim();
  if (!trimmed) {
    // Empty link fields intentionally mean remove for an existing text link.
    // An empty insert is simply dismissed without creating an invalid mark.
    return mode === 'link' && hasExistingValue ? { kind: 'remove' } : { kind: 'noop' };
  }

  const normalized = normalizeUrl(trimmed);
  return normalized
    ? { kind: 'set', href: normalized.href }
    : { kind: 'error', message: '请输入有效的站内路径或 http(s)/mailto 链接。' };
}

export function restoreEditorFocus(editor: EditorCommandFocus): void {
  editor.commands.focus();
}

export async function copyEditorUrl(
  value: string,
  writeText: (value: string) => Promise<void>,
): Promise<boolean> {
  if (!value) return false;
  try {
    await writeText(value);
    return true;
  } catch {
    return false;
  }
}
