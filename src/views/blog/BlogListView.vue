<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAppStore } from '../../stores/app';
import { useViewTransition } from '@/composables/useViewTransition';
import Fuse from 'fuse.js';
import type { BlogPostMeta } from '../../types/models';
import { setPageMeta } from '../../services/seo';
import Skeleton from 'primevue/skeleton';
import { Calendar, Clock, SearchX } from '@lucide/vue';
import { trackSpotlightMove } from '@/composables/useSpotlight';

const route = useRoute();
const router = useRouter();
const store = useAppStore();
const { startCoverTransition } = useViewTransition(router);

const searchInput = ref<HTMLInputElement | null>(null);
const searchText = ref(typeof route.query.q === 'string' ? route.query.q : '');
const debouncedSearch = ref(searchText.value);
const activeTag = ref<string | null>(typeof route.query.tag === 'string' && route.query.tag ? route.query.tag : null);
const fuse = ref<Fuse<BlogPostMeta> | null>(null);

let debounceTimer: ReturnType<typeof setTimeout> | undefined;
let querySyncSuspended = false;
let revealObserver: IntersectionObserver | undefined;

setPageMeta({
  title: '博客',
  description: '翎巡的博客文章列表',
  type: 'website',
});

watch(searchText, (val) => {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debouncedSearch.value = val;
  }, 200);
});

/**
 * 筛选条件写回 URL。
 *
 * 此前 search/tag 只活在组件内：点进一篇文章再返回，筛选被清空、滚动位置也丢了，
 * 长列表里等于每次都要重新找。写进 query 之后，返回（走 scrollBehavior 的
 * 位置记忆）能完整复现"筛到哪儿、看到哪儿"，顺带让筛选结果可分享、可收藏。
 */
watch([searchText, activeTag], () => {
  if (querySyncSuspended) return;
  const query: Record<string, string> = {};
  const trimmed = searchText.value.trim();
  if (trimmed) query.q = trimmed;
  if (activeTag.value) query.tag = activeTag.value;
  const current = { q: typeof route.query.q === 'string' ? route.query.q : '', tag: typeof route.query.tag === 'string' ? route.query.tag : '' };
  const next = { q: query.q ?? '', tag: query.tag ?? '' };
  if (current.q === next.q && current.tag === next.tag) return;
  // replace 而非 push：筛选不是"页面跳转"，不该在历史里堆一串条目
  void router.replace({ name: 'BlogList', query });
});

/** 浏览器前进/后退改动了 query 时，反向同步回组件状态。 */
watch(() => route.query, (query) => {
  if (route.name !== 'BlogList') return;
  const nextQuery = typeof query.q === 'string' ? query.q : '';
  const nextTag = typeof query.tag === 'string' && query.tag ? query.tag : null;
  if (nextQuery === searchText.value && nextTag === activeTag.value) return;
  querySyncSuspended = true;
  searchText.value = nextQuery;
  debouncedSearch.value = nextQuery;
  activeTag.value = nextTag;
  void nextTick(() => { querySyncSuspended = false; });
});

watch(
  () => store.publishedPosts,
  (posts) => {
    fuse.value = new Fuse<BlogPostMeta>(posts, {
      keys: ['title', 'summary', 'tags'],
      threshold: 0.3,
    });
  },
  { immediate: true },
);

const loading = computed(
  () => store.loading || (store.posts.length === 0 && !store.bootstrapped),
);

const allTags = computed(() => {
  const tags = new Set<string>();
  store.publishedPosts.forEach((p) => p.tags.forEach((t) => tags.add(t)));
  return Array.from(tags);
});

const filteredPosts = computed(() => {
  let posts = store.publishedPosts;

  if (activeTag.value) {
    const tag = activeTag.value;
    posts = posts.filter((p) => p.tags.includes(tag));
  }

  const query = debouncedSearch.value.trim();
  if (query && fuse.value) {
    const results = fuse.value.search(query);
    const slugSet = new Set(posts.map((p) => p.slug));
    posts = results.map((r) => r.item).filter((item) => slugSet.has(item.slug));
  }

  return posts;
});

