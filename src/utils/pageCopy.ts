import { DEFAULT_PAGE_COPY } from '../data/pageCopy.ts';
import type { ResolvedPageCopy } from '../data/pageCopy.ts';
import type { PageCopyConfig } from '../types/models.ts';

export type { ResolvedPageCopy } from '../data/pageCopy.ts';

export interface HighlightTextSegment {
  text: string;
  highlighted: boolean;
}

type PageCopyValue = unknown;

const CONTROL_CHARACTER_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const MARKUP_PATTERN = /<\s*\/?\s*[a-z][^>]*>/i;

function withDefault(value: string | undefined, fallback: string): string {
  return value === undefined ? fallback : value;
}

export function mergePageCopy(input?: PageCopyConfig): ResolvedPageCopy {
  const about = input?.about;
  const blog = input?.blog;
  const friends = input?.friends;
  const chronicle = input?.chronicle;

  return {
    about: {
      eyebrow: withDefault(about?.eyebrow, DEFAULT_PAGE_COPY.about.eyebrow),
      supportingText: withDefault(about?.supportingText, DEFAULT_PAGE_COPY.about.supportingText),
      statusText: withDefault(about?.statusText, DEFAULT_PAGE_COPY.about.statusText),
      highlightText: withDefault(about?.highlightText, DEFAULT_PAGE_COPY.about.highlightText),
      // 后台保存空串表示"沿用默认文案"，与未设置同归
      aboutMoreLabel: withDefault(about?.aboutMoreLabel || undefined, DEFAULT_PAGE_COPY.about.aboutMoreLabel),
    },
    blog: {
      eyebrow: withDefault(blog?.eyebrow, DEFAULT_PAGE_COPY.blog.eyebrow),
      title: withDefault(blog?.title, DEFAULT_PAGE_COPY.blog.title),
      intro: withDefault(blog?.intro, DEFAULT_PAGE_COPY.blog.intro),
    },
    friends: {
      title: withDefault(friends?.title, DEFAULT_PAGE_COPY.friends.title),
      intro: withDefault(friends?.intro, DEFAULT_PAGE_COPY.friends.intro),
    },
    chronicle: {
      coverEyebrow: withDefault(chronicle?.coverEyebrow, DEFAULT_PAGE_COPY.chronicle.coverEyebrow),
      coverTitle: withDefault(chronicle?.coverTitle, DEFAULT_PAGE_COPY.chronicle.coverTitle),
      coverIntro: withDefault(chronicle?.coverIntro, DEFAULT_PAGE_COPY.chronicle.coverIntro),
      openLabel: withDefault(chronicle?.openLabel, DEFAULT_PAGE_COPY.chronicle.openLabel),
      scoreTitle: withDefault(chronicle?.scoreTitle, DEFAULT_PAGE_COPY.chronicle.scoreTitle),
      scoreHighlightText: withDefault(
        chronicle?.scoreHighlightText,
        DEFAULT_PAGE_COPY.chronicle.scoreHighlightText,
      ),
    },
  };
}

function validateText(
  errors: Record<string, string>,
  path: string,
  value: PageCopyValue,
  options: { maxLength: number; required?: boolean; maxLineBreaks?: number; disallowLineBreaks?: boolean },
): void {
  if (value === undefined) {
    return;
  }

  if (typeof value !== 'string') {
    errors[path] = '必须是纯文本';
    return;
  }

  const normalized = value.trim();
  if (CONTROL_CHARACTER_PATTERN.test(normalized) || MARKUP_PATTERN.test(normalized)) {
    errors[path] = '只能填写纯文本';
    return;
  }

  if (options.required && normalized.length === 0) {
    errors[path] = '此展示文案不能为空';
    return;
  }

  if (normalized.length > options.maxLength) {
    errors[path] = `最多 ${options.maxLength} 个字符`;
    return;
  }

  const lineBreaks = normalized.match(/\r\n|\r|\n/g)?.length ?? 0;
  if (options.disallowLineBreaks && lineBreaks > 0) {
    errors[path] = '不能包含换行';
    return;
  }

  if (options.maxLineBreaks !== undefined && lineBreaks > options.maxLineBreaks) {
    errors[path] = `最多 ${options.maxLineBreaks} 个换行`;
  }
}

