<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useMotionLifecycle } from '../../composables/useMotionLifecycle';
import { highlightText } from '../../utils/pageCopy';

interface Props {
  text: string;
  highlight?: string;
  variant?: 'hero' | 'about' | 'blog' | 'friends' | 'chronicle';
  /** 首页在目标轨落定后激活；独立使用时由视口控制。 */
  active?: boolean;
  /** 关闭自动播放时保持可读，可通过暴露的 play() 重播。 */
  auto?: boolean;
  /** 顶栏按钮内使用行内语义，避免在按钮中嵌套块级元素。 */
  inline?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'hero',
  active: true,
  auto: true,
});
const lifecycle = useMotionLifecycle();
lifecycle.start();

const rootRef = ref<HTMLElement | null>(null);
const inView = ref(false);
const manualPlay = ref(false);
const replay = ref(0);
const chars = computed(() => Array.from(props.text));
const highlightedChars = computed(() =>
  highlightText(props.text, props.highlight ?? '').flatMap(segment =>
    Array.from(segment.text, () => segment.highlighted),
  ),
);
const requested = computed(() => props.auto || manualPlay.value);
const playing = computed(() =>
  requested.value && props.active && inView.value && !lifecycle.reducedMotion.value,
);
const pending = computed(() => requested.value && !playing.value && !lifecycle.reducedMotion.value);
const staggerMs = computed(() => props.variant === 'about' ? 90 : props.variant === 'chronicle' ? 80 : 70);
const tailDelay = computed(() => Math.max(0, chars.value.length - 1) * staggerMs.value);
const sceneStyle = computed(() => ({
  '--poem-finish-delay': (tailDelay.value + 270) + 'ms',
  '--poem-tail-delay': (tailDelay.value + 120) + 'ms',
}));
let observer: IntersectionObserver | undefined;

function play() {
  manualPlay.value = true;
  replay.value += 1;
}

defineExpose({ play });

onMounted(() => {
  if (typeof IntersectionObserver === 'undefined' || !rootRef.value) {
    inView.value = true;
    return;
  }
  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      inView.value = entry.isIntersecting && entry.intersectionRatio >= 0.35;
    }
  }, { threshold: [0, 0.35] });
  // 保持观察：离开再回来可以重播。预挂载和跨轨掠过不会消耗分镜。
  observer.observe(rootRef.value);
});

onUnmounted(() => observer?.disconnect());

function charClass(index: number) {
  const char = chars.value[index];
  return {
    'poem-char--highlight': highlightedChars.value[index],
    'poem-char--feather': props.variant === 'hero' && char === '翎',
    'poem-char--err': props.variant === 'blog' && (char === '报' || char === '错'),
    'poem-char--scent': props.variant === 'blog' && char === '香',
    'poem-char--lamp': props.variant === 'friends' && ['灯', '窗', '明'].includes(char),
    'poem-char--book': props.variant === 'chronicle' && char === '书',
  };
}

function charStyle(index: number) {
  const char = chars.value[index];
  const linger = (props.variant === 'hero' && char === '翎') || (props.variant === 'blog' && char === '香');
  return { '--char-delay': (index * staggerMs.value + (linger ? 120 : 0)) + 'ms' };
}
</script>

