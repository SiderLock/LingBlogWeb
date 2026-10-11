<script setup lang="ts">
import PoemLead from '../common/PoemLead.vue';
import { computed, onMounted, ref, watch } from 'vue';
import type { BlogPostMeta } from '../../types/models';
import type { ResolvedPageCopy } from '../../utils/pageCopy';
import { trackSpotlightMove } from '../../composables/useSpotlight';
import { useMagnetic } from '../../composables/useMagnetic';
import { useTilt } from '../../composables/useTilt';

interface Props {
  posts: BlogPostMeta[];
  copy: ResolvedPageCopy['blog'];
  motionActive?: boolean;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  (event: 'open', slug: string, coverEl: HTMLElement | null): void;
  (event: 'view-all'): void;
}>();

const magnetic = useMagnetic({ strength: 0.3, maxPull: 6 });
const featuredTilt = useTilt({ maxTilt: 6, maxParallax: 10, parallaxDepth: 0.12 });
const stackTilt = useTilt({ maxTilt: 3, maxParallax: 0 });

const isMobile = ref(false);
const featured = computed(() => props.posts[0] ?? null);
const stack = computed(() => props.posts.slice(1, isMobile.value ? 2 : 4));
const coverLoaded = ref(false);
const coverFailed = ref(false);

watch(
  () => featured.value?.cover,
  () => {
    coverLoaded.value = false;
    coverFailed.value = false;
  },
);

/** 精选卡片点击：提取封面元素后 emit */
function handleFeaturedClick(e: MouseEvent) {
  const article = e.currentTarget as HTMLElement;
  const cover = article.querySelector('.blog-featured__cover') as HTMLElement | null;
  emit('open', featured.value!.slug, cover);
}

/** 堆叠卡片点击：无封面，coverEl 传 null */
function handleStackClick(slug: string) {
  emit('open', slug, null);
}

/** 聚光灯坐标：rAF 合并 + 矩形缓存，显隐交给 .spotlight-card:hover 的 CSS 规则 */
function handleSpotlightMove(e: MouseEvent) {
  trackSpotlightMove(e, e.currentTarget as HTMLElement);
}

onMounted(() => {
  isMobile.value = window.matchMedia('(max-width: 768px)').matches;
});
</script>

<template>
  <div
    v-if="featured"
    class="blog-bento"
    :class="{ 'blog-bento--single': stack.length === 0 }"
  >
    <header class="blog-bento__heading">
      <span>{{ props.copy.eyebrow }}</span>
      <h2>{{ props.copy.title }}</h2>
      <PoemLead :text="props.copy.intro" variant="blog" :active="props.motionActive !== false" />
    </header>
    <!-- 左侧巨幕 -->
    <article
      class="blog-featured spotlight-card tilt-card"
      data-cursor-label="阅读"
      :class="{ 'is-cover-loaded': coverLoaded, 'has-cover': featured.cover && !coverFailed }"
      @mousemove="handleSpotlightMove"
      @pointermove="(e) => featuredTilt.track(e, e.currentTarget as HTMLElement)"
      @pointerleave="(e) => featuredTilt.reset(e.currentTarget as HTMLElement)"
      @click="handleFeaturedClick"
    >
      <div class="blog-featured__cover-placeholder" aria-hidden="true"></div>
      <img
        v-if="featured.cover && !coverFailed"
        class="blog-featured__cover tilt-parallax"
        data-tilt-parallax
        :src="featured.cover"
        alt=""
        width="960"
        height="540"
        loading="eager"
        decoding="async"
        fetchpriority="high"
        draggable="false"
        @load="coverLoaded = true"
        @error="coverFailed = true"
      />
      <div class="blog-featured__overlay"></div>
      <div class="blog-featured__content">
        <span class="blog-featured__badge">{{ props.copy.eyebrow }}</span>
        <h3 class="blog-featured__title">{{ featured.title }}</h3>
        <p class="blog-featured__summary">{{ featured.summary }}</p>
        <div class="blog-featured__tags">
          <span v-for="tag in featured.tags" :key="tag" class="blog-tag">{{ tag }}</span>
        </div>
        <span class="blog-featured__date">{{ new Date(featured.createdAt).toLocaleDateString() }}</span>
      </div>
    </article>

    <!-- 右侧堆叠 -->
    <div class="blog-stack">
      <article
        v-for="post in stack"
        :key="post.slug"
        class="blog-stack-item spotlight-card tilt-card"
        data-cursor-label="阅读"
        @mousemove="handleSpotlightMove"
        @pointermove="(e) => stackTilt.track(e, e.currentTarget as HTMLElement)"
        @pointerleave="(e) => stackTilt.reset(e.currentTarget as HTMLElement)"
        @click="handleStackClick(post.slug)"
      >
        <h4 class="blog-stack-item__title">{{ post.title }}</h4>
        <p class="blog-stack-item__summary">{{ post.summary }}</p>
        <div class="blog-stack-item__meta">
          <span class="blog-stack-item__date">{{ new Date(post.createdAt).toLocaleDateString() }}</span>
          <span v-for="tag in post.tags.slice(0, 2)" :key="tag" class="blog-tag">{{ tag }}</span>
        </div>
      </article>
      <!-- 查看全部博客 -->
      <button
        class="blog-view-all"
        @click="emit('view-all')"
        @pointermove="(e) => magnetic.track(e, e.currentTarget as HTMLElement)"
        @pointerleave="(e) => magnetic.reset(e.currentTarget as HTMLElement)"
      >
        <span class="blog-view-all__copy">
          <span class="blog-view-all__meta">{{ props.posts.length }} PUBLISHED</span>
          <span class="blog-view-all__label">查看全部博客</span>
        </span>
        <span class="blog-view-all__arrow">➔</span>
      </button>
    </div>
  </div>

  <div v-else class="blog-empty">
    <p>暂时还没有文章，快去管理后台发布第一篇内容吧。</p>
  </div>
