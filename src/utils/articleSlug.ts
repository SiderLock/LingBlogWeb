/**
 * 正文标题的锚点 id 生成。
 *
 * 原实现用 `heading.id || section-${index}`：markdown-it 不生成标题 id，于是每篇
 * 文章的目录锚点都是 `#section-1`、`#section-2`……深链既不可读，也无法从 URL 判断
 * 指向哪一节。这里改用标题文本生成语义化 slug（保留 CJK），并对重复/空标题兜底。
 *
 * 纯函数，便于单测；生成结果必须稳定，否则同一篇文章两次渲染的锚点会对不上。
 */

/** 会被替换为分隔符的字符：标点、空白、符号。 */
const NON_SLUG_CHARS = /[^\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Letter}\p{Number}]+/gu;

/** 单个 slug 段的长度上限，避免超长标题把 URL 撑爆。 */
export const ARTICLE_SLUG_MAX_LENGTH = 64;

export function slugifyHeading(text: string): string {
  const slug = (text ?? '')
    .trim()
    .toLowerCase()
    .replace(NON_SLUG_CHARS, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, ARTICLE_SLUG_MAX_LENGTH)
    .replace(/-+$/g, '');
  return slug;
}

/**
 * 为一组标题生成互不重复的 id。
 * 入参是每个标题的「已有 id」与「文本」；已有 id 原样保留（作者手写的锚点优先）。
 */
export function createHeadingIds(
  headings: readonly { id: string; text: string }[],
): string[] {
  const used = new Set<string>();
  return headings.map((heading, index) => {
    const explicit = heading.id.trim();
    if (explicit && !used.has(explicit)) {
      used.add(explicit);
      return explicit;
    }
    const base = slugifyHeading(heading.text) || `section-${index + 1}`;
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate)) {
      candidate = `${base}-${suffix}`;
      suffix += 1;
    }
    used.add(candidate);
    return candidate;
  });
}
