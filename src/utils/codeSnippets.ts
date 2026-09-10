/**
 * 代码块源码寄存表。
 *
 * 原实现把整段源码经 `encodeURIComponent` 塞进复制按钮的 `data-code` 属性：
 * 同一份代码在 DOM 里出现两次，且 URL 编码后通常膨胀到 1.5–3 倍。一篇含若干
 * 长代码块的文章，仅此一项就能让正文 DOM 体积翻倍，直接拖慢 v-html 首次解析
 * 与内存占用——而这份数据只在"点击复制"那一刻才需要。
 *
 * 改为内容哈希寄存：DOM 里只留一个短 id，源码留在 JS 侧的 Map 中。
 * 用内容哈希（而非自增序号）有两个好处：
 * 1. 同一段代码在文章里复用（或同一篇文章被重复渲染）不会重复占用内存；
 * 2. 渲染是纯函数语义，不需要在每次 renderMarkdown 前清空表。
 */

/** 寄存表容量上限；超出后按插入顺序淘汰最旧的一条。 */
export const CODE_SNIPPET_LIMIT = 512;

const snippets = new Map<string, string>();

/** FNV-1a 32 位哈希：够短、够散，纯用于内容寻址而非安全用途。 */
function hashSnippet(code: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < code.length; index += 1) {
    hash ^= code.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/** 寄存一段源码，返回可写进 DOM 的短 id。 */
export function registerCodeSnippet(code: string): string {
  const id = hashSnippet(code);
  if (snippets.has(id)) {
    // 命中即刷新插入顺序，让 LRU 淘汰真正淘汰最久未用的
    const existing = snippets.get(id);
    snippets.delete(id);
    snippets.set(id, existing ?? code);
    return id;
  }
  snippets.set(id, code);
  if (snippets.size > CODE_SNIPPET_LIMIT) {
    const oldest = snippets.keys().next();
    if (!oldest.done) snippets.delete(oldest.value);
  }
  return id;
}

/** 按 id 取回源码；id 失效（被淘汰或跨标签页）时返回 null，调用方可降级。 */
export function readCodeSnippet(id: string | undefined | null): string | null {
  if (!id) return null;
  return snippets.get(id) ?? null;
}

/** 仅测试用：清空寄存表。 */
export function resetCodeSnippets(): void {
  snippets.clear();
}
