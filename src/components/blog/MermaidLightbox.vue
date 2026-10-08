<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import { Crosshair, Hand, X, ZoomIn, ZoomOut } from '@lucide/vue';
import {
  formatViewportTransform,
  panBy,
  resetViewport,
  zoomAtPointer,
  zoomByStep,
  type ViewportState,
} from '../../utils/mermaidViewport';

/**
 * Mermaid 图表放大层：滚轮/按钮缩放、拖拽平移、点选节点高亮。
 * 节点不做物理拖拽——mermaid 布局时把连线路径写死，挪节点会立刻扯断边。
 */

const props = defineProps<{
  open: boolean;
  /** 已渲染的 mermaid SVG 外层 HTML（从正文克隆） */
  svgHtml: string;
  /** 无障碍名称 */
  label?: string;
}>();

const emit = defineEmits<{ close: [] }>();

const dialogEl = ref<HTMLElement | null>(null);
const stageEl = ref<HTMLElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
const viewport = ref<ViewportState>(resetViewport());
const highlightId = ref<string | null>(null);
let restoreFocusTo: HTMLElement | null = null;
let previousOverflow = '';
let dragging = false;
let lastX = 0;
let lastY = 0;

const scaleLabel = computed(() => `${Math.round(viewport.value.scale * 100)}%`);
const transformStyle = computed(() => formatViewportTransform(viewport.value));

function close() {
  emit('close');
}

function applyZoom(direction: 1 | -1) {
  const stage = stageEl.value;
  const rect = stage?.getBoundingClientRect();
  const cx = rect ? rect.width / 2 : 0;
  const cy = rect ? rect.height / 2 : 0;
  const next = zoomByStep(viewport.value.scale, direction);
  viewport.value = zoomAtPointer(viewport.value, next, cx, cy, rect?.width ?? 0, rect?.height ?? 0);
}

function reset() {
  viewport.value = resetViewport();
  highlightId.value = null;
  clearNodeHighlight();
}

function onWheel(event: WheelEvent) {
  // 只在图表舞台上接管滚轮；默认翻页滚动仍交给文档
  if (!props.open) return;
  event.preventDefault();
  const rect = stageEl.value?.getBoundingClientRect();
  const next = zoomByStep(viewport.value.scale, event.deltaY < 0 ? 1 : -1);
  viewport.value = zoomAtPointer(
    viewport.value,
    next,
    event.clientX - (rect?.left ?? 0),
    event.clientY - (rect?.top ?? 0),
    rect?.width ?? 0,
    rect?.height ?? 0,
  );
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0) return;
  dragging = true;
  lastX = event.clientX;
  lastY = event.clientY;
  (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
}

function onPointerMove(event: PointerEvent) {
  if (!dragging) return;
  const dx = event.clientX - lastX;
  const dy = event.clientY - lastY;
  lastX = event.clientX;
  lastY = event.clientY;
  viewport.value = panBy(viewport.value, dx, dy);
}

function onPointerUp(event: PointerEvent) {
  dragging = false;
  (event.currentTarget as HTMLElement).releasePointerCapture?.(event.pointerId);
}

function clearNodeHighlight() {
  const root = stageEl.value;
  if (!root) return;
  root.querySelectorAll('.is-node-focus').forEach((el) => el.classList.remove('is-node-focus'));
  root.querySelectorAll('.is-node-dim').forEach((el) => el.classList.remove('is-node-dim'));
}

/** 点选 mermaid 节点：再点一次取消。只做视觉强调，不改布局。 */
function onStageClick(event: MouseEvent) {
  const target = event.target as Element | null;
  const node = target?.closest<SVGElement>('.node, [class*="node"]') ?? null;
  if (!node || !stageEl.value?.contains(node)) return;

  const id = node.id || node.getAttribute('class') || '';
  if (highlightId.value && highlightId.value === id) {
    highlightId.value = null;
    clearNodeHighlight();
    return;
  }
  highlightId.value = id;
  clearNodeHighlight();
  node.classList.add('is-node-focus');
  const svg = stageEl.value.querySelector('svg');
  svg?.querySelectorAll('.node, [class*="node"]').forEach((el) => {
    if (el !== node) el.classList.add('is-node-dim');
  });
}