</template>

<style scoped>
.blog-bento {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
  gap: 22px;
  width: 100%;
  height: 100%;
  min-height: 400px;
}

.blog-bento--single {
  grid-template-columns: 1fr;
}

.blog-bento--single .blog-stack {
  position: absolute;
  z-index: 4;
  top: 18px;
  right: 18px;
  width: min(220px, calc(100% - 36px));
}

.blog-bento--single .blog-view-all {
  background: var(--public-on-image-surface);
  border-color: var(--public-on-image-border);
  color: var(--public-on-image-text);
  box-shadow: 0 10px 24px var(--public-on-image-shadow);
  -webkit-backdrop-filter: blur(12px) saturate(130%);
  backdrop-filter: blur(12px) saturate(130%);
}

/* ===== 左侧巨幕（轨内单块卡）=====
   实底/封面挡住水印；边缘棱光与厚度来自 home-liquid-rim/shadow。 */
.blog-featured {
  position: relative;
  border-radius: var(--radius-card-lg);
  border: 1px solid transparent;
  overflow: hidden;
  cursor: pointer;
  box-shadow: var(--home-liquid-shadow, var(--surface-card-shadow));
  background:
    linear-gradient(var(--home-liquid-base, #f7f9fc), var(--home-liquid-base, #f7f9fc)) padding-box,
    var(--home-liquid-rim, var(--surface-card-border)) border-box;
  background-size: auto, auto;
  background-position: center;
  display: flex;
  align-items: flex-end;
  transition:
    transform var(--tilt-return, 0.45s) var(--ease-out-expo),
    scale var(--press-out) var(--ease-spring),
    box-shadow 0.36s var(--ease-standard);
}

.blog-featured:active {
  scale: var(--press-sink-soft);
  transition-duration: var(--press-in);
  transition-timing-function: var(--ease-standard);
}

/* 沿边折射细环 */
.blog-featured::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1.5px;
  pointer-events: none;
  z-index: 3;
  background: linear-gradient(
    162deg,
    rgba(255, 255, 255, 0.5) 0%,
    rgba(255, 255, 255, 0.04) 30%,
    transparent 48%,
    rgba(255, 255, 255, 0.1) 64%,
    rgba(255, 255, 255, 0.4) 100%
  );
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  mask-composite: exclude;
  opacity: 0.95;
}

@media (hover: hover) and (pointer: fine) {
  .blog-featured:hover {
    --lift-y: -3px;
    --hover-scale: 1.006;
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.7),
      inset 0 -2px 0 rgba(31, 42, 56, 0.08),
      0 16px 34px rgba(23, 31, 41, 0.16);
  }
}

