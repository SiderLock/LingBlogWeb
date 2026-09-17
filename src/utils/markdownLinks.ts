export interface MarkdownLinkToken {
  type: string;
  tag: string;
  /**
   * markdown-it 15 起属性值放宽为 `string | number`（14 及以前只有 string），
   * 这里跟着放宽，否则 markdown-it 自己的 Token 无法在结构上赋给本接口。
   */
  attrs: Array<[string, string | number]> | null;
  attrIndex: (name: string) => number;
  attrSet: (name: string, value: string | number) => void;
}

/** Turns an unsafe Markdown link into an inert span without a hash href. */
export function makeMarkdownLinkInert(tokens: MarkdownLinkToken[], index: number): void {
  const token = tokens[index];
  if (!token) return;

  token.tag = 'span';
  const hrefIndex = token.attrIndex('href');
  if (hrefIndex >= 0) token.attrs?.splice(hrefIndex, 1);
  token.attrSet('aria-disabled', 'true');
  token.attrSet('data-link-invalid', 'true');

  let nesting = 1;
  for (let cursor = index + 1; cursor < tokens.length; cursor += 1) {
    const candidate = tokens[cursor];
    if (candidate?.type === 'link_open') nesting += 1;
    if (candidate?.type !== 'link_close') continue;
    nesting -= 1;
    if (nesting === 0) {
      candidate.tag = 'span';
      return;
    }
  }
}