function openPost(slug: string, event?: MouseEvent | KeyboardEvent) {
  if (event?.currentTarget) {
    const card = event.currentTarget as HTMLElement;
    const cover = card.querySelector('.blog-card__cover') as HTMLElement | null;
    startCoverTransition(slug, cover);
  } else {
    // 无事件场景，降级为普通跳转
    router.push({ name: 'BlogDetail', params: { slug } });
  }
}

function toggleTag(tag: string) {
  activeTag.value = activeTag.value === tag ? null : tag;
}

function clearFilters() {
  searchText.value = '';
  debouncedSearch.value = '';
  activeTag.value = null;
}

/**
 * 列表页键盘约定（与详情页 Esc 语义一致）：
 * `/` 聚焦搜索框（终端式页面的通用约定），Esc 逐级清空 → 失焦。
 */
function handleKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null;
  const typing = !!target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

  if (event.key === '/' && !typing) {
    event.preventDefault();
    searchInput.value?.focus();
    return;
  }
  if (event.key === 'Escape') {
    if (searchText.value) {
      clearFilters();
      return;
    }
    if (typing) target?.blur();
  }
}

function updateSpotlight(event: MouseEvent) {
  trackSpotlightMove(event, event.currentTarget as HTMLElement);
}

function setupReveal() {
  revealObserver?.disconnect();
  revealObserver = undefined;

  const prefersReducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches;
  if (prefersReducedMotion) return;

  const cards = document.querySelectorAll<HTMLElement>(
    '.blog-card:not(.blog-card--revealed)',
  );
  if (!cards.length) return;

  cards.forEach((el) => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(20px)';
    el.style.transition =
      'opacity 0.5s var(--ease-out-expo) var(--reveal-delay, 0ms), ' +
      'transform 0.5s var(--ease-out-expo) var(--reveal-delay, 0ms)';
  });

  revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const el = entry.target as HTMLElement;
          el.style.opacity = '1';
          el.style.transform = 'translateY(0)';
          el.classList.add('blog-card--revealed');
          revealObserver?.unobserve(el);
          window.setTimeout(() => {
            el.style.transition = '';
            el.style.opacity = '';
            el.style.transform = '';
          }, 600);
        }
      });
    },
    { rootMargin: '0px 0px -10% 0px', threshold: 0.1 },
  );

  cards.forEach((el) => revealObserver!.observe(el));
}

onMounted(() => {
  nextTick(setupReveal);
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  revealObserver?.disconnect();
  window.removeEventListener('keydown', handleKeydown);
  if (debounceTimer) clearTimeout(debounceTimer);
});

watch(filteredPosts, () => {
  nextTick(setupReveal);
});
</script>