.blog-featured__overlay {
  position: absolute;
  inset: 0;
  /* 封面卡的"收边"：卡片自己的 border 是白的，压在图片上等于没画，
     所以封面卡此前只有投影没有边、形状是散的。内描边必须画在图片**之上**，
     借覆盖层来做（卡片自身的 inset 阴影会被同为子元素的封面盖住）。
     border-radius: inherit 让描边跟着卡片圆角走，否则方角会在四角被裁出缺口。 */
  border-radius: inherit;
  box-shadow:
    inset 0 0 0 1px rgba(28, 20, 14, 0.16),
    inset 0 1px 0 rgba(255, 255, 255, 0.22);
  /* 内容区（标题/摘要/标签/日期）集中在下半部。旧渐变到 30% 才开始加深、
     到 100% 才到 0.58，标题所在高度（约 64%）只有约 0.28 遮罩——
     白字压在明亮插画上远达不到 AA。提前起坡并提前到达深色。 */
  background: linear-gradient(
    180deg,
    transparent 6%,
    color-mix(in srgb, var(--public-on-image-shadow) 52%, transparent) 34%,
    var(--public-on-image-shadow) 62%
  );
  z-index: 1;
}

.blog-featured__cover {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  /* 裁切偏上三分之一：封面插画的主体通常不在几何中心 */
  object-position: center 32%;
  border-radius: inherit;
  z-index: 0;
  opacity: 0;
  transform: scale(1.025);
  transition:
    opacity 0.42s var(--ease-standard),
    transform 0.72s var(--ease-out-expo),
    translate var(--tilt-return, 0.45s) var(--ease-out-expo);
}

.blog-featured.is-cover-loaded .blog-featured__cover {
  opacity: 1;
  transform: scale(1);
}

.blog-featured__cover-placeholder {
  position: absolute;
  inset: 0;
  z-index: 0;
  background:
    linear-gradient(105deg, transparent 30%, color-mix(in srgb, var(--public-on-image-text) 13%, transparent) 45%, transparent 60%) 100% 0 / 220% 100%,
    linear-gradient(135deg, color-mix(in srgb, var(--color-primary) 15%, transparent), color-mix(in srgb, var(--color-secondary) 9%, transparent));
  animation: blog-cover-shimmer 1.6s ease-in-out infinite;
  transition: opacity 0.32s ease;
}

.blog-featured.is-cover-loaded .blog-featured__cover-placeholder {
  opacity: 0;
  animation: none;
}

@keyframes blog-cover-shimmer {
  from { background-position: 100% 0, 0 0; }
  to { background-position: -120% 0, 0 0; }
}

.blog-featured__content {
  position: relative;
  z-index: 2;
  padding: 28px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.blog-featured__badge {
  font-family: var(--font-family-mono);
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: var(--accent);
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--color-primary) 24%, transparent);
  border-radius: 6px;
  padding: 2px 10px;
  align-self: flex-start;
}

.blog-featured__title {
  margin: 0;
  font-size: 1.65rem;
  font-weight: 800;
  color: var(--text-main);
  font-family: var(--font-family-display-serif);
  line-height: 1.3;
}

.blog-featured__summary {
  margin: 0;
  font-size: 0.95rem;
  color: var(--text-muted);
  line-height: 1.55;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.blog-featured__tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 4px;
}

.blog-featured__date {
  font-size: 0.82rem;
  color: var(--text-dim);
  font-family: var(--font-family-display-serif);
}

/* 封面图上的文字始终保持高对比度，不受页面明暗主题影响。 */
.blog-featured.has-cover .blog-featured__title {
  color: var(--public-on-image-text);
  text-shadow: 0 2px 12px var(--public-on-image-shadow);
}

.blog-featured.has-cover .blog-featured__summary,
.blog-featured.has-cover .blog-featured__date {
  color: var(--public-on-image-muted);
  text-shadow: 0 1px 8px var(--public-on-image-shadow);
}

.blog-featured.has-cover .blog-tag {
  color: var(--public-on-image-text);
  background: var(--public-on-image-surface);
  border-color: var(--public-on-image-border);
}

/* ===== 右侧堆叠（轨内单块卡）=====
   卡间 12px 缝让水印穿出并上下拼接；每张卡自身实底成空档。 */
