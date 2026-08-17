<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import type { Editor } from '@tiptap/vue-3';
import AppIcon from '../common/AppIcon.vue';
import {
  copyEditorUrl,
  readEditorUrl,
  resolveLinkEditorInput,
  restoreEditorFocus,
} from '../../utils/linkEditor';

interface Props {
  editor: Editor;
  compact?: boolean;
  mode?: 'link' | 'image';
}

const props = withDefaults(defineProps<Props>(), {
  compact: false,
  mode: 'link',
});

let idSeed = 0;
const inputId = `link-editor-url-${++idSeed}`;
const open = ref(false);
const url = ref('');
const error = ref('');
const copied = ref(false);
const inputRef = ref<HTMLInputElement | null>(null);

const activeHref = computed(() => {
  return readEditorUrl(props.editor, props.mode);
});

const isEditing = computed(() => Boolean(activeHref.value));

function openPopover() {
  url.value = activeHref.value;
  error.value = '';
  copied.value = false;
  open.value = true;
  void nextTick(() => inputRef.value?.focus());
}

function closePopover() {
  open.value = false;
  error.value = '';
  copied.value = false;
  restoreEditorFocus(props.editor);
}

function applyLink() {
  const resolution = resolveLinkEditorInput(url.value, props.mode, isEditing.value);
  if (resolution.kind === 'error') {
    error.value = resolution.message;
    void nextTick(() => inputRef.value?.focus());
    return;
  }
  if (resolution.kind === 'noop') {
    closePopover();
    return;
  }
  if (resolution.kind === 'remove') {
    removeLink();
    return;
  }

  const chain = props.editor.chain().focus();
  if (props.mode === 'image') {
    chain.setImage({ src: resolution.href }).run();
  } else {
    chain.extendMarkRange('link').setLink({ href: resolution.href }).run();
  }
  closePopover();
}

function removeLink() {
  if (props.mode !== 'link') return;
  props.editor.chain().focus().extendMarkRange('link').unsetLink().run();
  closePopover();
}

async function copyUrl() {
  if (!url.value) return;

  const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
  try {
    if (clipboard?.writeText) {
      const copiedSuccessfully = await copyEditorUrl(url.value, clipboard.writeText.bind(clipboard));
      if (!copiedSuccessfully) throw new Error('clipboard unavailable');
    } else {
      const textarea = document.createElement('textarea');
      textarea.value = url.value;
      textarea.setAttribute('readonly', 'true');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copiedSuccessfully = document.execCommand('copy');
      textarea.remove();
      if (!copiedSuccessfully) throw new Error('copy command failed');
    }
    copied.value = true;
    window.setTimeout(() => {
      copied.value = false;
    }, 1600);
  } catch {
    error.value = '复制失败，请手动复制链接。';
  }
}
</script>

<template>
  <span class="link-editor-popover">
    <button
      type="button"
      class="link-editor-popover__trigger"
      :class="{ active: mode === 'image' ? editor.isActive('image') : editor.isActive('link') }"
      :title="mode === 'image' ? '插入图片' : '链接'"
      aria-haspopup="dialog"
      :aria-expanded="open"
      @mousedown.prevent
      @click.stop="open ? closePopover() : openPopover()"
    >
      <AppIcon :name="mode === 'image' ? 'image' : 'link'" :size="compact ? 14 : 16" />
      <span v-if="!compact" class="sr-only">链接</span>
    </button>

    <div
      v-if="open"
      class="link-editor-popover__panel"
      role="dialog"
      :aria-label="mode === 'image' ? '编辑图片地址' : '编辑链接'"
      @mousedown.stop
      @click.stop
      @keydown.esc.stop.prevent="closePopover"
    >
      <label class="link-editor-popover__label" :for="inputId">{{ mode === 'image' ? '图片地址' : '链接地址' }}</label>
      <input
        :id="inputId"
        ref="inputRef"
        v-model="url"
        class="link-editor-popover__input"
        type="url"
        inputmode="url"
        autocomplete="url"
        :placeholder="mode === 'image' ? 'https://...' : '/blog 或 https://...'"
        :aria-invalid="Boolean(error)"
        :aria-describedby="error ? `${inputId}-error` : undefined"
        @keydown.enter.prevent="applyLink"
      />
      <p v-if="error" :id="`${inputId}-error`" class="link-editor-popover__error" role="alert">
        {{ error }}
      </p>
      <div class="link-editor-popover__actions">
        <button type="button" class="link-editor-popover__action link-editor-popover__action--primary" @click="applyLink">
          {{ isEditing ? '更新' : '插入' }}
        </button>
        <button v-if="isEditing && mode === 'link'" type="button" class="link-editor-popover__action" @click="removeLink">移除</button>
        <button v-if="url" type="button" class="link-editor-popover__action" :title="copied ? '已复制' : '复制 URL'" @click="copyUrl">
          {{ copied ? '已复制' : '复制' }}
        </button>
        <button type="button" class="link-editor-popover__action" @click="closePopover">取消</button>
      </div>
    </div>
  </span>
</template>

<style scoped>
.link-editor-popover {
  position: relative;
  display: inline-flex;
}

.link-editor-popover__trigger,
.link-editor-popover__action {
  border: 0;
  cursor: pointer;
  font: inherit;
}

.link-editor-popover__trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 32px;
  height: 32px;
  padding: 0 var(--spacing-xs);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
}

.link-editor-popover__trigger:hover,
.link-editor-popover__trigger:focus-visible,
.link-editor-popover__trigger.active {
  background: var(--color-surface-3);
  color: var(--color-primary);
}

.link-editor-popover__panel {
  position: absolute;
  z-index: var(--z-popover, 1000);
  top: calc(100% + 8px);
  left: 0;
  width: min(320px, calc(100vw - 32px));
  padding: var(--spacing-md);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg-primary);
  box-shadow: var(--shadow-lg);
}

.link-editor-popover__label {
  display: block;
  margin-bottom: var(--spacing-xs);
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
}

.link-editor-popover__input {
  box-sizing: border-box;
  width: 100%;
  min-height: 36px;
  padding: 6px 9px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-size: var(--font-size-sm);
}

.link-editor-popover__input:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 1px;
}

.link-editor-popover__input[aria-invalid='true'] {
  border-color: var(--color-danger, #c0392b);
}

.link-editor-popover__error {
  margin: var(--spacing-xs) 0 0;
  color: var(--color-danger, #c0392b);
  font-size: var(--font-size-xs);
  line-height: 1.4;
}

.link-editor-popover__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-xs);
  margin-top: var(--spacing-sm);
}

.link-editor-popover__action {
  min-height: 30px;
  padding: 4px 9px;
  border-radius: var(--radius-sm);
  background: var(--color-surface-2);
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
}

.link-editor-popover__action:hover,
.link-editor-popover__action:focus-visible {
  background: var(--color-surface-3);
  color: var(--color-primary);
}

.link-editor-popover__action--primary {
  background: var(--color-primary);
  color: var(--color-on-primary, #fff);
}

.link-editor-popover__action--primary:hover,
.link-editor-popover__action--primary:focus-visible {
  background: var(--color-primary-dark, var(--color-primary));
  color: var(--color-on-primary, #fff);
}
</style>
