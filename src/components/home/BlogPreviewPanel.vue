<script setup lang="ts">
import PoemLead from '../common/PoemLead.vue';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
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
function handleFeaturedClick(e: Event) {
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

let mobileQuery: MediaQueryList | undefined;
function syncViewport() { isMobile.value = mobileQuery?.matches ?? false; }
onMounted(() => {
  mobileQuery = window.matchMedia('(max-width: 768px)');
  syncViewport();
  mobileQuery.addEventListener('change', syncViewport);
});
onUnmounted(() => mobileQuery?.removeEventListener('change', syncViewport));
</script>

<template>
  <div
    class="blog-bento"
    :class="{ 'blog-bento--single': stack.length === 0 }"
  >
    <header class="blog-bento__heading">
      <span>{{ props.copy.eyebrow }}</span>
      <h2>{{ props.copy.title }}</h2>
      <PoemLead :text="props.copy.intro" variant="blog" :active="props.motionActive !== false" />
    </header>
    <template v-if="featured">
    <!-- 封面与正文分开，图片完整展示，文字落在清晰表面。 -->
    <article
      class="blog-featured spotlight-card tilt-card"
      role="link"
      tabindex="0"
      :aria-label="featured.title"
      data-cursor-label="阅读"
      :class="{ 'is-cover-loaded': coverLoaded || coverFailed || !featured.cover, 'has-cover': featured.cover && !coverFailed }"
      @mousemove="handleSpotlightMove"
      @pointermove="(e) => featuredTilt.track(e, e.currentTarget as HTMLElement)"
      @pointerleave="(e) => featuredTilt.reset(e.currentTarget as HTMLElement)"
      @click="handleFeaturedClick"
      @keydown.enter.prevent="handleFeaturedClick"
    >
      <div class="blog-featured__media">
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
      </div>
      <div class="blog-featured__content">
        <span class="blog-featured__date">{{ new Date(featured.createdAt).toLocaleDateString() }}</span>
        <h3 class="blog-featured__title">{{ featured.title }}</h3>
        <p class="blog-featured__summary">{{ featured.summary }}</p>
        <div class="blog-featured__tags">
          <span v-for="tag in featured.tags" :key="tag" class="blog-tag">{{ tag }}</span>
        </div>
      </div>
    </article>

    <!-- 右侧堆叠 -->
    <div class="blog-stack">
      <article
        v-for="post in stack"
        :key="post.slug"
        class="blog-stack-item spotlight-card tilt-card"
        role="link"
        tabindex="0"
        :aria-label="post.title"
        data-cursor-label="阅读"
        @mousemove="handleSpotlightMove"
        @pointermove="(e) => stackTilt.track(e, e.currentTarget as HTMLElement)"
        @pointerleave="(e) => stackTilt.reset(e.currentTarget as HTMLElement)"
        @click="handleStackClick(post.slug)"
        @keydown.enter.prevent="handleStackClick(post.slug)"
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
    </template>
    <div v-else class="blog-empty">
      <p>暂时还没有文章，快去管理后台发布第一篇内容吧。</p>
    </div>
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
  flex-wrap: wrap;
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
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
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
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  min-height: 200px;
  color: var(--text-muted);
  border: 1px dashed var(--border-glass);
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

.blog-bento { grid-template-columns: minmax(0, 65fr) minmax(0, 35fr); grid-template-rows: auto minmax(0, 1fr); gap: var(--spacing-lg); height: auto; min-height: 0; }
.blog-bento__heading { grid-column: 1 / -1; grid-row: 1; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; gap: var(--spacing-sm) var(--spacing-lg); padding-bottom: var(--spacing-lg); border-bottom: 1px solid var(--home-liquid-border); }
.blog-bento__heading > span { color: var(--color-primary); font: 600 .74rem/1.2 var(--font-family-mono); letter-spacing: .14em; text-transform: uppercase; }
.blog-bento__heading h2 { grid-column: 1; margin: 0; color: var(--text-main); font: 600 clamp(2.5rem, 4vw, 3.5rem)/1.1 var(--font-family-display-serif); }
.blog-bento__heading > .poem-lead { grid-column: 2; grid-row: 1 / 3; padding-bottom: var(--spacing-xs); color: var(--text-muted); }
.blog-featured { grid-column: 1; grid-row: 2; display: grid; grid-template-rows: minmax(180px, 1fr) auto; align-items: stretch; border-radius: 16px; border: 1px solid var(--surface-card-border); background: var(--surface-card-bg); box-shadow: none; }
.blog-featured::before { display: none; }
.blog-featured__media { position: relative; min-width: 0; min-height: 0; overflow: hidden; }
.blog-featured__overlay { background: none; border-radius: 0; box-shadow: none; }
.blog-featured__cover { border-radius: 0; }
.blog-featured__content { min-width: 0; justify-content: center; padding: var(--spacing-lg); gap: var(--spacing-md); }
.blog-featured__title { font-weight: 600; text-wrap: balance; overflow-wrap: anywhere; }
.blog-featured__summary { line-height: 1.75; }
.blog-featured__date { font: 500 .8rem/1.4 var(--font-family-mono); color: var(--text-muted); }
.blog-featured__tags { margin-top: var(--spacing-sm); }
.blog-stack { grid-column: 2; grid-row: 2; min-width: 0; }
.blog-featured:focus-visible, .blog-stack-item:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 4px; }
.blog-bento--single .blog-featured {
  grid-column: 1 / -1;
  grid-template-columns: minmax(0, 65fr) minmax(0, 35fr);
  grid-template-rows: minmax(0, 1fr);
  min-height: clamp(320px, 42dvh, 448px);
}
.blog-bento--single .blog-featured__content { padding: clamp(24px, 3vw, 40px); }
.blog-bento--single .blog-featured__title { font-size: clamp(1.6rem, 2.3vw, 2.15rem); line-height: 1.4; }
.blog-bento--single .blog-stack {
  position: static;
  grid-column: 1 / -1;
  grid-row: 3;
  width: auto;
  min-height: 0;
}
.blog-bento--single .blog-view-all {
  width: 100%;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  min-height: 48px;
  padding: var(--spacing-sm) 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--text-main);
  box-shadow: none;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