.blog-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.blog-stack-item {
  flex: 1;
  position: relative;
  border-radius: var(--radius-card-md);
  border: 1px solid transparent;
  padding: 16px 20px;
  background:
    var(--surface-card-face) padding-box,
    linear-gradient(var(--home-liquid-base, #f7f9fc), var(--home-liquid-base, #f7f9fc)) padding-box,
    var(--home-liquid-rim, var(--surface-card-border)) border-box;
  box-shadow: var(--home-liquid-shadow, var(--surface-card-shadow));
  cursor: pointer;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
  transition:
    transform var(--tilt-return, 0.45s) var(--ease-out-expo),
    scale var(--press-out) var(--ease-spring),
    box-shadow 0.36s var(--ease-standard);
  overflow: hidden;
}

.blog-stack-item:active {
  scale: var(--press-sink-soft);
  transition-duration: var(--press-in);
  transition-timing-function: var(--ease-standard);
}

/* 沿边折射细环 */
.blog-stack-item::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1.5px;
  pointer-events: none;
  background: linear-gradient(
    162deg,
    rgba(255, 255, 255, 0.55) 0%,
    rgba(255, 255, 255, 0.06) 28%,
    transparent 46%,
    rgba(255, 255, 255, 0.08) 62%,
    rgba(255, 255, 255, 0.36) 100%
  );
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  mask-composite: exclude;
  opacity: 0.9;
}

@media (hover: hover) and (pointer: fine) {
  .blog-stack-item:hover {
    --lift-y: -3px;
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.85),
      inset 1px 0 0 rgba(255, 255, 255, 0.3),
      inset 0 -2px 0 rgba(31, 42, 56, 0.07),
      0 16px 36px rgba(31, 42, 56, 0.14),
      0 4px 14px color-mix(in srgb, var(--color-primary) 8%, transparent);
  }
}

.blog-stack-item__title {
  margin: 0;
  font-size: 1.08rem;
  font-weight: 700;
  color: var(--text-main);
  font-family: var(--font-family-display-serif);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.blog-stack-item__summary {
  margin: 0;
  font-size: 0.86rem;
  color: var(--text-muted);
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.blog-stack-item__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 2px;
}

.blog-stack-item__date {
  font-size: 0.8rem;
  color: var(--text-dim);
  font-family: var(--font-family-display-serif);
}

/* ===== 通用标签 ===== */
.blog-tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 0.8rem;
  font-weight: 500;
  background: var(--bg-glass);
  border: 1px solid var(--border-glass);
  color: var(--text-muted);
}

/* ===== 空状态 ===== */
.blog-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  min-height: 200px;
  color: var(--text-muted);
  border: 2px dashed var(--border-glass);
  border-radius: 20px;
  font-size: 0.9rem;
}

/* ===== 查看全部按钮 ===== */
.blog-view-all {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 22px;
  border-radius: 16px;
  border: 1px solid var(--home-liquid-border, var(--surface-card-border));
  background: color-mix(in srgb, var(--public-surface) 92%, transparent);
  color: var(--text-muted);
  font-size: 0.92rem;
  font-weight: 600;
  cursor: pointer;
  scale: 1;
  translate: var(--mag-x, 0) var(--mag-y, 0);
  transition:
    transform 0.3s var(--ease-jelly, cubic-bezier(0.34, 1.56, 0.64, 1)),
    scale var(--press-out) var(--ease-spring),
    translate var(--magnetic-return, 0.32s) var(--ease-spring),
    border-color 0.3s ease,
    color 0.3s ease,
    background-color 0.3s ease,
    box-shadow 0.3s ease;
}

@media (hover: hover) and (pointer: fine) {
  .blog-view-all:hover {
    border-color: color-mix(in srgb, var(--color-primary) 32%, transparent);
    color: var(--text-main);
    transform: translateY(-2px);
  }

  .blog-view-all:hover .blog-view-all__arrow {
    color: var(--color-primary);
    transform: translateX(4px);
  }
}

.blog-view-all:active {
  scale: var(--press-sink);
  transition-duration: var(--press-in);
  transition-timing-function: var(--ease-standard);
}

