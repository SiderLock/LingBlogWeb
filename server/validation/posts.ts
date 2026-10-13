import type { BlogPostPayload } from '../../src/types/models.ts';

type PostInput = Partial<Pick<BlogPostPayload, 'title' | 'summary' | 'cover' | 'tags' | 'published' | 'slug' | 'content'>>;

/** 仅接纳可编辑字段；字数、时间等元数据由服务端计算。 */
export function validatePostPayload(input: unknown, create = false): { ok: true; value: PostInput } | { ok: false; message: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, message: '文章格式不正确' };
  const source = input as Record<string, unknown>;
  if ((create || source.title !== undefined) && (typeof source.title !== 'string' || !source.title.trim())) {
    return { ok: false, message: '标题不能为空' };
  }
  const value: PostInput = {};
  for (const key of ['title', 'summary', 'cover', 'slug', 'content'] as const) {
    if (source[key] === undefined) continue;
    if (typeof source[key] !== 'string') return { ok: false, message: '标题、摘要、封面、标识和正文必须为文本' };
    value[key] = source[key];
  }
  if (source.tags !== undefined) {
    if (!Array.isArray(source.tags) || !source.tags.every(tag => typeof tag === 'string')) return { ok: false, message: '标签必须为文本列表' };
    value.tags = [...new Set(source.tags.map(tag => tag.trim()).filter(Boolean))];
  }
  if (source.published !== undefined) {
    if (typeof source.published !== 'boolean') return { ok: false, message: '发布状态格式不正确' };
    value.published = source.published;
  }
  if (value.title !== undefined) value.title = value.title.trim();
  return { ok: true, value };
}

/** 历史索引可能误带正文；列表与后续写回都只保留元数据。 */
export function withoutPostContent<T extends object>(post: T): Omit<T, 'content'> {
  const result = { ...post } as T & { content?: unknown };
  delete result.content;
  return result;
}
