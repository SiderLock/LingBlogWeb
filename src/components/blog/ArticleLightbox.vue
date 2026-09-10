<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import { X, ZoomIn, ZoomOut } from '@lucide/vue';

/**
 * 正文图片放大层。
 *
 * 编辑型博客里长图/截图的细节读不清是常见痛点，而给 <img> 挂一个第三方 lightbox
 * 又过重。这里只做三件事：铺满视口的背板、点击图片在"适屏/原始尺寸"之间切换、
 * 空点击或 Esc 关闭。
 *
 * 关闭路径刻意做全：背板空点击、右上角按钮、Esc、浏览器后退（由父组件监听）。
 */
const props = defineProps<{
  open: boolean;
  src: string;
  alt?: string;
}>();

const emit = defineEmits<{ close: [] }>();

const isZoomed = ref(false);
const closeButton = ref<HTMLButtonElement | null>(null);
let restoreFocusTo: HTMLElement | null = null;
let previousOverflow = '';

function close() {
  emit('close');
}

function toggleZoom() {
  isZoomed.value = !isZoomed.value;
}

function handleKeydown(event: KeyboardEvent) {
  if (!props.open) return;
  if (event.key === 'Escape') {
    event.stopPropagation();
    close();
    return;
  }
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    toggleZoom();
  }
}

watch(() => props.open, (open) => {
  if (open) {
    isZoomed.value = false;
    restoreFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // 打开期间锁住底层滚动，避免"看图时页面还在滑"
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
}, { immediate: true });

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown, true);
  if (previousOverflow !== undefined) document.body.style.overflow = previousOverflow;
});

const caption = computed(() => (props.alt ?? '').trim());
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="article-lightbox"
      role="dialog"
      aria-modal="true"
      :aria-label="caption || '图片预览'"
      @click.self="close"
    >
      <div class="article-lightbox__bar">
        <span class="article-lightbox__caption">{{ caption || '图片预览' }}</span>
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
        <img
          class="article-lightbox__image"
          :src="src"
          :alt="alt ?? ''"
          decoding="async"
          @click.stop="toggleZoom"
        />
      </div>

      <p class="article-lightbox__hint">点击图片切换 适屏 / 原图 · 点击空白或按 Esc 关闭</p>
    </div>
  </Teleport>
</template>

<style scoped>
.article-lightbox {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: grid;
  grid-template-rows: auto 1fr auto;
  gap: 12px;
  padding: 18px clamp(14px, 3vw, 40px) 20px;
  background: color-mix(in srgb, var(--public-on-image-shadow, #14100c) 88%, transparent);
  -webkit-backdrop-filter: blur(10px) saturate(120%);
  backdrop-filter: blur(10px) saturate(120%);
  animation: lightbox-in 0.24s var(--ease-out-expo) both;
}

@keyframes lightbox-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.article-lightbox__bar {
  display: flex;
  align-items: center;
  gap: 16px;
  justify-content: space-between;
  color: #fff;
}

.article-lightbox__caption {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.82rem;
  opacity: 0.82;
}

.article-lightbox__tools {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
}

.article-lightbox__tool {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 12px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
  cursor: pointer;
  font: inherit;
  font-size: 0.78rem;
  transition: background-color 0.2s ease, border-color 0.2s ease;
}

.article-lightbox__tool:hover,
.article-lightbox__tool:focus-visible {
  background: rgba(255, 255, 255, 0.2);
  border-color: rgba(255, 255, 255, 0.5);
}

.article-lightbox__tool:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

.article-lightbox__stage {
  display: grid;
  place-items: center;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
}

.article-lightbox__image {
  max-width: 100%;
  max-height: 100%;
  border-radius: 10px;
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.5);
  cursor: zoom-in;
  animation: lightbox-image-in 0.3s var(--ease-out-expo) both;
}

.article-lightbox__stage--zoomed {
  place-items: start center;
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

.article-lightbox__hint {
  margin: 0;
  color: rgba(255, 255, 255, 0.62);
  font-size: 0.72rem;
  text-align: center;
}

@media (max-width: 768px) {
  .article-lightbox__tool span { display: none; }
  .article-lightbox__tool { padding: 0 10px; }
  .article-lightbox__hint { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  .article-lightbox,
  .article-lightbox__image { animation: none; }
}
</style>