/* 移动端 active 额外染色，弥补无 hover 的提亮 */
@media (hover: none) {
  .blog-view-all:active {
    background: color-mix(in srgb, var(--color-primary) 9%, transparent);
  }
}

.blog-view-all__arrow {
  font-size: 1.1rem;
  color: color-mix(in srgb, var(--color-primary) 45%, transparent);
  transition: all 0.3s var(--ease-jelly, cubic-bezier(0.34, 1.56, 0.64, 1));
}

.blog-view-all__meta {
  color: var(--color-primary);
  font: 600 .78rem/1.2 var(--font-family-mono);
  letter-spacing: .13em;
}

.blog-view-all__copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
}

.blog-view-all__label {
  margin-top: 10px;
  color: var(--text-main);
  font: 500 clamp(1rem, 1.8vw, 1.35rem)/1.15 var(--font-family-display-serif);
}

/* ===== 移动端 ===== */
@media (max-width: 768px) {
  .blog-bento {
    grid-template-columns: 1fr;
    grid-template-rows: auto auto;
    min-height: auto;
    gap: 10px;
  }

  .blog-bento--single .blog-stack {
    position: static;
    width: auto;
  }

  .blog-bento--single .blog-view-all {
    background: color-mix(in srgb, var(--public-surface) 92%, transparent);
    border-color: var(--home-liquid-border, var(--surface-card-border));
    color: var(--text-muted);
    box-shadow: none;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }

  .blog-featured {
    min-height: 180px;
    border-radius: 16px;
  }

  .blog-featured__content {
    padding: 20px;
  }

  .blog-featured__title {
    font-size: 1.25rem;
  }

  .blog-featured__summary {
    font-size: 0.85rem;
  }

  .blog-stack {
    flex-direction: column;
    gap: 8px;
  }

  .blog-stack-item {
    padding: 14px 16px;
    border-radius: 14px;
  }

  .blog-stack-item__title {
    font-size: 0.95rem;
  }

  .blog-stack-item__summary {
    font-size: 0.78rem;
    -webkit-line-clamp: 1;
  }

  .blog-view-all {
    padding: 12px 16px;
    border-radius: 14px;
    font-size: 0.8rem;
  }

  .blog-stack-item:hover {
    --lift-y: 0px;
  }
}

.blog-bento { grid-template-columns: 65fr 35fr; grid-template-rows: auto minmax(0, 1fr); gap: 12px 18px; }
.blog-bento__heading { grid-column: 1; grid-row: 1; padding: 4px 2px 0; }
.blog-bento__heading > span { color: var(--color-primary); font: 600 .74rem/1.2 var(--font-family-mono); letter-spacing: .14em; text-transform: uppercase; }
.blog-bento__heading h2 { margin: 6px 0 3px; color: var(--text-main); font: 700 clamp(1.7rem, 3vw, 2.6rem)/1.05 var(--font-family-display-serif); }
.blog-bento__heading p { margin: 0; color: var(--text-muted); font-size: .88rem; }
.blog-featured { grid-column: 1; grid-row: 2; }
.blog-stack { grid-column: 2; grid-row: 1 / 3; }
.blog-bento--single .blog-stack {
  position: static;
  width: auto;
  min-height: 100%;
}
.blog-bento--single .blog-view-all {
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-end;
  min-height: 100%;
  padding: 22px;
  border-radius: 20px;
  background: color-mix(in srgb, var(--public-surface) 52%, transparent);
  border-color: var(--home-liquid-border, var(--border-glass));
  box-shadow: inset 0 1px 0 var(--surface-card-highlight);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
.blog-bento--single .blog-view-all__arrow {
  margin-top: 16px;
}
@media (max-width: 768px) {
  .blog-bento { grid-template-columns: 1fr; grid-template-rows: auto auto auto; gap: 10px; }
  .blog-bento__heading, .blog-featured, .blog-stack { grid-column: 1; }
  .blog-bento__heading { grid-row: 1; }
  .blog-featured { grid-row: 2; }
  .blog-stack { grid-row: 3; }
  .blog-bento--single .blog-stack { min-height: 118px; }
  .blog-bento--single .blog-view-all { min-height: 118px; }
}

@media (min-width: 769px) {
  .blog-bento {
    min-height: clamp(420px, 58dvh, 620px);
  }
}
</style>
