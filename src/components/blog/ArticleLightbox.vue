<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from '@lucide/vue';

/**
 * 正文图片放大层。
 *
 * 编辑型博客里长图/截图的细节读不清是常见痛点，而给 <img> 挂一个第三方 lightbox
 * 又过重。这里做四件事：铺满视口的背板、适屏/原图切换、同文多图 ←/→ 序列、
 * 焦点圈在对话框内。空点击或 Esc 关闭。
 */
export interface LightboxImage {
  src: string;
  alt?: string;
}

const props = defineProps<{
  open: boolean;
  /** 兼容旧调用：单图 */
  src?: string;
  alt?: string;
  /** 同文多图序列；缺省时退化为 [src] */
  images?: LightboxImage[];
  /** 初始下标（受控/非受控混合：父传 initialIndex，内部自己游走） */
  initialIndex?: number;
}>();

const emit = defineEmits<{ close: [] }>();

const isZoomed = ref(false);
const currentIndex = ref(0);
const closeButton = ref<HTMLButtonElement | null>(null);
const dialogEl = ref<HTMLElement | null>(null);
let restoreFocusTo: HTMLElement | null = null;
let previousOverflow = '';

const imageList = computed<LightboxImage[]>(() => {
  if (props.images?.length) return props.images;
  if (props.src) return [{ src: props.src, alt: props.alt ?? '' }];
  return [];
});

const currentImage = computed(() => imageList.value[currentIndex.value] ?? imageList.value[0] ?? null);
const hasMultiple = computed(() => imageList.value.length > 1);
const caption = computed(() => (currentImage.value?.alt ?? '').trim());

function close() {
  emit('close');
}

function toggleZoom() {
  isZoomed.value = !isZoomed.value;
}

function step(delta: number) {
  const total = imageList.value.length;
  if (total <= 1) return;
  currentIndex.value = (currentIndex.value + delta + total) % total;
  isZoomed.value = false;
}

