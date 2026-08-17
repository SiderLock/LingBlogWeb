export interface MarkdownLinkToken {
  type: string;
  tag: string;
  attrs: Array<[string, string]> | null;
  attrIndex: (name: string) => number;
  attrSet: (name: string, value: string) => void;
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
