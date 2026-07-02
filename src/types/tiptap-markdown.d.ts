declare module 'tiptap-markdown' {
  import { Extension } from '@tiptap/core'

  export interface MarkdownOptions {
    html?: boolean
    transformPastedText?: boolean
    transformCopiedText?: boolean
    linkify?: boolean
    breaks?: boolean
  }

  export interface MarkdownStorage {
    getMarkdown: () => string
    setMarkdown: (markdown: string) => void
  }

  export const Markdown: Extension<MarkdownOptions, MarkdownStorage>
}
