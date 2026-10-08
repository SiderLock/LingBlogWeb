<script setup lang="ts">
/**
 * 诗行导语：按意象分镜的入场动效，配色与缓动全部走设计令牌。
 * variant 对应五句定稿诗，不要混用实验室里的深底霓虹气质。
 */
import { computed, onMounted, onUnmounted, ref } from 'vue';

interface Props {
  text: string;
  variant?: 'hero' | 'about' | 'blog' | 'friends' | 'chronicle';
  /** 手动控制播放；默认挂载后自动播一次 */
  auto?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'hero',
  auto: true,
});

const chars = computed(() => Array.from(props.text));
const rootRef = ref<HTMLElement | null>(null);
const playing = ref(false);
const reduced = ref(false);

let observer: IntersectionObserver | undefined;
let playTimer: ReturnType<typeof setTimeout> | undefined;

function play() {
  playing.value = false;
  void Promise.resolve().then(() => {
    playing.value = true;
  });
}

onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced.value || !props.auto) {
    playing.value = true;
    return;
  }
  // 首页轨道用 v-show / is-shown，隐藏轨 IO 可能永不触发。
  // 默认挂载后即播；若在视口内则立刻播，否则稍候兜底播一次，避免字永久 opacity:0。
  play();
  if (typeof IntersectionObserver === 'undefined' || !rootRef.value) return;
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        play();
        observer?.disconnect();
        observer = undefined;
      }
    },
    { threshold: 0.2 }
  );
  observer.observe(rootRef.value);
});

onUnmounted(() => {
  observer?.disconnect();
  observer = undefined;
  if (playTimer) clearTimeout(playTimer);
});

function charClass(index: number) {
  const v = props.variant;
  const last = index === chars.value.length - 1;
  return {
    'poem-char': true,
    'poem-char--feather': v === 'hero' && last,
    'poem-char--fold': v === 'about',
    'poem-char--err': v === 'blog' && (chars.value[index] === '报' || chars.value[index] === '错'),
    'poem-char--scent': v === 'blog' && last,
    'poem-char--lamp':
      v === 'friends' &&
      (chars.value[index] === '灯' || chars.value[index] === '窗' || chars.value[index] === '明'),
    'poem-char--stack': v === 'chronicle' && !last,
    'poem-char--book': v === 'chronicle' && last,
  };
}

function charStyle(index: number) {
  return { '--char-delay': `${index * 70}ms` };
}
</script>

<template>
  <div
    ref="rootRef"
    class="poem-lead"
    :class="[`poem-lead--${variant}`, { 'is-playing': playing, 'is-reduced': reduced }]"
    :aria-label="text"
  >
    <span
      v-for="(ch, i) in chars"
      :key="`${i}-${ch}`"
      class="poem-char"
      :class="charClass(i)"
      :style="charStyle(i)"
      aria-hidden="true"
      >{{ ch }}</span
    >
    <span v-if="variant === 'about'" class="poem-caret" aria-hidden="true">_</span>
    <span v-if="variant === 'hero'" class="poem-wake" aria-hidden="true"></span>
    <span v-if="variant === 'blog'" class="poem-ink" aria-hidden="true"></span>
    <span v-if="variant === 'friends'" class="poem-lamps" aria-hidden="true">
      <i></i><i></i><i></i>
    </span>
  </div>
</template>

<style scoped>
.poem-lead {
  position: relative;
  display: inline-block;
  font-family: var(--font-family-display-serif);
  font-weight: 500;
  letter-spacing: 0.22em;
  line-height: 1.45;
  color: var(--text-main);
}

.poem-char {
  display: inline-block;
  opacity: 0;
  transform: translateY(8px);
}

.poem-lead.is-playing .poem-char {
  animation: poem-ch-in 0.55s var(--ease-out-expo) var(--char-delay, 0ms) both;
}

.poem-lead.is-reduced .poem-char {
  opacity: 1;
  transform: none;
  animation: none;
}

@keyframes poem-ch-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