<template>
  <div class="blog-list-view">
    <h1 class="sr-only">博客</h1>

    <div class="blog-list-container">
      <div class="cmd-finder surface-sheen">
        <span class="cmd-finder__prompt">&gt;</span>
        <input
          ref="searchInput"
          v-model="searchText"
          class="cmd-finder__input"
          placeholder="Search logs_"
          type="text"
          aria-label="搜索文章"
          role="searchbox"
          enterkeyhint="search"
        />
        <kbd v-if="!searchText" class="cmd-finder__shortcut" aria-hidden="true">/</kbd>
        <span
          class="cmd-finder__cursor"
          :class="{ 'cmd-finder__cursor--hidden': searchText.length > 0 }"
        ></span>
      </div>

      <div v-if="allTags.length" class="holo-tags">
        <button
          v-for="tag in allTags"
          :key="tag"
          class="holo-tag"
          :class="{ 'holo-tag--active': activeTag === tag }"
          :aria-pressed="activeTag === tag"
          @click="toggleTag(tag)"
        >
          {{ tag }}
        </button>
      </div>

      <p v-if="!loading && filteredPosts.length" class="result-count">
        共 {{ filteredPosts.length }} 篇文章
      </p>

      <div v-if="loading" class="blog-grid">
        <div
          v-for="i in 6"
          :key="`skeleton-${i}`"
          class="blog-card-skeleton"
        >
          <Skeleton height="140px" />
          <div class="blog-card-skeleton__body">
            <Skeleton width="60%" height="1.25rem" />
            <Skeleton width="100%" height="0.875rem" />
            <Skeleton width="90%" height="0.875rem" />
            <Skeleton width="40%" height="0.75rem" />
          </div>
        </div>
      </div>

      <template v-else>
        <TransitionGroup
          v-if="filteredPosts.length"
          name="shuffle"
          tag="div"
          class="blog-grid"
        >
          <article
            v-for="(post, index) in filteredPosts"
            :key="post.slug"
            class="blog-card spotlight-card sheen-sweep"
            tabindex="0"
            role="article"
            :aria-label="post.title"
            data-cursor-label="阅读"
            :style="{ '--reveal-delay': `${Math.min(index * 50, 300)}ms` }"
            @click="openPost(post.slug, $event)"
            @keydown.enter="openPost(post.slug, $event)"
            @mousemove="updateSpotlight"
          >
            <div
              class="blog-card__cover"
              :style="
                post.cover
                  ? { backgroundImage: `url(${post.cover})` }
                  : undefined
              "
            >
              <div class="blog-card__cover-overlay"></div>
            </div>

            <div class="blog-card__body">
              <h3 class="blog-card__title">{{ post.title }}</h3>
              <p class="blog-card__summary">{{ post.summary }}</p>

              <div class="blog-card__tags">
                <span
                  v-for="tag in post.tags"
                  :key="tag"
                  class="blog-tag-pill"
                >
                  {{ tag }}
                </span>
              </div>

              <div class="blog-card__meta">
                <span class="meta-item">
                  <Calendar :size="14" />
                  <span>{{
                    new Date(post.createdAt).toLocaleDateString()
                  }}</span>
                </span>
                <span v-if="post.readingMinutes" class="meta-item">
                  <Clock :size="14" />
                  <span>{{ post.readingMinutes }} min</span>
                </span>
              </div>
            </div>
          </article>
        </TransitionGroup>

        <div v-else class="blog-empty-state">
          <SearchX :size="48" class="blog-empty-state__icon" />
          <p class="blog-empty-state__text">没有找到相关文章</p>
          <button class="blog-empty-state__btn" @click="clearFilters">
            清除筛选
          </button>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.blog-list-view {
  background:
    radial-gradient(circle at 12% 8%, rgba(245, 158, 66, 0.1), transparent 30rem),
    radial-gradient(circle at 88% 36%, rgba(206, 147, 216, 0.07), transparent 34rem),
    var(--public-page-bg, var(--bg-base));
  min-height: 100vh;
  padding: clamp(76px, 8vw, 108px) max(16px, 4vw) clamp(56px, 7vw, 80px);
}

.blog-list-container {
  max-width: min(var(--container-xl), 1200px);
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: clamp(18px, 3vw, var(--spacing-xl));
}

.cmd-finder {
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: 600px;
  width: 100%;
  margin: 0 auto;
  padding: 20px 28px;
  background: var(--surface-card-bg-strong);
  backdrop-filter: blur(var(--surface-card-blur)) saturate(140%);
  -webkit-backdrop-filter: blur(var(--surface-card-blur)) saturate(140%);
  border: 1px solid var(--surface-card-border);
  border-radius: var(--surface-card-radius);
  box-shadow: var(--surface-card-shadow);
  transition:
    border-color var(--transition-normal),
    box-shadow var(--transition-normal);
}

.cmd-finder:focus-within {
  border-color: var(--surface-card-border-hover);
  box-shadow: 0 0 0 4px var(--accent-glow), var(--surface-card-shadow-hover);
}

