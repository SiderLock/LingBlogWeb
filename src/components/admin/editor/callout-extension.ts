import { Node, mergeAttributes } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import CalloutBlock from './CalloutBlock.vue'

export default Node.create({
  name: 'callout',
  group: 'block',
  content: 'inline*',
  defining: true,

  addAttributes() {
    return {
      variant: {
        default: 'info',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-variant') || 'info',
        renderHTML: (attributes: any) => ({
          'data-variant': attributes.variant,
        }),
      },
    }
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-type="callout"]',
      },
    ]
  },

  renderHTML({ HTMLAttributes }: any) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'callout' }), 0]
  },

  addNodeView() {
    return VueNodeViewRenderer(CalloutBlock as any)
  },

  addCommands() {
    return {
      setCallout:
        (variant = 'info') =>
        ({ commands }: any) => {
          return commands.insertContent({
            type: this.name,
            attrs: { variant },
            content: [{ type: 'text', text: '提示内容...' }],
          })
        },
    } as any
  },
})