<template>
  <component
    :is="inline ? 'span' : 'div'"
    ref="rootRef"
    class="poem-lead"
    :class="[
      'poem-lead--' + variant,
      {
        'is-playing': playing,
        'is-pending': pending,
        'is-reduced': lifecycle.reducedMotion.value,
        'is-paused': !lifecycle.documentVisible.value,
      },
    ]"
  >
    <span class="poem-readable">{{ text }}</span>
    <span :key="variant + ':' + text + ':' + replay" class="poem-scene" :style="sceneStyle" aria-hidden="true">
      <span class="poem-text">
        <span v-for="(ch, i) in chars" :key="i" class="poem-char" :class="charClass(i)" :style="charStyle(i)">{{ ch }}</span>
        <span v-if="variant === 'about'" class="poem-caret">_</span>
      </span>
      <template v-if="variant === 'hero'">
        <span class="poem-sea"></span>
        <span class="poem-wake"></span>
      </template>
      <template v-else-if="variant === 'about'">
        <span class="poem-sheen"><i></i></span>
        <span class="poem-wind"><i></i><i></i><i></i></span>
      </template>
      <span v-else-if="variant === 'blog'" class="poem-ink"><i></i><i></i></span>
      <span v-else-if="variant === 'friends'" class="poem-lamps">
        <svg viewBox="0 0 100 24" preserveAspectRatio="none">
          <line x1="8" y1="16" x2="48" y2="5" pathLength="1" />
          <line x1="48" y1="5" x2="92" y2="17" pathLength="1" />
          <line x1="8" y1="16" x2="92" y2="17" pathLength="1" />
        </svg>
        <i></i><i></i><i></i>
      </span>
      <template v-else-if="variant === 'chronicle'">
        <span class="poem-string"></span>
        <span class="poem-book-mark"></span>
      </template>
    </span>
  </component>
</template>

<style scoped>
.poem-lead {
  --poem-gold: #bb8749;
  position: relative;
  display: inline-block;
  max-width: 100%;
  font-family: var(--font-family-display-serif);
  font-size: clamp(1.05rem, 1.5vw, 1.25rem);
  font-weight: 500;
  letter-spacing: 0.22em;
  line-height: 1.65;
  color: var(--text-main);
}

.poem-readable {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.poem-scene {
  position: relative;
  display: inline-block;
  max-width: 100%;
  isolation: isolate;
}

.poem-text {
  position: relative;
  z-index: 1;
  white-space: pre-wrap;
}

.poem-char {
  --poem-duration: 720ms;
  position: relative;
  display: inline-block;
  transform-origin: center 65%;
}

.is-pending .poem-char { opacity: 0; }
.poem-char--highlight {
  text-decoration: underline;
  text-decoration-color: color-mix(in srgb, var(--color-primary) 58%, transparent);
  text-decoration-thickness: 0.08em;
  text-underline-offset: 0.18em;
}
.is-playing .poem-char {
  animation: poem-rise var(--poem-duration) linear var(--char-delay) both;
}

/* 先到位，轻过冲，再落稳；位移按字高缩放，保持导语与实验台的相同比例。 */
@keyframes poem-rise {
  0% { opacity: 0; transform: translateY(0.65em); }
  42% { opacity: 1; transform: translateY(-0.08em); }
  68% { transform: translateY(0.025em); }
  100% { opacity: 1; transform: none; }
}

.poem-sea, .poem-wake, .poem-sheen, .poem-wind, .poem-ink,
.poem-lamps, .poem-string, .poem-book-mark {
  position: absolute;
  pointer-events: none;
  z-index: 0;
}

/* 欢迎：海面起字 → 轻翎回落 → 一圈余波。 */
.poem-lead--hero { letter-spacing: 0.28em; color: var(--text-muted); }
.is-playing .poem-char--feather {
  --poem-duration: 1100ms;
  animation-name: poem-feather;
}
@keyframes poem-feather {
  0% { opacity: 0; transform: translate(-0.12em, -1.05em) rotate(-12deg); }
  38% { opacity: 1; transform: translate(0.035em, 0.14em) rotate(5deg); }
  62% { transform: translate(-0.015em, -0.05em) rotate(-2deg); }
  82% { transform: translateY(0.015em) rotate(0.6deg); }
  100% { opacity: 1; transform: none; }
}
.poem-sea {
  --poem-duration: 1000ms;
  inset: auto 0.2em 0.1em;
  height: 1px;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--color-primary) 45%, transparent), transparent);
  opacity: 0;
}
.is-playing .poem-sea { animation: poem-sea var(--poem-duration) var(--ease-out-expo) both; }
@keyframes poem-sea {
  from { opacity: 0; transform: scaleX(0.2); }
  to { opacity: 0.5; transform: scaleX(1); }
}
.poem-wake {
  --poem-duration: 1500ms;
  left: 12%;
  right: 12%;
  bottom: -0.23em;
  height: 0.55em;
  border: 1px solid color-mix(in srgb, var(--color-primary) 42%, transparent);
  border-radius: 50%;
  opacity: 0;
}
.is-playing .poem-wake { animation: poem-wake var(--poem-duration) var(--ease-out-expo) var(--poem-tail-delay) both; }
@keyframes poem-wake {
  0% { opacity: 0; transform: scale(0.35, 0.4); }
  30% { opacity: 0.65; }
  100% { opacity: 0; transform: scale(1.12, 1); }
}