.cmd-finder__prompt {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--accent);
  font-family: var(--font-family-mono);
  user-select: none;
}

/* `/` 快捷键提示：只在搜索框为空时露面，不跟光标竖线抢位置 */
.cmd-finder__shortcut {
  flex: 0 0 auto;
  padding: 3px 8px;
  border: 1px solid var(--surface-card-border);
  border-radius: 6px;
  color: var(--color-text-tertiary);
  font-family: var(--font-family-mono);
  font-size: 0.72rem;
  line-height: 1.4;
  opacity: 0.75;
}

@media (max-width: 768px) {
  .cmd-finder__shortcut { display: none; }
}

.cmd-finder__input {
  flex: 1;
  border: none;
  outline: none;
  background: transparent;
  font-size: 1.5rem;
  font-family: var(--font-family-mono);
  color: var(--text-main);
  caret-color: transparent;
}

.cmd-finder__input::placeholder {
  color: var(--text-dim);
  font-weight: 400;
}

.cmd-finder__cursor {
  width: 2px;
  height: 1.5rem;
  background: var(--accent);
  animation: cmd-blink 1s step-end infinite;
}

.cmd-finder__cursor--hidden,
.cmd-finder:focus-within .cmd-finder__cursor {
  display: none;
}

@keyframes cmd-blink {
  0%,
  50% {
    opacity: 1;
  }
  51%,
  100% {
    opacity: 0;
  }
}

.holo-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: center;
}

.holo-tag {
  padding: 6px 18px;
  border: 1px solid var(--surface-card-border);
  border-radius: var(--radius-full);
  background: var(--surface-card-bg);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: var(--text-muted);
  font-size: var(--font-size-sm);
  font-family: var(--font-family-mono);
  cursor: pointer;
  transition: all var(--transition-normal);
}

.holo-tag:hover {
  border-color: var(--accent);
  color: var(--text-main);
  box-shadow: 0 0 12px var(--accent-glow);
  transform: translateY(-1px);
}

.holo-tag--active {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--on-accent);
  box-shadow: 0 0 16px var(--accent-glow);
}

.result-count {
  text-align: center;
  color: var(--text-muted);
  font-size: var(--font-size-sm);
  font-family: var(--font-family-mono);
  margin: 0;
}

.blog-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 368px));
  justify-content: center;
  gap: 24px;
}

.blog-card {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: var(--surface-card-bg);
  backdrop-filter: blur(var(--surface-card-blur)) saturate(136%);
  -webkit-backdrop-filter: blur(var(--surface-card-blur)) saturate(136%);
  border: 1px solid var(--surface-card-border);
  border-radius: var(--surface-card-radius);
  box-shadow: var(--surface-card-shadow);
  cursor: pointer;
  overflow: hidden;
  /* 视口外卡片跳过渲染/布局，auto 关键字在首次渲染后记住实际高度 */
  content-visibility: auto;
  contain-intrinsic-size: auto 420px;
  transition:
    transform 0.42s var(--ease-out-expo),
    box-shadow 0.36s var(--ease-standard),
    border-color 0.3s var(--ease-standard),
    scale 0.2s var(--ease-out-expo);
}

.blog-card::before {
  content: '';
  position: absolute;
  z-index: 3;
  top: 0;
  right: 22px;
  left: 22px;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--surface-card-highlight), transparent);
  pointer-events: none;
}

.blog-card:focus-visible {
  border-color: var(--surface-card-border-hover);
  outline: none;
  box-shadow:
    0 0 0 3px var(--accent-glow),
    var(--surface-card-shadow-hover);
}

.blog-card__cover {
  height: 176px;
  background-image: var(--gradient-sunrise);
  background-size: cover;
  background-position: center;
  position: relative;
  overflow: hidden;
  transition: transform 0.7s var(--ease-out-expo);
  transform-origin: center;
}

.blog-card__cover-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent 34%, var(--surface-card-bg) 100%);
}