.blog-bento--single .blog-view-all__copy {
  flex: 1;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-md);
}
.blog-bento--single .blog-view-all__label { font-size: 1rem; }
.blog-bento--single .blog-view-all__arrow { margin: 0 0 0 var(--spacing-md); }
@media (max-width: 768px) {
  .blog-bento { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto auto; gap: var(--spacing-md); }
  .blog-bento__heading, .blog-featured, .blog-stack { grid-column: 1; }
  .blog-bento__heading { grid-row: 1; grid-template-columns: minmax(0, 1fr); gap: var(--spacing-sm); padding-bottom: var(--spacing-md); }
  .blog-bento__heading h2 { font-size: 2.25rem; }
  .blog-bento__heading > .poem-lead { grid-column: 1; grid-row: auto; }
  .blog-featured, .blog-bento--single .blog-featured { grid-row: 2; grid-template-columns: minmax(0, 1fr); grid-template-rows: clamp(168px, 48vw, 240px) auto; min-height: 0; }
  .blog-featured__content, .blog-bento--single .blog-featured__content { padding: var(--spacing-lg); gap: var(--spacing-sm); }
  .blog-bento--single .blog-featured__title { font-size: 1.5rem; line-height: 1.4; }
  .blog-featured__summary { font-size: .9rem; }
  .blog-featured__tags { margin-top: var(--spacing-xs); }
  .blog-stack { grid-row: 3; }
  .blog-bento--single .blog-stack { min-height: 0; }
  .blog-bento--single .blog-view-all { min-height: 44px; }
}
</style>