/* 档案：90ms 敲字与浅角翻折，末字到位才扫过细金流光。 */
.poem-lead--about .poem-scene { perspective: 800px; }
.poem-lead--about .poem-char { --poem-duration: 650ms; }
.poem-lead--about.is-playing .poem-char {
  animation-name: poem-fold;
  animation-timing-function: cubic-bezier(0.2, 0.9, 0.25, 1.05);
}
@keyframes poem-fold {
  0% { opacity: 0; transform: rotateY(48deg) translateZ(-0.3em); }
  35% { opacity: 1; color: #52768e; text-shadow: 0 0 0.4em rgb(100 140 180 / 0.24); }
  100% { opacity: 1; transform: none; color: inherit; text-shadow: none; }
}
.poem-caret {
  --poem-duration: var(--poem-finish-delay);
  display: inline-block;
  width: 0;
  font: 0.85em var(--font-family-mono);
  letter-spacing: 0;
  color: var(--poem-gold);
  opacity: 0;
}
.is-playing .poem-caret { animation: poem-caret var(--poem-duration) steps(1) both; }
@keyframes poem-caret {
  0%, 40%, 80% { opacity: 1; }
  20%, 60%, 100% { opacity: 0; }
}
.poem-sheen {
  inset: 15% 0;
  overflow: hidden;
}
.poem-sheen i {
  --poem-duration: 850ms;
  display: block;
  width: 35%;
  height: 100%;
  background: linear-gradient(105deg, transparent 20%, color-mix(in srgb, var(--poem-gold) 28%, transparent), transparent 80%);
  opacity: 0;
}
.is-playing .poem-sheen i { animation: poem-sheen var(--poem-duration) var(--ease-out-expo) var(--poem-finish-delay) both; }
@keyframes poem-sheen {
  0% { opacity: 0; transform: translateX(-100%) skewX(-18deg); }
  18% { opacity: 1; }
  100% { opacity: 0; transform: translateX(330%) skewX(-18deg); }
}
.poem-wind {
  inset: -0.15em 0;
  overflow: hidden;
}
.poem-wind i {
  --poem-duration: 950ms;
  position: absolute;
  left: 0;
  top: 10%;
  width: 18%;
  height: 1px;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--poem-gold) 55%, transparent), transparent);
  opacity: 0;
}
.poem-wind i:nth-child(2) { top: 90%; --wind-delay: 80ms; }
.poem-wind i:nth-child(3) { top: 66%; --wind-delay: 150ms; }
.is-playing .poem-wind i {
  animation: poem-wind var(--poem-duration) linear calc(var(--poem-finish-delay) + var(--wind-delay, 0ms)) both;
}
@keyframes poem-wind {
  0% { opacity: 0; transform: translateX(-100%); }
  16% { opacity: 0.7; }
  100% { opacity: 0; transform: translateX(650%); }
}