.blog-card:focus-visible .blog-card__cover {
  transform: scale(1.035);
}

.blog-card__body {
  padding: var(--spacing-lg);
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
  flex: 1;
}

.blog-card__title {
  margin: 0;
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-semibold);
  color: var(--text-main);
  font-family: var(--font-family-display-serif);
  line-height: var(--line-height-snug);
}

.blog-card__summary {
  margin: 0;
  font-size: var(--font-size-sm);
  line-height: var(--line-height-relaxed);
  color: var(--text-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.blog-card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: auto;
}

.blog-tag-pill {
  padding: 2px 10px;
  border-radius: var(--radius-full);
  background: var(--accent-glow);
  color: var(--accent);
  font-size: var(--font-size-xs);
  font-family: var(--font-family-mono);
  font-weight: 500;
}

.blog-card__meta {
  display: flex;
  gap: var(--spacing-md);
  align-items: center;
  padding-top: var(--spacing-sm);
  border-top: 1px solid var(--border-glass);
}

.meta-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--text-dim);
  font-size: var(--font-size-xs);
  font-family: var(--font-family-mono);
}

.meta-item :deep(svg) {
  flex-shrink: 0;
  opacity: 0.7;
}

.blog-card-skeleton {
  border: 1px solid var(--surface-card-border);
  border-radius: var(--surface-card-radius);
  overflow: hidden;
  background: var(--surface-card-bg);
  box-shadow: var(--surface-card-shadow);
}

.blog-card-skeleton__body {
  padding: var(--spacing-lg);
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
}

.blog-empty-state {
  text-align: center;
  padding: 80px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-lg);
  width: min(100%, 560px);
  margin: 0 auto;
  border: 1px solid var(--surface-card-border);
  border-radius: var(--surface-card-radius);
  background: var(--surface-card-bg);
  box-shadow: var(--surface-card-shadow);
}

.blog-empty-state__icon {
  color: var(--text-dim);
  opacity: 0.5;
}

.blog-empty-state__text {
  margin: 0;
  color: var(--text-muted);
  font-size: var(--font-size-lg);
  font-family: var(--font-family-mono);
}

.blog-empty-state__btn {
  padding: var(--spacing-sm) var(--spacing-xl);
  border: 1px solid var(--border-glass);
  border-radius: var(--radius-full);
  background: var(--bg-glass);
  color: var(--text-main);
  font-size: var(--font-size-sm);
  cursor: pointer;
  transition: all var(--transition-normal);
}

.blog-empty-state__btn:hover {
  border-color: var(--accent);
  color: var(--accent);
  box-shadow: 0 0 12px var(--accent-glow);
}

.shuffle-enter-active,
.shuffle-leave-active {
  transition: all 0.4s var(--ease-out-expo);
}

.shuffle-enter-from,
.shuffle-leave-to {
  opacity: 0;
  transform: translateY(20px) scale(0.95);
}

@media (max-width: 768px) {
  .blog-list-view {
    padding: 72px 14px 56px;
  }

  .cmd-finder {
    padding: 16px 20px;
  }

  .cmd-finder__input,
  .cmd-finder__prompt {
    font-size: 1.125rem;
  }

  .blog-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .blog-card__cover {
    height: 160px;
  }
}

@media (hover: hover) and (pointer: fine) {
  .blog-card:hover {
    transform: translateY(-6px) scale(1.006);
    border-color: var(--surface-card-border-hover);
    box-shadow: var(--surface-card-shadow-hover);
  }

  .blog-card:hover .blog-card__cover {
    transform: scale(1.035);
  }
}

/* 按压反馈：独立 scale 属性，不与悬停 transform 打架；触屏按下同样生效 */
.blog-card:active {
  scale: 0.982;
}

@media (prefers-reduced-motion: reduce) {
  .blog-card,
  .blog-card__cover,
  .shuffle-enter-active,
  .shuffle-leave-active {
    transition: none;
  }
}
</style>