/** Validates page-copy values without replacing missing legacy fields. */
export function validatePageCopy(input?: PageCopyConfig): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input !== undefined && (typeof input !== 'object' || input === null || Array.isArray(input))) {
    errors.pageCopy = '页面文案必须是对象';
    return errors;
  }
  const about = input?.about;
  const blog = input?.blog;
  const friends = input?.friends;
  const chronicle = input?.chronicle;

  for (const [sectionName, sectionValue] of Object.entries(input ?? {})) {
    if (!['about', 'blog', 'friends', 'chronicle'].includes(sectionName)) {
      errors[`pageCopy.${sectionName}`] = '存在不支持的页面文案分组';
      continue;
    }
    if (typeof sectionValue !== 'object' || sectionValue === null || Array.isArray(sectionValue)) {
      errors[`pageCopy.${sectionName}`] = '页面文案分组必须是对象';
    }
  }

  const fieldSets: Record<string, readonly string[]> = {
    about: ['eyebrow', 'supportingText', 'statusText', 'highlightText', 'aboutMoreLabel'],
    blog: ['eyebrow', 'title', 'intro'],
    friends: ['title', 'intro'],
    chronicle: ['coverEyebrow', 'coverTitle', 'coverIntro', 'openLabel', 'scoreTitle', 'scoreHighlightText'],
  };
  for (const [sectionName, sectionValue] of Object.entries(input ?? {})) {
    if (!sectionValue || typeof sectionValue !== 'object' || Array.isArray(sectionValue)) continue;
    for (const fieldName of Object.keys(sectionValue)) {
      if (!fieldSets[sectionName]?.includes(fieldName)) {
        errors[`pageCopy.${sectionName}.${fieldName}`] = '存在不支持的页面文案字段';
      }
    }
  }

  validateText(errors, 'about.eyebrow', about?.eyebrow, { maxLength: 40 });
  validateText(errors, 'about.supportingText', about?.supportingText, { maxLength: 500 });
  validateText(errors, 'about.statusText', about?.statusText, { maxLength: 40 });
  validateText(errors, 'about.highlightText', about?.highlightText, {
    maxLength: 80,
    disallowLineBreaks: true,
  });
  validateText(errors, 'about.aboutMoreLabel', about?.aboutMoreLabel, {
    maxLength: 40,
    disallowLineBreaks: true,
  });

  validateText(errors, 'blog.eyebrow', blog?.eyebrow, { maxLength: 40 });
  validateText(errors, 'blog.title', blog?.title, {
    maxLength: 120,
    maxLineBreaks: 2,
    required: true,
  });
  validateText(errors, 'blog.intro', blog?.intro, { maxLength: 500 });

  validateText(errors, 'friends.title', friends?.title, { maxLength: 120, maxLineBreaks: 2, required: true });
  validateText(errors, 'friends.intro', friends?.intro, { maxLength: 500 });

  validateText(errors, 'chronicle.coverEyebrow', chronicle?.coverEyebrow, { maxLength: 40 });
  validateText(errors, 'chronicle.coverTitle', chronicle?.coverTitle, {
    maxLength: 120,
    maxLineBreaks: 2,
    required: true,
  });
  validateText(errors, 'chronicle.coverIntro', chronicle?.coverIntro, { maxLength: 500 });
  validateText(errors, 'chronicle.openLabel', chronicle?.openLabel, { maxLength: 40, required: true });
  validateText(errors, 'chronicle.scoreTitle', chronicle?.scoreTitle, {
    maxLength: 120,
    maxLineBreaks: 2,
    required: true,
  });
  validateText(errors, 'chronicle.scoreHighlightText', chronicle?.scoreHighlightText, {
    maxLength: 80,
    disallowLineBreaks: true,
  });

  return errors;
}

export function highlightText(text: string, needle: string): HighlightTextSegment[] {
  if (needle.length === 0) {
    return [{ text, highlighted: false }];
  }

  const matchIndex = text.indexOf(needle);
  if (matchIndex === -1) {
    return [{ text, highlighted: false }];
  }

  const before = text.slice(0, matchIndex);
  const after = text.slice(matchIndex + needle.length);
  const segments: HighlightTextSegment[] = [];

  if (before.length > 0) {
    segments.push({ text: before, highlighted: false });
  }
  segments.push({ text: needle, highlighted: true });
  if (after.length > 0) {
    segments.push({ text: after, highlighted: false });
  }

  return segments;
}