/* ===== 站题 · 沧海轻翎 ===== */
.poem-lead--hero {
  letter-spacing: 0.28em;
  color: var(--text-muted);
}
.poem-lead--hero.is-playing .poem-char {
  animation-name: poem-rise-sea;
}
.poem-lead--hero.is-playing .poem-char--feather {
  animation-name: poem-feather;
  animation-duration: 0.72s;
  animation-timing-function: var(--ease-spring);
}
@keyframes poem-rise-sea {
  from {
    opacity: 0;
    transform: translateY(14px);
    filter: blur(4px);
  }
  to {
    opacity: 1;
    transform: none;
    filter: none;
  }
}
@keyframes poem-feather {
  0% {
    opacity: 0;
    transform: translateY(-22px) rotate(-10deg) scale(1.12);
  }
  55% {
    opacity: 1;
    transform: translateY(3px) rotate(2deg) scale(1.02);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}
.poem-wake {
  position: absolute;
  left: 20%;
  right: 20%;
  bottom: -2px;
  height: 1px;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--color-primary) 45%, transparent), transparent);
  transform: scaleX(0.4);
  opacity: 0;
  pointer-events: none;
}
.poem-lead--hero.is-playing .poem-wake {
  animation: poem-wake 1.1s var(--ease-out-expo) 0.45s both;
}
@keyframes poem-wake {
  0% {
    opacity: 0;
    transform: scaleX(0.35);
  }
  40% {
    opacity: 0.85;
    transform: scaleX(1);
  }
  100% {
    opacity: 0;
    transform: scaleX(1.05);
  }
}

/* ===== 档案 · 铸星入轨（浅角翻折 + 一笔微光） ===== */
.poem-lead--about {
  perspective: 800px;
}
.poem-lead--about.is-playing .poem-char--fold {
  animation-name: poem-fold;
  animation-duration: 0.58s;
  animation-timing-function: cubic-bezier(0.2, 0.9, 0.25, 1.05);
}
@keyframes poem-fold {
  0% {
    opacity: 0;
    transform: rotateY(48deg) translateZ(-6px);
  }
  60% {
    opacity: 1;
    color: color-mix(in srgb, var(--color-primary-dark) 55%, var(--text-main));
  }
  100% {
    opacity: 1;
    transform: none;
  }
}
.poem-caret {
  display: inline-block;
  margin-left: 0.15em;
  font-family: var(--font-family-mono);
  font-size: 0.85em;
  letter-spacing: 0;
  color: var(--color-primary-dark);
  opacity: 0;
}
.poem-lead--about.is-playing .poem-caret {
  animation: poem-caret 1.8s steps(1) 0.15s 2 both;
}
@keyframes poem-caret {
  0%,
  49% {
    opacity: 1;
  }
  50%,
  100% {
    opacity: 0;
  }
}

/* ===== 博客 · 墨点云笺报错香 ===== */
.poem-lead--blog {
  letter-spacing: 0.18em;
}
.poem-lead--blog.is-playing .poem-char {
  animation-name: poem-ink-in;
}
.poem-lead--blog.is-playing .poem-char--err.is-err {
  /* 由 JS/类在动画中段短暂着色；这里给静态回退 */
  color: #c45c5c;
}
.poem-lead--blog.is-playing .poem-char--scent {
  animation-name: poem-scent;
  animation-duration: 0.75s;
  animation-timing-function: var(--ease-spring);
}
@keyframes poem-ink-in {
  0% {
    opacity: 0;
    transform: scale(1.12);
    filter: blur(3px);
  }
  100% {
    opacity: 1;
    transform: none;
    filter: none;
  }
}
/* 「报错」一笔淡红划过即溶回墨色 */
.poem-lead--blog.is-playing .poem-char--err {
  animation-name: poem-err-soft;
}
@keyframes poem-err-soft {
  0% {
    opacity: 0;
    transform: scale(1.12);
    filter: blur(3px);
  }
  35% {
    opacity: 1;
    color: #c45c5c;
    text-decoration: line-through 1px;
    text-decoration-color: rgba(196, 92, 92, 0.5);
  }
  100% {
    opacity: 1;
    transform: none;
    filter: none;
    color: inherit;
    text-decoration: none;
  }
}
@keyframes poem-scent {
  0% {
    opacity: 0;
    transform: scale(0.88);
  }
  55% {
    opacity: 1;
    transform: scale(1.06);
    color: var(--color-primary-dark);
  }
  100% {
    opacity: 1;
    transform: none;
    color: var(--text-main);
  }
}
.poem-ink {
  position: absolute;
  inset: -8% -4%;
  border-radius: 46% 54% 52% 48% / 48% 42% 58% 52%;
  background: radial-gradient(circle at 35% 40%, rgba(61, 47, 40, 0.12), transparent 62%);
  opacity: 0;
  transform: scale(0.4);
  pointer-events: none;
}
.poem-lead--blog.is-playing .poem-ink {
  animation: poem-ink-bleed 1.1s var(--ease-out-expo) 0.12s both;
}
@keyframes poem-ink-bleed {
  0% {
    opacity: 0;
    transform: scale(0.35);
  }
  45% {
    opacity: 1;
    transform: scale(1.05);
  }
  100% {
    opacity: 0;
    transform: scale(1.25);
  }
}