function handleKeydown(event: KeyboardEvent) {
  if (!props.open) return;
  if (event.key === 'Escape') {
    event.stopPropagation();
    close();
    return;
  }
  if (event.key === '+' || event.key === '=') {
    event.preventDefault();
    applyZoom(1);
    return;
  }
  if (event.key === '-' || event.key === '_') {
    event.preventDefault();
    applyZoom(-1);
    return;
  }
  if (event.key === '0') {
    event.preventDefault();
    reset();
    return;
  }
  if (event.key === 'Tab') {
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
  () => props.open,
  (open) => {
    if (open) {
      viewport.value = resetViewport();
      highlightId.value = null;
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
    dragging = false;
  },
  { immediate: true },
);

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown, true);
  if (previousOverflow) document.body.style.overflow = previousOverflow;
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      ref="dialogEl"
      class="mermaid-lightbox"
      role="dialog"
      aria-modal="true"
      :aria-label="label || '图表预览'"
      @click.self="close"
    >
      <div class="mermaid-lightbox__bar">
        <span class="mermaid-lightbox__caption">
          图表预览
          <em class="mermaid-lightbox__scale">{{ scaleLabel }}</em>
        </span>
        <div class="mermaid-lightbox__tools">
          <button type="button" class="mermaid-lightbox__tool" aria-label="放大" @click="applyZoom(1)">
            <ZoomIn :size="17" aria-hidden="true" />
            <span>放大</span>
          </button>
          <button type="button" class="mermaid-lightbox__tool" aria-label="缩小" @click="applyZoom(-1)">
            <ZoomOut :size="17" aria-hidden="true" />
            <span>缩小</span>
          </button>
          <button type="button" class="mermaid-lightbox__tool" aria-label="重置视图" @click="reset">
            <Crosshair :size="17" aria-hidden="true" />
            <span>重置</span>
          </button>
          <button
            ref="closeButton"
            type="button"
            class="mermaid-lightbox__tool mermaid-lightbox__tool--close"
            aria-label="关闭预览"
            @click="close"
          >
            <X :size="17" aria-hidden="true" />
            <span>关闭</span>
          </button>
        </div>
      </div>

      <div
        ref="stageEl"
        class="mermaid-lightbox__stage"
        :class="{ 'is-dragging': dragging }"
        @wheel.prevent="onWheel"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
        @click="onStageClick"
      >
        <div class="mermaid-lightbox__canvas" :style="{ transform: transformStyle }" v-html="svgHtml"></div>
      </div>

      <p class="mermaid-lightbox__hint">
        <Hand :size="13" aria-hidden="true" />
        拖拽平移 · 滚轮/按钮缩放 · 点击节点高亮 · 0 重置 · Esc 关闭
      </p>
    </div>
  </Teleport>
</template>

<style scoped>
.mermaid-lightbox {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal, 1400);
  display: flex;
  flex-direction: column;
  background: color-mix(in srgb, #0b1020 78%, transparent);
  animation: mermaid-lb-in 0.24s var(--ease-out-expo) both;
}

@keyframes mermaid-lb-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.mermaid-lightbox__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
  color: #f4f1ea;
}

.mermaid-lightbox__caption {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font: 500 0.86rem/1.4 var(--font-family-mono);
  opacity: 0.92;
}

.mermaid-lightbox__scale {
  font-style: normal;
  opacity: 0.72;
  letter-spacing: 0.06em;
  min-width: 3.2em;
  text-align: right;
}

.mermaid-lightbox__tools {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.mermaid-lightbox__tool {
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
  transition: background 0.2s ease, border-color 0.2s ease, scale var(--press-out, 0.22s) var(--ease-spring);
}

.mermaid-lightbox__tool:hover {
  background: rgba(255, 255, 255, 0.16);
  border-color: rgba(255, 255, 255, 0.32);
}

.mermaid-lightbox__tool:active {
  scale: 0.96;
}

.mermaid-lightbox__stage {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  cursor: grab;
  touch-action: none;
  background:
    radial-gradient(circle at 50% 20%, rgba(255, 255, 255, 0.05), transparent 55%),
    rgba(8, 12, 22, 0.35);
}

.mermaid-lightbox__stage.is-dragging {
  cursor: grabbing;
}

.mermaid-lightbox__canvas {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  transform-origin: center center;
  will-change: transform;
  padding: 24px;
  box-sizing: border-box;
}

.mermaid-lightbox__canvas :deep(svg) {
  max-width: min(1200px, 100%);
  max-height: min(78vh, 100%);
  width: auto !important;
  height: auto !important;
  filter: drop-shadow(0 18px 40px rgba(0, 0, 0, 0.35));
  overflow: visible;
}

/* 节点点选强调：只动透明度/描边，不改布局 */
.mermaid-lightbox__canvas :deep(.is-node-focus) {
  filter: drop-shadow(0 0 10px rgba(245, 158, 66, 0.55));
}

.mermaid-lightbox__canvas :deep(.is-node-focus rect),
.mermaid-lightbox__canvas :deep(.is-node-focus polygon),
.mermaid-lightbox__canvas :deep(.is-node-focus circle),
.mermaid-lightbox__canvas :deep(.is-node-focus path) {
  stroke-width: 2.5px !important;
}

.mermaid-lightbox__canvas :deep(.is-node-dim) {
  opacity: 0.28;
}

.mermaid-lightbox__hint {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin: 0;
  padding: 10px 18px 18px;
  text-align: center;
  color: rgba(244, 241, 234, 0.72);
  font: 500 0.78rem/1.5 var(--font-family-mono);
}

@media (max-width: 768px) {
  .mermaid-lightbox__tool span {
    display: none;
  }
  .mermaid-lightbox__tools {
    gap: 6px;
  }
  .mermaid-lightbox__hint {
    font-size: 0.7rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .mermaid-lightbox,
  .mermaid-lightbox__tool {
    animation: none;
    transition: none;
  }
}
</style>