/* 博客：字面保持清晰，纸面洇墨；报错淡红划过，余香最后呼吸一次。 */
.poem-lead--blog { letter-spacing: 0.18em; }
.is-playing .poem-char--err::after {
  --poem-duration: 280ms;
  content: '';
  position: absolute;
  left: 0;
  right: 0.18em;
  top: 52%;
  height: 1px;
  background: #c45c5c;
  transform-origin: left;
  animation: poem-error-line var(--poem-duration) ease-out calc(var(--char-delay) + 160ms) both;
}
.is-playing .poem-char--err {
  --poem-duration: 720ms, 280ms;
  animation: poem-rise 720ms linear var(--char-delay) both,
    poem-error 280ms ease-out calc(var(--char-delay) + 160ms) forwards;
}
@keyframes poem-error {
  0%, 35% { color: #c45c5c; }
  100% { color: inherit; }
}
@keyframes poem-error-line {
  0% { opacity: 0; transform: scaleX(0); }
  30% { opacity: 0.55; transform: scaleX(1); }
  100% { opacity: 0; transform: scaleX(1); }
}
.is-playing .poem-char--scent {
  --poem-duration: 850ms, 1000ms;
  animation: poem-rise 850ms linear var(--char-delay) both,
    poem-scent 1000ms ease-in-out calc(var(--char-delay) + 420ms) forwards;
}
@keyframes poem-scent {
  0%, 100% { scale: 1; }
  45% { scale: 1.035; color: var(--color-primary-dark); }
}
.poem-ink { inset: -0.4em 0; overflow: hidden; }
.poem-ink i {
  --poem-duration: 1400ms;
  position: absolute;
  left: 7%;
  top: 0;
  width: 53%;
  height: 100%;
  border-radius: 46% 54% 52% 48% / 48% 42% 58% 52%;
  background:
    radial-gradient(ellipse at 35% 35%, color-mix(in srgb, var(--text-main) 16%, transparent), transparent 58%),
    radial-gradient(ellipse at 65% 62%, color-mix(in srgb, var(--text-main) 10%, transparent), transparent 66%);
  opacity: 0;
}
.poem-ink i:nth-child(2) {
  left: 47%;
  width: 50%;
  background: radial-gradient(ellipse, color-mix(in srgb, var(--poem-gold) 20%, transparent), transparent 70%);
  --ink-delay: 150ms;
}
.is-playing .poem-ink i { animation: poem-ink var(--poem-duration) var(--ease-out-expo) var(--ink-delay, 0ms) both; }
@keyframes poem-ink {
  0% { opacity: 0; transform: scale(0.25); }
  45% { opacity: 1; transform: scale(1.05); }
  100% { opacity: 0.45; transform: scale(1.35); }
}

/* 友链：三盏灯在文字下方组成拓扑，避免光点直接压在笔画上。 */
.is-playing .poem-char--lamp {
  --poem-duration: 720ms, 650ms;
  animation: poem-rise 720ms linear var(--char-delay) both,
    poem-lamp 650ms ease-out calc(var(--char-delay) + 180ms) forwards;
}
@keyframes poem-lamp {
  0%, 100% { text-shadow: none; }
  40% { text-shadow: 0 0 0.5em color-mix(in srgb, var(--poem-gold) 55%, transparent); }
}
.poem-lamps {
  left: 0;
  right: 0.22em;
  bottom: -0.42em;
  height: 0.75em;
}
.poem-lamps svg { position: absolute; width: 100%; height: 100%; overflow: visible; }
.poem-lamps line {
  --poem-duration: 800ms;
  stroke: color-mix(in srgb, var(--poem-gold) 50%, transparent);
  stroke-width: 0.7;
  vector-effect: non-scaling-stroke;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  opacity: 0;
}
.is-playing .poem-lamps line { animation: poem-link var(--poem-duration) var(--ease-out-expo) 350ms both; }
.is-playing .poem-lamps line:nth-child(2) { animation-delay: 500ms; }
.is-playing .poem-lamps line:nth-child(3) { animation-delay: 650ms; }
@keyframes poem-link {
  from { opacity: 0; stroke-dashoffset: 1; }
  to { opacity: 0.65; stroke-dashoffset: 0; }
}
.poem-lamps i {
  --poem-duration: 700ms;
  position: absolute;
  left: 8%;
  top: 67%;
  width: 0.18em;
  height: 0.18em;
  margin: -0.09em;
  border-radius: 50%;
  background: var(--poem-gold);
  box-shadow: 0 0 0.45em color-mix(in srgb, var(--poem-gold) 45%, transparent);
  opacity: 0;
}
.poem-lamps i:nth-of-type(2) { left: 48%; top: 21%; --lamp-delay: 280ms; }
.poem-lamps i:nth-of-type(3) { left: 92%; top: 71%; --lamp-delay: 440ms; }
.is-playing .poem-lamps i { animation: poem-node var(--poem-duration) var(--ease-spring) var(--lamp-delay, 120ms) both; }
@keyframes poem-node {
  0% { opacity: 0; transform: scale(0.3); }
  60% { opacity: 1; transform: scale(1.25); }
  100% { opacity: 0.8; transform: scale(1); }
}

/* 编年史：先拨弦，再叠字，书页沿横轴合拢。 */
.poem-lead--chronicle { letter-spacing: 0.24em; }
.poem-lead--chronicle .poem-scene { perspective: 700px; }
.poem-lead--chronicle.is-playing .poem-char { animation-name: poem-stack; }
@keyframes poem-stack {
  0% { opacity: 0; transform: translateY(-0.85em); }
  56% { opacity: 1; transform: translateY(0.1em); }
  78% { transform: translateY(-0.025em); }
  100% { opacity: 1; transform: none; }
}
.poem-lead--chronicle.is-playing .poem-char--book {
  --poem-duration: 900ms;
  animation-name: poem-book;
}
@keyframes poem-book {
  0% { opacity: 0; transform: rotateX(-50deg) scale(1.1); }
  55% { opacity: 1; transform: rotateX(8deg) scale(0.98); }
  78% { transform: rotateX(-2deg) scale(1.005); }
  100% { opacity: 1; transform: none; }
}
.poem-string {
  --poem-duration: 1000ms;
  inset: 0.1em 0.2em auto 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--poem-gold), transparent);
  transform-origin: left;
  opacity: 0;
}
.is-playing .poem-string { animation: poem-pluck var(--poem-duration) ease-out both; }
@keyframes poem-pluck {
  0% { opacity: 0; transform: scaleX(0.2); }
  30% { opacity: 0.65; transform: scaleX(1); }
  46% { transform: translateY(-0.14em); }
  62% { transform: translateY(0.1em); }
  78% { transform: translateY(-0.04em); }
  100% { opacity: 0.35; transform: none; }
}
.poem-book-mark {
  --poem-duration: 650ms;
  right: 0.24em;
  bottom: 0;
  width: 0.9em;
  height: 0.16em;
  border: 1px solid color-mix(in srgb, var(--poem-gold) 45%, transparent);
  border-radius: 1px;
  transform-origin: bottom;
  opacity: 0;
}
.is-playing .poem-book-mark { animation: poem-book-mark var(--poem-duration) var(--ease-out-expo) var(--poem-tail-delay) both; }
@keyframes poem-book-mark {
  0% { opacity: 0; transform: rotateX(-60deg) translateY(-0.25em); }
  60% { opacity: 0.7; transform: rotateX(8deg); }
  100% { opacity: 0.5; transform: none; }
}

/* 隐藏标签页只暂停进度；减少动态效果即时落到可读终态。 */
.is-paused *, .is-paused *::after { animation-play-state: paused !important; }
.is-reduced .poem-char { opacity: 1; transform: none; animation: none !important; }
.is-reduced .poem-char::after { animation: none !important; opacity: 0; }
.is-reduced :is(.poem-caret, .poem-sea, .poem-wake, .poem-sheen, .poem-wind, .poem-ink, .poem-lamps, .poem-string, .poem-book-mark) {
  display: none;
}
@media (max-width: 768px) {
  /* 全局的 0.8s 移动端规则不能把 280ms 划红和 1.5s 余波拉成同一拍。 */
  .poem-lead *, .poem-lead *::after { animation-duration: var(--poem-duration, 720ms) !important; }
  .poem-wind { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .poem-lead *, .poem-lead *::after { animation: none !important; }
  .poem-char { opacity: 1 !important; transform: none !important; }
  .poem-caret, .poem-sea, .poem-wake, .poem-sheen, .poem-wind, .poem-ink, .poem-lamps, .poem-string, .poem-book-mark { display: none; }
}
</style>