function handleKeydown(event: KeyboardEvent) {
  if (!props.open) return;
  if (event.key === 'Escape') {
    event.stopPropagation();
    close();
    return;
  }
  if (event.key === 'Enter' || event.key === ' ') {
    if (event.target instanceof Element && event.target.closest('button, a[href], input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    toggleZoom();
    return;
  }
  if (event.key === 'ArrowLeft') {
    event.preventDefault();
    step(-1);
    return;
  }
  if (event.key === 'ArrowRight') {
    event.preventDefault();
    step(1);
    return;
  }
  if (event.key === 'Tab') {
    // 简易焦点陷阱：Tab 圈在对话框内
    const root = dialogEl.value;
    if (!root) return;
    const focusable = root.querySelectorAll<HTMLElement>('button, [href], [tabindex]:not([tabindex="-1"])');
    if (!focusable.length) return;
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
}

watch(
  () => [props.open, props.initialIndex, props.src] as const,
  ([open, initialIndex]) => {
    if (open) {
      isZoomed.value = false;
      currentIndex.value = Math.min(Math.max(initialIndex ?? 0, 0), Math.max(0, imageList.value.length - 1));
      restoreFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      document.addEventListener('keydown', handleKeydown, true);
      void nextTick(() => closeButton.value?.focus());
      return;
    }
    document.removeEventListener('keydown', handleKeydown, true);
    document.body.style.overflow = previousOverflow;
    restoreFocusTo?.focus?.();
    restoreFocusTo = null;
  },
  { immediate: true },
);

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown, true);
  if (previousOverflow !== undefined) document.body.style.overflow = previousOverflow;
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      ref="dialogEl"
      class="article-lightbox"
      role="dialog"
      aria-modal="true"
      :aria-label="caption || '图片预览'"
      @click.self="close"
    >
      <div class="article-lightbox__bar">
        <span class="article-lightbox__caption">
          {{ caption || '图片预览' }}
          <em v-if="hasMultiple" class="article-lightbox__counter">{{ currentIndex + 1 }} / {{ imageList.length }}</em>
        </span>
        <div class="article-lightbox__tools">
          <button
            type="button"
            class="article-lightbox__tool"
            :aria-pressed="isZoomed"
            :aria-label="isZoomed ? '缩小到适屏' : '放大到原始尺寸'"
            @click="toggleZoom"
          >
            <ZoomOut v-if="isZoomed" :size="17" aria-hidden="true" />
            <ZoomIn v-else :size="17" aria-hidden="true" />
            <span>{{ isZoomed ? '适屏' : '原图' }}</span>
          </button>
          <button
            ref="closeButton"
            type="button"
            class="article-lightbox__tool article-lightbox__tool--close"
            aria-label="关闭预览"
            @click="close"
          >
            <X :size="17" aria-hidden="true" />
            <span>关闭</span>
          </button>
        </div>
      </div>

      <div class="article-lightbox__stage" :class="{ 'article-lightbox__stage--zoomed': isZoomed }">
        <button
          v-if="hasMultiple"
          type="button"
          class="article-lightbox__nav article-lightbox__nav--prev"
          aria-label="上一张"
          @click.stop="step(-1)"
        >
          <ChevronLeft :size="22" aria-hidden="true" />
        </button>
        <img
          v-if="currentImage"
          class="article-lightbox__image"
          :src="currentImage.src"
          :alt="currentImage.alt ?? ''"
          decoding="async"
          @click.stop="toggleZoom"
        />
        <button
          v-if="hasMultiple"
          type="button"
          class="article-lightbox__nav article-lightbox__nav--next"
          aria-label="下一张"
          @click.stop="step(1)"
        >
          <ChevronRight :size="22" aria-hidden="true" />
        </button>
      </div>

      <p class="article-lightbox__hint">
        点击图片切换 适屏 / 原图
        <template v-if="hasMultiple"> · ←/→ 切换图片</template>
        · 点击空白或按 Esc 关闭
      </p>
    </div>
  </Teleport>
</template>

<style scoped>
.article-lightbox {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal, 1400);
  display: flex;
  flex-direction: column;
  background: color-mix(in srgb, #0b1020 72%, transparent);
  animation: lightbox-in 0.24s var(--ease-out-expo) both;
}

@keyframes lightbox-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.article-lightbox__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
  color: #f4f1ea;
}

.article-lightbox__caption {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  font: 500 0.86rem/1.4 var(--font-family-mono);
  opacity: 0.92;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.article-lightbox__counter {
  font-style: normal;
  opacity: 0.7;
  letter-spacing: 0.06em;
}

.article-lightbox__tools {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

.article-lightbox__tool {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  color: #f4f1ea;
  cursor: pointer;
  font: 600 0.78rem/1 var(--font-family-mono);
  transition: background 0.2s ease, border-color 0.2s ease;
}

.article-lightbox__tool:hover {
  background: rgba(255, 255, 255, 0.16);
  border-color: rgba(255, 255, 255, 0.32);
}

.article-lightbox__stage {
  position: relative;
  flex: 1;
  min-height: 0;
  display: grid;
  place-items: center;
  overflow: auto;
  padding: 8px 56px 18px;
}

.article-lightbox__image {
  max-width: min(1100px, 100%);
  max-height: 100%;
  border-radius: 10px;
  box-shadow: 0 18px 60px rgba(0, 0, 0, 0.35);
  cursor: zoom-in;
  animation: lightbox-image-in 0.3s var(--ease-out-expo) both;
}

.article-lightbox__stage--zoomed .article-lightbox__image {
  max-width: none;
  max-height: none;
  cursor: zoom-out;
}

@keyframes lightbox-image-in {
  from { opacity: 0; transform: scale(0.97); }
  to { opacity: 1; transform: none; }
}

.article-lightbox__nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 999px;
  background: rgba(12, 16, 28, 0.42);
  color: #f4f1ea;
  cursor: pointer;
}

.article-lightbox__nav--prev { left: 10px; }
.article-lightbox__nav--next { right: 10px; }
.article-lightbox__nav:hover { background: rgba(255, 255, 255, 0.14); }

.article-lightbox__hint {
  margin: 0;
  padding: 10px 18px 18px;
  text-align: center;
  color: rgba(244, 241, 234, 0.72);
  font: 500 0.78rem/1.5 var(--font-family-mono);
}

@media (max-width: 768px) {
  .article-lightbox__tool span { display: none; }
  .article-lightbox__stage { padding-inline: 12px; }
  .article-lightbox__nav { width: 36px; height: 36px; }
}

@media (prefers-reduced-motion: reduce) {
  .article-lightbox,
  .article-lightbox__image {
    animation: none;
  }
}
</style>