/* ===== 友链 · 云驿灯窗 ===== */
.poem-lead--friends.is-playing .poem-char--lamp {
  animation-name: poem-lamp;
  animation-duration: 0.62s;
  animation-timing-function: var(--ease-spring);
}
@keyframes poem-lamp {
  0% {
    opacity: 0;
    transform: scale(0.85);
  }
  50% {
    opacity: 1;
    transform: scale(1.08);
    text-shadow: 0 0 14px rgba(var(--color-primary-rgb), 0.45);
  }
  100% {
    opacity: 1;
    transform: none;
    text-shadow: 0 0 6px rgba(var(--color-primary-rgb), 0.18);
  }
}
.poem-lamps {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.poem-lamps i {
  position: absolute;
  top: 8%;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--color-primary);
  opacity: 0;
}
.poem-lamps i:nth-child(1) {
  left: 12%;
}
.poem-lamps i:nth-child(2) {
  left: 50%;
}
.poem-lamps i:nth-child(3) {
  right: 12%;
}
.poem-lead--friends.is-playing .poem-lamps i {
  animation: poem-lamp-dot 0.55s var(--ease-spring) both;
}
.poem-lead--friends.is-playing .poem-lamps i:nth-child(1) {
  animation-delay: 0.14s;
}
.poem-lead--friends.is-playing .poem-lamps i:nth-child(2) {
  animation-delay: 0.28s;
}
.poem-lead--friends.is-playing .poem-lamps i:nth-child(3) {
  animation-delay: 0.42s;
}
@keyframes poem-lamp-dot {
  0% {
    opacity: 0;
    transform: scale(0.3);
  }
  60% {
    opacity: 1;
    transform: scale(1.3);
  }
  100% {
    opacity: 0.85;
    transform: none;
  }
}

/* ===== 编年史 · 弦痕叠书 ===== */
.poem-lead--chronicle {
  letter-spacing: 0.24em;
}
.poem-lead--chronicle.is-playing .poem-char--stack {
  animation-name: poem-stack;
}
.poem-lead--chronicle.is-playing .poem-char--book {
  animation-name: poem-book;
  animation-duration: 0.7s;
  animation-timing-function: var(--ease-spring);
}
@keyframes poem-stack {
  0% {
    opacity: 0;
    transform: translateY(-12px);
  }
  70% {
    opacity: 1;
    transform: translateY(2px);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}
@keyframes poem-book {
  0% {
    opacity: 0;
    transform: scale(1.15) rotate(-4deg);
  }
  60% {
    opacity: 1;
    transform: scale(0.97) rotate(1deg);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .poem-char,
  .poem-caret,
  .poem-wake,
  .poem-ink,
  .poem-lamps i {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
    filter: none !important;
  }
  .poem-caret {
    opacity: 0 !important;
  }
}
</style>
