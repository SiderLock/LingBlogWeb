import { normalizeUrl } from './url.ts';
import type { Editor } from '@tiptap/vue-3';

export type LinkEditorMode = 'link' | 'image';

export interface EditorAttributeReader {
  getAttributes: (name: string) => Record<string, unknown>;
}

export interface EditorCommandFocus {
  commands: { focus: () => unknown };
}

export interface ClipboardTextarea {
  value: string;
  style: { position: string; opacity: string };
  setAttribute: (name: string, value: string) => void;
  select: () => void;
  remove: () => void;
}

export interface ClipboardFallbackDocument {
  createElement: (tagName: 'textarea') => ClipboardTextarea;
  body: { appendChild: (element: ClipboardTextarea) => void };
  execCommand: (command: 'copy') => boolean;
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

export function applyLinkEditorResolution(
  editor: Editor,
  mode: LinkEditorMode,
  resolution: LinkEditorResolution,
): 'set' | 'remove' | 'noop' {
  if (resolution.kind === 'error') return 'noop';
  if (resolution.kind === 'noop') return 'noop';

  const chain = editor.chain().focus();
  if (resolution.kind === 'remove') {
    chain.extendMarkRange('link').unsetLink().run();
    return 'remove';
  }

  if (mode === 'image') {
    if (editor.isActive('image')) {
      chain.updateAttributes('image', { src: resolution.href }).run();
    } else {
      chain.setImage({ src: resolution.href }).run();
    }
    return 'set';
  }

  chain.extendMarkRange('link').setLink({ href: resolution.href }).run();
  return 'set';
}

export function copyUrlWithTextareaFallback(
  value: string,
  documentLike: ClipboardFallbackDocument,
): boolean {
  if (!value) return false;

  const textarea = documentLike.createElement('textarea');
  textarea.value = value;
  textarea.setAttribute('readonly', 'true');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  documentLike.body.appendChild(textarea);
  try {
    textarea.select();
    return documentLike.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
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
