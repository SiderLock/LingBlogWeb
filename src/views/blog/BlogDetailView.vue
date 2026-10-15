<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useTopbarStore } from '../../stores/topbar';
import { useRoute, useRouter } from 'vue-router';
import { useToast } from 'primevue/usetoast';
import { storeToRefs } from 'pinia';
import { Calendar, Clock, FileText, List } from '@lucide/vue';
import { isCoverTransitionActive, useViewTransition } from '@/composables/useViewTransition';
import ScrollProgress from '../../components/common/ScrollProgress.vue';
import ReadingPod from '../../components/blog/ReadingPod.vue';
import PageDecorations from '../../components/common/PageDecorations.vue';
import BlogTocSidebar from '../../components/blog/BlogTocSidebar.vue';
import BlogPostNav from '../../components/blog/BlogPostNav.vue';
import BlogRelatedPosts from '../../components/blog/BlogRelatedPosts.vue';
import { api } from '../../services/api';
import { ensureRenderersReady, renderMarkdown } from '../../services/markdownRenderer';
import { decorateArticleContent, resolveCopySource } from '../../services/articleContent';
import type { BlogPostPayload } from '../../types/models';
import { useAppStore } from '../../stores/app';
import { useThemeStore } from '../../stores/theme';
import { setPageMeta } from '../../services/seo';
import { useFocusMode } from '../../composables/useFocusMode';
import { useRoughNotation } from '../../composables/useRoughNotation';
import { useArticleToc } from '../../composables/useArticleToc';
import { useMermaidRenderer } from '../../composables/useMermaidRenderer';
import { useMotionLifecycle } from '../../composables/useMotionLifecycle';
import ArticleLightbox from '../../components/blog/ArticleLightbox.vue';
import MermaidLightbox from '../../components/blog/MermaidLightbox.vue';

/** 相关文章展示上限 */
const RELATED_POSTS_LIMIT = 3;
/** 阅读进度更新阈值：变化小于该值不写 ref，避免无谓的响应式更新 */
const PROGRESS_UPDATE_THRESHOLD = 0.005;

const route = useRoute();
const router = useRouter();
const toast = useToast();
const appStore = useAppStore();
const themeStore = useThemeStore();
const { publishedPosts } = storeToRefs(appStore);
const { isDark } = storeToRefs(themeStore);
const { navigateWithTransition, goBackOrPush } = useViewTransition(router);
const motionLifecycle = useMotionLifecycle();
motionLifecycle.start();
const slug = computed(() => route.params.slug as string);
const post = ref<BlogPostPayload | null>(null);
const loading = ref(true);
const articleReady = ref(false);
const error = ref<string | null>(null);
const postMissing = ref(false);
const topbarStore = useTopbarStore();
let articleContextPath = route.path;
watch([slug, post, loading, error], () => {
  if (!route.path.startsWith('/blog/')) return;
  articleContextPath = route.path;
  const currentPost = !loading.value && !error.value && post.value?.slug === slug.value ? post.value : null;
  topbarStore.setDetail({
    path: route.path,
    identity: 'article:' + slug.value,
    label: currentPost?.title ?? (error.value ? (postMissing.value ? '文章未找到' : '文章加载失败') : '文章加载中'),
    marker: '阅读',
    ready: !loading.value,
  });
}, { immediate: true });
onUnmounted(() => topbarStore.clearDetail(articleContextPath));
let articleCleanup: (() => void) | undefined;
const copyResetTimers = new Set<number>();
let disposed = false;

// 图片放大层：正文里的图片点击/回车都走它，空点击或 Esc 关闭
const lightboxSrc = ref('');
const lightboxAlt = ref('');
const lightboxImages = ref<{ src: string; alt?: string }[]>([]);
const lightboxIndex = ref(0);

// Mermaid 图表放大层：点击图表打开，支持缩放/平移/节点高亮
const mermaidLightboxOpen = ref(false);
const mermaidSvgHtml = ref('');

// 阅读进度：单一被动 scroll 管线，滚动时才申请一帧。
const scrollProgress = ref(0);

// 聚焦模式（延迟绑定）
const { isFocused, rebind: rebindFocusMode } = useFocusMode();

// RoughNotation 手绘标注（IntersectionObserver 驱动）
const articleRef = ref<HTMLElement | null>(null);
const { setup: setupRoughNotation, cleanup: cleanupRoughNotation } = useRoughNotation(articleRef);

// 目录：生成 / 活跃追踪 / 弹簧指示器 / 锚点跳转（含首尾锚定）
const {
  tocItems,
  activeSectionId,
  setupTracking: setupTocTracking,
  clear: clearToc,
  anchorToScrollEdges,
  scrollToHeading,
  scrollToPosition,
  updateIndicator: updateTocIndicator,
} = useArticleToc();

let scrollEffectsRafId: number | null = null;
let pageResizeObserver: ResizeObserver | undefined;
let scrollRange = 0;
let postLoadGeneration = 0;
const mainColumnEl = ref<HTMLElement | null>(null);

/**
 * 把正文列的水平范围写进 :root，供顶栏 deep 溶解层与底部 fade 共用。
 * 只在博客详情挂载期间存在；离开路由即清除，列表/编年史不受影响。
 * 用实测 rect 而非 100vw 公式：视口宽度含滚动条时会和 flex 列错位。
 */
function syncColumnScrimInsets() {
  const column = mainColumnEl.value;
  if (!column) return;
  const rect = column.getBoundingClientRect();
  const docWidth = document.documentElement.clientWidth;
  const left = Math.max(0, Math.round(rect.left));
  const right = Math.max(0, Math.round(docWidth - rect.right));
  const root = document.documentElement;
  root.style.setProperty('--blog-column-inset-left', `${left}px`);
  root.style.setProperty('--blog-column-inset-right', `${right}px`);
}

function clearColumnScrimInsets() {
  const root = document.documentElement;
  root.style.removeProperty('--blog-column-inset-left');
  root.style.removeProperty('--blog-column-inset-right');
}

// mermaid 渲染机：动态加载、可见性分批、主题切换重绘全部内聚在 composable 内
const mermaidRenderer = useMermaidRenderer({
  articleRef,
  isDark,
  isThemeTransitioning: () => themeStore.isThemeTransitioning,
  documentVisible: motionLifecycle.documentVisible,
  hasContent: () => post.value !== null,
  onRendered: refreshScrollMetrics,
});

const renderedContent = computed(() => {
  if (!post.value) {
    return '';
  }
  return renderMarkdown(post.value.content);
});

const sortedPosts = computed(() =>
  [...publishedPosts.value].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
);

const currentIndex = computed(() => sortedPosts.value.findIndex((item) => item.slug === slug.value));

const previousPost = computed(() => {
  const index = currentIndex.value;
  return index > 0 ? sortedPosts.value[index - 1] : null;
});

const nextPost = computed(() => {
  const index = currentIndex.value;
  return index > -1 && index < sortedPosts.value.length - 1 ? sortedPosts.value[index + 1] : null;
});

const relatedPosts = computed(() => {
  const currentPost = post.value;
  if (!currentPost) {
    return [];
  }
  const tags = new Set(currentPost.tags);
  return sortedPosts.value
    .filter((item) => item.slug !== currentPost.slug && item.tags.some((tag) => tags.has(tag)))
    .slice(0, RELATED_POSTS_LIMIT);
});

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString();
}

async function loadPost() {
  if (disposed) return;
  const generation = ++postLoadGeneration;
  loading.value = true;
  articleReady.value = false;
  error.value = null;
  postMissing.value = false;
  try {
    // 邻篇数据不阻塞当前正文；共享请求在后台填入即可。
    void appStore.loadResource('posts').catch(() => undefined);
    const payload = await api.fetchPost(slug.value);
    await ensureRenderersReady(payload.content);
    if (disposed || generation !== postLoadGeneration) return;

    post.value = payload;
    setPageMeta({
      title: payload.title,
      description: payload.summary,
      image: payload.cover,
      type: 'article',
    });
    loading.value = false;
    await nextTick();
    if (disposed || generation !== postLoadGeneration) return;
    refreshScrollMetrics();
    prepareArticleContent();
    updateScrollEffects();
    syncColumnScrimInsets();
  } catch (err) {
    if (disposed || generation !== postLoadGeneration) return;
    console.error('[blog] load detail failed', err);
    const status = (err as { response?: { status?: number } } | null)?.response?.status;
    postMissing.value = status === 404;
    error.value = status === 404
      ? '未找到对应文章，可能已被删除。'
      : '文章暂时加载失败，请检查网络后重试。';
    loading.value = false;
  }
}

/**
 * 正文 DOM 后处理。原实现拆散在 80 行里的七件事，现在各自内聚：
 * 聚焦模式绑定（这里）/ TOC 与追踪（useArticleToc）/ 呈现增强（articleContent）/
 * 图片懒加载（这里，双保险）/ 正文交互（setupArticleInteractions）/
 * mermaid（useMermaidRenderer）/ 手绘标注（useRoughNotation）。
 */
function prepareArticleContent() {
  articleCleanup?.();
  articleCleanup = undefined;

  const article = articleRef.value;
  if (!article) {
    clearToc();
    return;
  }

  // 延迟绑定聚焦模式
  rebindFocusMode('.article-content');

  // 生成 TOC + 活跃章节追踪（内部含指示器初始定位）
  setupTocTracking(article);

  // 呈现增强：标题锚点 / 图片 figure 化 / 表格滚动容器 / 首字下沉。
  // 必须在 TOC 之后——锚点依赖 setupTracking 补齐的 heading id。
  decorateArticleContent(article);

  // 懒加载文章内图片。渲染器已为 markdown 图片注入过一次；这里是二次兜底：
  // html:true 允许作者手写原生 <img>，它们不经过 markdown 渲染器。
  article.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    img.loading = 'lazy';
    img.decoding = 'async';
  });

  setupArticleInteractions(article);

  // 内容进入 DOM 后渲染 mermaid 图表
  void mermaidRenderer.render();

  // 手绘标注：扫描 [data-rn] 元素，进入视口时绘制
  articleRef.value = article as HTMLElement;
  void setupRoughNotation();
}

/**
 * 正文交互统一走一次事件委托：复制代码 / 标题锚点 / 图片放大。
 * 三件事共用同一个 <article> 根节点，v-html 重渲染不会解绑。
 */
function setupArticleInteractions(article: HTMLElement) {
  // 触屏横滑 .mermaid__scroll 时浏览器可能仍派发 click：用按下位移过滤，滑过就不开预览
  let pressX = 0;
  let pressY = 0;
  let pressMoved = false;

  const handlePointerDown = (event: PointerEvent) => {
    const target = event.target as Element | null;
    if (!target?.closest('.mermaid[data-processed]')) return;
    pressX = event.clientX;
    pressY = event.clientY;
    pressMoved = false;
  };

  const handlePointerMove = (event: PointerEvent) => {
    if (!pressX && !pressY) return;
    if (Math.hypot(event.clientX - pressX, event.clientY - pressY) > 8) {
      pressMoved = true;
    }
  };

  const handleClick = (event: Event) => {
    const target = event.target as Element | null;
    if (!target || !article.contains(target)) return;

    const copyButton = target.closest<HTMLButtonElement>('.copy-code-btn');
    if (copyButton) {
      void copyCode(copyButton);
      return;
    }

    const anchor = target.closest<HTMLAnchorElement>('.heading-anchor');
    if (anchor) {
      // 默认锚点跳转是瞬时硬跳且把 hash 写进历史；这里改成与 TOC 一致的平滑滚动
      event.preventDefault();
      const id = anchor.getAttribute('href')?.slice(1) ?? '';
      if (id) scrollToHeading(id);
      return;
    }

    const image = target.closest<HTMLImageElement>('img[data-lightbox]');
    if (image) {
      openLightbox(image);
      return;
    }

    // Mermaid 图表：点击卡片打开可缩放预览（拖拽平移 / 滚轮缩放 / 点选节点）
    const mermaid = target.closest<HTMLElement>('.mermaid[data-processed]');
    if (mermaid) {
      // 正在框选文字时不抢点击；触屏横滑后的 click 也不开
      const selection = window.getSelection();
      if (selection && selection.toString().length > 0) return;
      if (pressMoved) {
        pressMoved = false;
        return;
      }
      openMermaidLightbox(mermaid);
    }
  };

  const handleKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const target = event.target as Element | null;
    const image = target?.closest<HTMLImageElement>('img[data-lightbox]');
    if (image) {
      event.preventDefault();
      openLightbox(image);
      return;
    }
    const mermaid = target?.closest<HTMLElement>('.mermaid[data-processed]');
    if (mermaid) {
      event.preventDefault();
      openMermaidLightbox(mermaid);
    }
  };

  article.addEventListener('pointerdown', handlePointerDown);
  article.addEventListener('pointermove', handlePointerMove);
  article.addEventListener('click', handleClick);
  article.addEventListener('keydown', handleKeydown);
  articleCleanup = () => {
    article.removeEventListener('pointerdown', handlePointerDown);
    article.removeEventListener('pointermove', handlePointerMove);
    article.removeEventListener('click', handleClick);
    article.removeEventListener('keydown', handleKeydown);
  };
}

async function copyCode(button: HTMLButtonElement) {
  const code = resolveCopySource(button);
  if (code === null) {
    toast.add({ severity: 'error', summary: '复制失败', detail: '代码内容已失效，请刷新页面', life: 3000 });
    return;
  }
  try {
    await navigator.clipboard.writeText(code);
    if (disposed) return;
    toast.add({
      severity: 'success',
      summary: '复制成功',
      detail: '代码已复制到剪贴板',
      life: 2000,
    });
    button.textContent = '已复制';
    button.dataset.copied = 'true';
    button.classList.remove('micro-success');
    void button.offsetWidth;
    button.classList.add('micro-success');
    const timer = window.setTimeout(() => {
      copyResetTimers.delete(timer);
      button.textContent = '复制';
      delete button.dataset.copied;
      button.classList.remove('micro-success');
    }, 2000);
    copyResetTimers.add(timer);
  } catch {
    toast.add({
      severity: 'error',
      summary: '复制失败',
      detail: '无法复制到剪贴板',
      life: 3000,
    });
  }
}

function openLightbox(image: HTMLImageElement) {
  const src = image.getAttribute('src');
  if (!src) return;
  // 同文多图序列：从正文 figure 收集，←/→ 可在图间游走
  const figures = Array.from(
    document.querySelectorAll<HTMLImageElement>('.blog-detail__body img[data-lightbox]'),
  );
  const list = figures
    .map((img) => ({
      src: img.getAttribute('src') ?? '',
      alt: (img.getAttribute('alt') ?? '').trim(),
    }))
    .filter((item) => item.src);
  const index = Math.max(0, figures.indexOf(image));
  lightboxImages.value = list.length ? list : [{ src, alt: (image.getAttribute('alt') ?? '').trim() }];
  lightboxIndex.value = list.length ? index : 0;
  lightboxSrc.value = src;
  lightboxAlt.value = (image.getAttribute('alt') ?? '').trim();
}

function closeLightbox() {
  lightboxSrc.value = '';
  lightboxAlt.value = '';
  lightboxImages.value = [];
  lightboxIndex.value = 0;
}

function openMermaidLightbox(container: HTMLElement) {
  const svg = container.querySelector('svg');
  if (!svg) return;
  // 克隆一份进放大层，正文里的原图保持不动（滚动度量、主题重绘都不受影响）
  mermaidSvgHtml.value = svg.outerHTML;
  mermaidLightboxOpen.value = true;
}

function closeMermaidLightbox() {
  mermaidLightboxOpen.value = false;
  mermaidSvgHtml.value = '';
}

function openPost(targetSlug: string) {
  navigateWithTransition({ name: 'BlogDetail', params: { slug: targetSlug } });
}

function goBack() {
  goBackOrPush({ name: 'BlogList' });
}

function handleResize() {
  refreshScrollMetrics();
  requestScrollEffectsUpdate();
  updateTocIndicator();
  syncColumnScrimInsets();
}

function refreshScrollMetrics() {
  scrollRange = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
}

function updateScrollEffects() {
  scrollEffectsRafId = null;
  const currentY = window.scrollY;
  const progress = scrollRange > 0 ? Math.min(1, Math.max(0, currentY / scrollRange)) : 0;
  if (Math.abs(scrollProgress.value - progress) > PROGRESS_UPDATE_THRESHOLD || progress === 0 || progress === 1) {
    scrollProgress.value = progress;
  }

  // TOC 首尾锚定（51bff01 修复）：贴顶/贴底时 IO 判定带内无标题，由滚动位置直接归位
  anchorToScrollEdges(currentY);
}

function requestScrollEffectsUpdate() {
  if (scrollEffectsRafId !== null) return;
  scrollEffectsRafId = requestAnimationFrame(updateScrollEffects);
}

onMounted(() => {
  void loadPost();
  window.addEventListener('scroll', requestScrollEffectsUpdate, { passive: true });
  // TOC 指示器：窗口尺寸变化时重新计算位置
  window.addEventListener('resize', handleResize);
  window.addEventListener('keydown', handleKeydown);
  pageResizeObserver = new ResizeObserver(refreshScrollMetrics);
  pageResizeObserver.observe(document.body);
  refreshScrollMetrics();
  updateScrollEffects();
  syncColumnScrimInsets();
});

onUnmounted(() => {
  disposed = true;
  postLoadGeneration += 1;
  articleCleanup?.();
  copyResetTimers.forEach(timer => window.clearTimeout(timer));
  copyResetTimers.clear();
  cleanupRoughNotation();
  window.removeEventListener('scroll', requestScrollEffectsUpdate);
  window.removeEventListener('resize', handleResize);
  window.removeEventListener('keydown', handleKeydown);
  pageResizeObserver?.disconnect();
  pageResizeObserver = undefined;
  clearColumnScrimInsets();
  if (scrollEffectsRafId !== null) cancelAnimationFrame(scrollEffectsRafId);
  scrollEffectsRafId = null;
  motionLifecycle.stop();
});

/**
 * 详情页键盘约定：Esc 关闭放大层 → 退出沉浸模式 → 返回列表；
 * ←/→ 与 J/K 在版本之间移动（与编年史详情对齐）。
 * 逐级退让，避免一次 Esc 直接把人弹出文章。
 */
function handleKeydown(event: KeyboardEvent) {
  // 顶栏已经用本次 Esc 退出沉浸时，不再同时触发文章返回。
  if (event.defaultPrevented) return;
  const target = event.target as HTMLElement | null;
  const inEditable = Boolean(target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)));

  if (event.key === 'Escape') {
    if (lightboxSrc.value) {
      closeLightbox();
      return;
    }
    if (isFocused.value) return; // 沉浸模式的 Esc 由 store / 顶栏接管
    if (inEditable) return;
    goBack();
    return;
  }

  if (inEditable || lightboxSrc.value) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  const goPrev = event.key === 'ArrowLeft' || event.key === 'j' || event.key === 'J';
  const goNext = event.key === 'ArrowRight' || event.key === 'k' || event.key === 'K';
  if (!goPrev && !goNext) return;
  // 与编年史详情一致：左=上一篇，右=下一篇
  const neighbor = goPrev ? previousPost.value : nextPost.value;
  if (!neighbor) return;
  event.preventDefault();
  openPost(neighbor.slug);
}

watch(slug, () => {
  void loadPost();
});
</script>

<template>
  <div class="blog-detail" :class="{ 'blog-detail--focused': isFocused }" :data-article-slug="slug" :data-article-ready="articleReady" :data-article-failed="!!error">
    <PageDecorations />
    <ScrollProgress :progress="scrollProgress" />

    <!-- 底部溶解层：与顶栏溶解层同源，长文滚到底时内容在视口下沿柔和收住，
         悬浮的阅读舱也不再压在一行正文字上。纯渐变，不用模糊。
         水平范围 = 正文列（不含 TOC 侧栏），由 --blog-column-inset-* 实测写入。 -->
    <div class="blog-detail__bottom-fade" aria-hidden="true"></div>

    <main class="blog-detail__layout">
      <!-- Desktop TOC sidebar -->
      <BlogTocSidebar :items="tocItems" :active-id="activeSectionId" @navigate="scrollToHeading" />

      <!-- Article column -->
      <div ref="mainColumnEl" class="blog-detail__main">
        <!-- Loading -->
        <div v-if="loading" class="blog-detail__skeleton" aria-hidden="true"></div>

        <!-- Post loaded -->
        <template v-else-if="post">
          <!-- Hero -->
          <div class="blog-hero">
            <img
              v-if="post.cover"
              class="blog-hero__bg"
              :src="post.cover"
              alt=""
              aria-hidden="true"
              decoding="async"
              fetchpriority="high"
              :style="{
                viewTransitionName: isCoverTransitionActive ? 'blog-cover' : undefined,
              }"
            />
            <div class="blog-hero__overlay"></div>
            <div class="blog-hero__content">
              <h1 class="blog-hero__title">{{ post.title }}</h1>
              <div class="blog-hero__meta">
                <span>{{ formatDate(post.createdAt) }}</span>
              </div>
            </div>
          </div>

          <!-- Article -->
          <Transition name="fade-slide" appear @after-enter="articleReady = true">
            <section class="blog-detail__article">
              <header class="blog-detail__header">
                <div class="blog-detail__meta-bar">
                  <span class="meta-item">
                    <Calendar :size="15" />
                    <span>{{ formatDate(post.createdAt) }}</span>
                  </span>
                  <span v-if="post.readingMinutes" class="meta-item">
                    <Clock :size="15" />
                    <span>约 {{ post.readingMinutes }} 分钟</span>
                  </span>
                  <span v-if="post.wordCount" class="meta-item">
                    <FileText :size="15" />
                    <span>{{ post.wordCount }} 字</span>
                  </span>
                  <span v-if="post.tags.length" class="meta-tags">
                    <span v-for="tag in post.tags" :key="tag" class="meta-tag">{{ tag }}</span>
                  </span>
                </div>
                <p class="blog-detail__summary">{{ post.summary }}</p>
              </header>

              <article
                v-if="renderedContent"
                ref="articleRef"
                class="blog-detail__body article-content"
                v-html="renderedContent"
                v-memo="[renderedContent]"
              ></article>
              <p v-else class="blog-detail__empty-body">这篇还没有正文。</p>

              <footer class="blog-detail__footer">
                <!-- Post navigation -->
                <BlogPostNav :previous="previousPost" :next="nextPost" @open="openPost" />

                <!-- Related posts -->
                <BlogRelatedPosts :posts="relatedPosts" @open="openPost" />
              </footer>
            </section>
          </Transition>
        </template>

        <!-- Error -->
        <section v-else-if="error" class="blog-detail__error">
          <p>{{ error }}</p>
          <button type="button" class="blog-detail__back-button" @click="loadPost">重新加载文章</button>
          <button type="button" class="blog-detail__back-button" @click="goBack">
            <List :size="16" />
            <span>返回列表</span>
          </button>
        </section>
      </div>
    </main>

    <ReadingPod
      :progress="scrollProgress"
      :toc-items="tocItems"
      :active-id="activeSectionId"
      @top="scrollToPosition(0)"
      @navigate="scrollToHeading"
    />

    <ArticleLightbox
      :open="lightboxSrc !== ''"
      :src="lightboxSrc"
      :alt="lightboxAlt"
      :images="lightboxImages"
      :initial-index="lightboxIndex"
      @close="closeLightbox"
    />

    <MermaidLightbox
      :open="mermaidLightboxOpen"
      :svg-html="mermaidSvgHtml"
      label="Mermaid 图表预览"
      @close="closeMermaidLightbox"
    />
  </div>
</template>

<style scoped>
/* ============ Layout ============ */
.blog-detail {
  position: relative;
}

/* 阅读页底部溶解：视口固定、不拦截交互，颜色与顶栏溶解层同源。
   横向只盖正文列——TOC 侧栏不该被一层色罩糊住（与顶栏 deep 档同一套 inset）。 */
.blog-detail__bottom-fade {
  position: fixed;
  z-index: var(--z-sticky);
  right: var(--blog-column-inset-right, 0px);
  bottom: 0;
  left: var(--blog-column-inset-left, 0px);
  height: 96px;
  background: linear-gradient(
    0deg,
    rgba(var(--public-scrim-rgb), 0.9) 0%,
    rgba(var(--public-scrim-rgb), 0.55) 42%,
    rgba(var(--public-scrim-rgb), 0) 100%
  );
  pointer-events: none;
}

@media (max-width: 768px) {
  .blog-detail__bottom-fade { height: 72px; }
}

.blog-detail__layout {
  display: flex;
  gap: var(--spacing-lg);
  margin: 0 auto;
  /* PC 端空间利用率：上限 1400→1680，宽屏两侧留白收窄；
     1920 宽下正文列从约 915px 增至约 1200px，2560 超宽屏不再各空 580px */
  max-width: min(1680px, 100%);
  padding: clamp(72px, 7vw, 96px) max(16px, 3.5vw) var(--spacing-4xl);
}

/* Article column */
.blog-detail__main {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xl);
}

.blog-detail__skeleton {
  height: 400px;
  border-radius: var(--radius-xl);
  background: linear-gradient(
    100deg,
    color-mix(in srgb, var(--public-on-image-text) 18%, transparent) 20%,
    color-mix(in srgb, var(--public-on-image-text) 42%, transparent) 38%,
    color-mix(in srgb, var(--public-on-image-text) 18%, transparent) 56%
  );
  background-size: 220% 100%;
  animation: detail-skeleton-shimmer 1.4s ease-in-out infinite;
}

@keyframes detail-skeleton-shimmer {
  from { background-position: 100% 0; }
  to { background-position: -120% 0; }
}

/* ============ Hero ============ */
.blog-hero {
  position: relative;
  height: 340px;
  border-radius: var(--radius-xl);
  overflow: hidden;
  background: var(--gradient-sunrise);
  box-shadow: var(--shadow-md);
  contain: paint;
}

.blog-hero__bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 32%;
}

.blog-hero__overlay {
  position: absolute;
  inset: 0;
  /* 底部渐深：标题压在图上是长文页唯一的重叠文字，渐变得够沉才立得住 */
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--public-on-image-shadow) 18%, transparent) 0%,
    color-mix(in srgb, var(--public-on-image-shadow) 42%, transparent) 52%,
    color-mix(in srgb, var(--public-on-image-shadow) 92%, transparent) 100%
  );
}

.blog-hero__content {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  padding: var(--spacing-2xl);
  z-index: 1;
}

.blog-hero__title {
  margin: 0 0 var(--spacing-sm);
  font-size: clamp(1.75rem, 4vw, 2.75rem);
  font-weight: var(--font-weight-bold);
  color: var(--public-on-image-text);
  font-family: var(--font-family-display-serif);
  text-shadow: 0 2px 12px var(--public-on-image-shadow);
  line-height: var(--line-height-tight);
}

.blog-hero__meta {
  color: var(--public-on-image-muted);
  font-size: var(--font-size-sm);
  display: flex;
  gap: var(--spacing-md);
}

/* ============ Article Card ============ */
.blog-detail__article {
  padding: var(--spacing-3xl);
  display: grid;
  gap: var(--spacing-2xl);
  position: relative;
  overflow: hidden;
  border: 1px solid var(--surface-card-border);
  border-radius: var(--surface-card-radius);
  /* 长文阅读的清晰度优先：表面再不透明一点，正文与底色的对比度更稳；
     同时保持无 backdrop-filter（长卡片滚动时逐帧重采样代价过高）。 */
  background-color: color-mix(in srgb, var(--surface-card-bg-strong) 96%, transparent);
  background-image: var(--surface-card-face);
  box-shadow: var(--surface-card-shadow);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  /* 注意：这里刻意不加 content-visibility: auto。
     跳过屏外渲染时标题的几何位置是估算值，会导致
     目录点击跳转落点漂移、IntersectionObserver 高亮章节与实际阅读位置错位、
     以及移动端长文滚动中反复 relayout 带来的顿挫感——三者都指向同一根因。
     正文性能由 v-memo（跳过 vnode diff）+ 图片懒加载承担。 */
}

/* 卡片顶缘由 3px 彩色横条收成 1px 发丝线：长文页的第一屏不该被一条装饰带
   抢走注意力，清晰感来自层次而非色块 */
.blog-detail__article::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    color-mix(in srgb, var(--color-primary) 60%, transparent) 22%,
    color-mix(in srgb, var(--color-accent) 60%, transparent) 78%,
    transparent
  );
}

/* ============ Header / Meta Bar ============ */
/* grid/flex 子项默认 min-width:auto（AGENTS 坑点清单）：正文里的表格、
   代码块、超长无空格 URL 的 min-content 会把整个正文列顶出卡片宽度——
   移动端被卡片的 overflow:hidden 裁掉右侧，肉眼看就是"内容被切掉一截"。
   显式归零让子项收缩到列宽，横向溢出交给内部各自的 overflow-x 滚动容器。 */
.blog-detail__article > * {
  min-width: 0;
}

.blog-detail__header {
  display: grid;
  gap: var(--spacing-lg);
}

.blog-detail__meta-bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-md);
  align-items: center;
  padding-bottom: var(--spacing-lg);
  border-bottom: 1px solid var(--color-border);
}

.meta-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--color-text-tertiary);
  font-size: var(--font-size-sm);
  transition: color var(--transition-fast);
}

.meta-item:hover {
  color: var(--color-text-secondary);
}

.meta-item :deep(svg) {
  flex-shrink: 0;
  opacity: 0.7;
}

.meta-tags {
  display: inline-flex;
  gap: var(--spacing-xs);
  flex-wrap: wrap;
}

.meta-tag {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  font-family: var(--font-family-mono);
  font-size: 0.75rem;
  font-weight: 500;
  background: rgba(var(--color-primary-rgb), 0.1);
  border: 1px solid rgba(var(--color-primary-rgb), 0.2);
  /* 霞光紫原色压在近白的胶囊底上只有 2.0:1（远低于 AA 4.5:1）。
     按正文主色混深：保留紫色相，浅暗两模式各自收敛到可读区间。 */
  color: color-mix(in srgb, var(--accent) 55%, var(--text-main));
  padding: 2px 10px;
  transition: all var(--transition-normal);
}

.meta-tag:hover {
  background: rgba(var(--color-primary-rgb), 0.18);
  border-color: rgba(var(--color-primary-rgb), 0.4);
  transform: translateY(-1px);
}

/* 摘要块：去掉悬停光泽扫过——长文页的首屏元素不该在鼠标经过时"闪一下"，
   改成一条更细的语义色标 + 更实的底色，读起来更定。 */
.blog-detail__summary {
  margin: 0;
  color: color-mix(in srgb, var(--color-text) 78%, transparent);
  line-height: 1.72;
  font-size: var(--font-size-lg);
  padding: calc(var(--spacing-lg) - 2px) var(--spacing-xl);
  background: color-mix(in srgb, var(--color-surface-2) 82%, transparent);
  border-left: 3px solid color-mix(in srgb, var(--color-primary) 72%, transparent);
  border-radius: var(--radius-md);
  position: relative;
  overflow: hidden;
}

/* ============ Footer 容器（卡片内容在 BlogPostNav / BlogRelatedPosts） ============ */
.blog-detail__footer {
  display: grid;
  gap: var(--spacing-2xl);
}

/* 空正文占位：此前内容为空时正文区是一片空白，读者会以为页面没加载完 */
.blog-detail__empty-body {
  margin: 0;
  padding: var(--spacing-2xl);
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-md);
  color: var(--color-text-tertiary);
  text-align: center;
  font-size: var(--font-size-sm);
}

/* ============ Error ============ */
.blog-detail__error {
  padding: var(--spacing-3xl);
  display: grid;
  gap: var(--spacing-lg);
  text-align: center;
  color: var(--color-text-secondary);
  border: 1px solid var(--surface-card-border);
  border-radius: var(--surface-card-radius);
  background: var(--surface-card-bg-strong);
  box-shadow: var(--surface-card-shadow);
}

.blog-detail__back-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-xs);
  justify-self: center;
  min-height: 40px;
  padding: 0 var(--spacing-lg);
  border: 0;
  border-radius: var(--radius-md);
  color: var(--on-accent);
  background: var(--color-primary);
  font: inherit;
  font-weight: var(--font-weight-semibold);
  cursor: pointer;
  transition: transform var(--transition-fast), background var(--transition-fast);
}

.blog-detail__back-button:hover {
  transform: translateY(-1px);
  background: var(--color-primary-dark);
}

/* ============ Fade Transition ============ */
.fade-slide-enter-active {
  transition: opacity 0.5s var(--ease-out-expo), transform 0.5s var(--ease-out-expo);
}

.fade-slide-leave-active {
  transition: opacity 0.3s var(--ease-out-expo), transform 0.3s var(--ease-out-expo);
}

.fade-slide-enter-from {
  opacity: 0;
  transform: translateY(20px);
}

.fade-slide-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}

/* ============ 入场编排 ============ */
/* 文章区已有整体 fade-slide；这里让内部四大块按 时间轴级联上浮，
   配合 v-else-if 切换（换文章时重放），阅读页也有"翻页"的呼吸感。 */
@keyframes detail-rise {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.blog-hero {
  animation: detail-rise 0.55s var(--ease-out-expo) both;
}

.blog-detail__header {
  animation: detail-rise 0.55s var(--ease-out-expo) 0.08s both;
}

.blog-detail__body {
  animation: detail-rise 0.55s var(--ease-out-expo) 0.16s both;
}

.blog-detail__footer {
  animation: detail-rise 0.55s var(--ease-out-expo) 0.24s both;
}

@media (prefers-reduced-motion: reduce) {
  .blog-hero,
  .blog-detail__header,
  .blog-detail__body,
  .blog-detail__footer {
    animation: none;
  }
}

/* ============ Mobile ============ */
@media (max-width: 768px) {
  /* 小屏入场行程收拢：14px 在小视口占比更大 */
  @keyframes detail-rise {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .blog-detail__layout {
    /* 顶：让过移动端固定顶栏（8px + 44px）与刘海安全区 */
    padding: calc(74px + env(safe-area-inset-top, 0px)) 14px calc(96px + env(safe-area-inset-bottom, 0px));
    gap: 16px;
  }

  .blog-detail__article {
    padding: 18px 16px 20px;
    border-radius: 18px;
    gap: 20px;
  }

  .blog-hero {
    height: 220px;
    border-radius: 18px;
  }

  .blog-hero__content {
    padding: 16px;
  }

  .blog-hero__title {
    font-size: clamp(1.4rem, 6.4vw, 1.85rem);
    letter-spacing: -0.01em;
  }

  .blog-detail__summary {
    padding: 14px 16px;
    font-size: 1rem;
    line-height: 1.66;
  }

  .blog-detail__meta-bar {
    gap: 8px 12px;
    padding-bottom: 14px;
  }

  .meta-item {
    font-size: var(--font-size-xs);
  }
}
</style>

<!--
  正文 v-html 内容样式（第二区块，非 scoped）：
  v-html 生成的 DOM 没有 scoped data-v 属性，原实现用约 50 条 `.blog-detail__body :deep(...)`
  穿透；这里改为普通全局样式并以 `.blog-detail__body` 命名空间隔离（该类仅存在于本页文章体），
  规则内容与原实现逐条一致。
-->
<style>
/* ============ Article Body ============ */
/* 正文的"清晰感"来自三件事：足够的对比度、稳定的行高、克制的字距。
   颜色不再直接用 secondary（在暖底上偏灰褐、长段落读久了发糊），
   改为向正文主色收敛的混合值——深色模式下自动等价于原亮度。 */
.blog-detail__body {
  font-size: var(--reading-font-size, var(--font-size-base));
  line-height: var(--reading-line-height, var(--line-height-relaxed));
  color: color-mix(in srgb, var(--color-text) 86%, transparent);
  letter-spacing: 0.004em;
  /* 长词兜底：无空格的长 URL / 长变量名在窄屏上会顶破正文列与卡片，
     必须允许在任意点断行（anywhere 同时参与 min-content 计算，
     从源头避免把容器撑宽，而不仅是视觉截断）。 */
  overflow-wrap: anywhere;
  /* 中文行长上限：52em ≈ 52 个汉字/行（1em 约等于一个全角字）。
     曾收到 44em（约 44 字）偏挤——卡片按图铺满后两侧空太多；
     52 仍在可读区间，不至于回到改版前 60+ 字串行。 */
  --reading-measure: 52em;
}

/* 文本类直接子元素统一收窄并居中；图片/表格/图表在下方单独放开，
   仍按卡片原宽铺满，行长收敛不牺牲大图的观感。 */
.blog-detail__body > p,
.blog-detail__body > ul,
.blog-detail__body > ol,
.blog-detail__body > blockquote,
.blog-detail__body > h2,
.blog-detail__body > h3,
.blog-detail__body > h4,
.blog-detail__body > h5,
.blog-detail__body > h6,
.blog-detail__body > hr,
.blog-detail__body > pre {
  max-width: var(--reading-measure);
  margin-inline: auto;
}

.blog-detail__body p {
  line-height: var(--reading-line-height, 1.85);
  color: inherit;
  margin: var(--spacing-lg) 0;
}

/* 相邻段落之间给一点额外呼吸：苹果式长文的节奏靠留白而非分隔线 */
.blog-detail__body p + p {
  margin-top: calc(var(--spacing-lg) + 2px);
}

.blog-detail__body a {
  color: var(--public-link, var(--accent));
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 3px;
  transition: color var(--transition-fast), background-color var(--transition-fast), text-decoration-thickness var(--transition-fast);
}

.blog-detail__body a:hover {
  color: var(--public-link-hover, var(--color-primary));
  text-decoration-thickness: 2px;
  background: color-mix(in srgb, var(--accent) 10%, transparent);
}

.blog-detail__body a:focus-visible {
  outline: 2px solid var(--public-focus-ring, var(--accent));
  outline-offset: 3px;
  border-radius: 2px;
  color: var(--color-text);
  background: color-mix(in srgb, var(--accent) 12%, transparent);
}

.blog-detail__body a[data-external-link]::after {
  content: ' ↗';
  display: inline-block;
  font-size: 0.8em;
  text-decoration: none;
}

.blog-detail__body a[data-link-invalid] {
  color: var(--color-text-tertiary);
  cursor: not-allowed;
  text-decoration-style: dashed;
}

.blog-detail__body h2,
.blog-detail__body h3,
.blog-detail__body h4 {
  margin-top: var(--spacing-3xl);
  margin-bottom: var(--spacing-md);
  color: var(--color-text);
  font-weight: var(--font-weight-semibold);
  font-family: var(--font-family-display-serif);
  transition: all var(--transition-normal);
  position: relative;
  /* 目录与原生锚点复用同一让位距离，落在顶栏渐隐之外。 */
  scroll-margin-top: var(--article-topbar-clearance, 88px);
}

/* === 标题锚点：hover/focus 时才浮现，不干扰正文节奏 === */
.blog-detail__body .heading-anchor {
  display: inline-block;
  margin-left: 0.4em;
  padding: 0 0.28em;
  border-radius: var(--radius-sm);
  color: var(--color-primary);
  font-family: var(--font-family-mono);
  font-size: 0.62em;
  font-weight: 700;
  line-height: 1.6;
  vertical-align: 0.24em;
  text-decoration: none;
  opacity: 0;
  transform: translateX(-4px);
  transition: opacity 0.2s ease, transform 0.24s var(--ease-out-expo), background-color 0.2s ease;
}

.blog-detail__body h2:hover .heading-anchor,
.blog-detail__body h3:hover .heading-anchor,
.blog-detail__body h2:focus-within .heading-anchor,
.blog-detail__body h3:focus-within .heading-anchor {
  opacity: 0.72;
  transform: none;
}

.blog-detail__body .heading-anchor:hover,
.blog-detail__body .heading-anchor:focus-visible {
  opacity: 1;
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  text-decoration: none;
}

/* 触屏没有 hover：锚点常驻，否则永远点不到 */
@media (hover: none) {
  .blog-detail__body .heading-anchor { opacity: 0.5; transform: none; }
}

/* === 图片：figure + 图注 + 可放大提示 === */
.blog-detail__body .article-figure {
  margin: var(--spacing-xl) 0;
}

/* 媒体统一不出列：所有点位的图/视频/嵌入在桌面端也不允许超过正文列宽
   （移动端此前已有同款规则，桌面端同样需要——外链大图与内嵌播放器
   不受 markdown 渲染器的懒加载处理覆盖） */
.blog-detail__body img,
.blog-detail__body video,
.blog-detail__body iframe {
  max-width: 100%;
}

.blog-detail__body img {
  height: auto;
}

.blog-detail__body .article-figure img {
  display: block;
  width: 100%;
  border-radius: var(--radius-md);
  cursor: zoom-in;
  transition: transform 0.32s var(--ease-out-expo), box-shadow 0.32s var(--ease-standard);
}

.blog-detail__body .article-figure img:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-md);
}

.blog-detail__body .article-figure img:focus-visible {
  outline: 2px solid var(--public-focus-ring, var(--accent));
  outline-offset: 3px;
}

.blog-detail__body .article-figure__caption {
  margin-top: 10px;
  color: var(--color-text-tertiary);
  font-size: var(--font-size-sm);
  line-height: 1.6;
  text-align: center;
}

/* === 表格：窄屏改为容器内横向滚动，而不是撑破正文列 === */
.blog-detail__body .article-table-scroll {
  max-width: 100%;
  margin: var(--spacing-xl) 0;
  overflow-x: auto;
  border-radius: var(--radius-md);
  overscroll-behavior-x: contain;
}

.blog-detail__body .article-table-scroll:focus-visible {
  outline: 2px solid var(--public-focus-ring, var(--accent));
  outline-offset: 3px;
}

.blog-detail__body .article-table-scroll > table {
  margin: 0;
}

/* === 任务列表 === */
.blog-detail__body .task-list-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
}

.blog-detail__body .task-list-item::marker {
  content: '';
}

.blog-detail__body .task-list-checkbox {
  flex: 0 0 auto;
  width: 15px;
  height: 15px;
  margin-top: 0.34em;
  accent-color: var(--color-primary);
  opacity: 0.9;
}

.blog-detail__body .task-list-item--done {
  color: var(--color-text-tertiary);
  text-decoration: line-through;
  text-decoration-color: color-mix(in srgb, var(--color-text-tertiary) 55%, transparent);
}

/* === 首字下沉：给长文一个明确的起点 === */
.blog-detail__body p[data-dropcap]::first-letter {
  float: left;
  margin: 0.06em 0.1em 0 0;
  color: var(--color-primary);
  font-family: var(--font-family-display-serif);
  font-size: 3.1em;
  font-weight: 600;
  line-height: 0.86;
}

@media (prefers-reduced-motion: reduce) {
  .blog-detail__body .heading-anchor,
  .blog-detail__body .article-figure img { transition: none; }
}

.blog-detail__body h2 {
  font-size: var(--font-size-2xl);
  padding-bottom: var(--spacing-sm);
  border-bottom: 2px solid var(--color-border);
}

.blog-detail__body h2::before {
  content: '';
  position: absolute;
  bottom: -2px;
  left: 0;
  width: 0;
  height: 2px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-accent));
  transition: width 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}

.blog-detail__body h3 {
  font-size: var(--font-size-xl);
}

.blog-detail__body h4 {
  font-size: var(--font-size-lg);
}

.blog-detail__body pre {
  background: var(--color-surface-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding: var(--spacing-lg);
  overflow-x: auto;
  font-family: var(--font-family-mono);
  font-size: var(--font-size-sm);
  transition: all var(--transition-normal);
  position: relative;
}

.blog-detail__body code {
  background: var(--color-surface-2);
  padding: 0.2em 0.4em;
  border-radius: var(--radius-sm);
  font-family: var(--font-family-mono);
  font-size: 0.9em;
  transition: all var(--transition-fast);
}

.blog-detail__body pre code {
  background: none;
  padding: 0;
}

.blog-detail__body blockquote {
  border-left: 4px solid var(--color-primary);
  padding-left: var(--spacing-lg);
  margin: var(--spacing-xl) 0;
  color: var(--color-text-secondary);
  font-style: italic;
  font-family: var(--font-family-display-serif);
  transition: all var(--transition-normal);
  position: relative;
}

.blog-detail__body blockquote::before {
  content: '"';
  position: absolute;
  top: -10px;
  left: var(--spacing-md);
  font-size: 3rem;
  color: var(--color-primary);
  opacity: 0.2;
  transition: opacity var(--transition-normal);
}

.blog-detail__body blockquote:hover {
  border-left-width: 6px;
  padding-left: calc(var(--spacing-lg) - 2px);
  background: rgba(var(--color-primary-rgb), 0.03);
}

.blog-detail__body blockquote:hover::before {
  opacity: 0.4;
}

.blog-detail__body ul,
.blog-detail__body ol {
  padding-left: var(--spacing-2xl);
  margin: var(--spacing-lg) 0;
}

.blog-detail__body li {
  margin: var(--spacing-sm) 0;
  line-height: var(--reading-line-height, var(--line-height-relaxed));
  transition: all var(--transition-fast);
  position: relative;
}

.blog-detail__body li::marker {
  color: var(--color-primary);
}

/* ============ Tables ============ */
/* 表格用 display:block + overflow-x 换取窄屏横向滚动：markdown-it 不生成外层容器，
   这里只能作用在 table 自身；border-collapse 仍由内部表格布局处理。 */
.blog-detail__body table {
  display: block;
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  border-collapse: collapse;
  margin: var(--spacing-xl) 0;
  font-size: var(--font-size-sm);
}

.blog-detail__body th,
.blog-detail__body td {
  padding: var(--spacing-sm) var(--spacing-md);
  border: 1px solid var(--color-border);
  text-align: left;
  vertical-align: top;
  line-height: var(--line-height-normal, 1.6);
}

.blog-detail__body th {
  background: var(--color-surface-2);
  color: var(--color-text);
  font-weight: var(--font-weight-semibold);
  white-space: nowrap;
}

.blog-detail__body tr:nth-child(even) td {
  background: color-mix(in srgb, var(--color-surface-2) 55%, transparent);
}

.blog-detail__body td code {
  white-space: nowrap;
}

/* ============ Code Blocks (Terminal Style) ============ */
.blog-detail__body .code-block-wrapper {
  border-radius: 12px;
  overflow: hidden;
  margin: 1.5em 0;
  box-shadow: var(--shadow-md);
}

.blog-detail__body .code-block-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 16px;
  background: var(--bg-glass-strong);
  border-bottom: 1px solid var(--border-glass);
}

.blog-detail__body .code-dots {
  display: flex;
  gap: 6px;
}

.blog-detail__body .code-dots .dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

/* macOS 交通灯：GitHub commit 惯例色，明暗主题通用 */
.blog-detail__body .dot--red { background: #ff5f57; }
.blog-detail__body .dot--yellow { background: #febc2e; }
.blog-detail__body .dot--green { background: #28c840; }

.blog-detail__body .code-lang {
  font-family: var(--font-family-mono);
  font-size: 12px;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 1px;
}

.blog-detail__body .code-block-header .copy-code-btn {
  margin-left: auto;
  background: none;
  border: none;
  cursor: pointer;
  color: var(--text-dim);
  font-size: 12px;
  scale: 1;
  transition: color var(--transition-fast), scale var(--press-out) var(--ease-spring);
  display: flex;
  align-items: center;
  gap: 4px;
}

.blog-detail__body .code-block-header .copy-code-btn:active {
  scale: var(--press-sink);
  transition-duration: var(--press-in);
  transition-timing-function: var(--ease-standard);
}

.blog-detail__body .code-block-header .copy-code-btn:hover {
  color: var(--accent);
}

.blog-detail__body .code-block-wrapper pre.hljs {
  margin: 0;
  border-radius: 0;
  border: none;
}

.blog-detail__body .code-block-wrapper pre.hljs code {
  display: block;
  padding: var(--spacing-lg);
  overflow-x: auto;
  font-family: var(--font-family-mono);
  font-size: 14px;
  line-height: 1.6;
  color: var(--code-text, #d8c9bb);
  background: var(--code-surface, #2c241e);
}

/* Dark theme code block — 纯净无光晕 */
[data-theme="dark"] .blog-detail__body pre.hljs {
  box-shadow: var(--shadow-md);
}

/* ============ Mermaid / Math ============ */
.blog-detail__body .mermaid {
  /* 块级而不是 flex：超宽图在 flex 容器里配 justify-content:center 时，溢出的左半截会
     被裁掉且滚不回去（经典 flex 溢出问题）。块级 + 子元素 margin-inline:auto 能做到
     「放得下居中、放不下左对齐且两端都能滚到」。 */
  display: block;
  margin: var(--spacing-xl) 0;
  padding: var(--spacing-xl);
  position: relative;
  isolation: isolate;
  background:
    radial-gradient(circle at 15% 10%, rgba(var(--color-primary-rgb), 0.08), transparent 34%),
    var(--color-surface-2);
  border: 1px solid var(--color-border-medium);
  border-radius: var(--radius-lg);
  min-height: 80px;
  box-shadow: inset 0 1px 0 var(--surface-card-highlight), var(--shadow-sm);
  cursor: zoom-in;
  transition:
    background-color 0.35s var(--ease-standard),
    border-color 0.35s var(--ease-standard),
    box-shadow 0.35s var(--ease-standard),
    transform 0.28s var(--ease-out-expo);
}

.blog-detail__body .mermaid:hover {
  border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border-medium));
  box-shadow: inset 0 1px 0 var(--surface-card-highlight), var(--shadow-hover-sm);
}

.blog-detail__body .mermaid:focus-visible {
  outline: 2px solid var(--public-focus-ring, var(--color-primary));
  outline-offset: 3px;
}

.blog-detail__body .mermaid:active {
  scale: 0.995;
  transition-duration: var(--press-in, 90ms);
  transition-timing-function: var(--ease-standard);
}

/* 触屏没有 hover 提示：角落常驻「缩放」徽标，否则用户不知道图能点开 */
@media (hover: none) {
  .blog-detail__body .mermaid[data-processed]::after {
    content: '缩放';
    position: absolute;
    top: 10px;
    right: 10px;
    z-index: 2;
    padding: 4px 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-surface-2) 88%, transparent);
    border: 1px solid var(--color-border-medium);
    color: var(--text-muted);
    font: 600 0.68rem/1 var(--font-family-mono);
    pointer-events: none;
  }
}

/* 图表卡片的横向滚动层（由 useMermaidRenderer 在渲染后包上）：
   卡片负责背景与边框，这里只负责滚动，两端渐隐留给窄屏那一段 */
.blog-detail__body .mermaid__scroll {
  overflow-x: auto;
  overscroll-behavior-x: contain;
}

.blog-detail__body .mermaid svg {
  display: block;
  /* 宽高由 useMermaidRenderer 按 viewBox 写死成自然尺寸（内联样式），这里只兜底：
     任何站点样式都不该再把图压回容器宽度——那正是手机上「图在、字没了」的原因 */
  max-width: none;
  margin-inline: auto;
  height: auto;
  overflow: visible;
  /* mermaid 是异步渲染后突然插入的，淡入消除"蹦出来"的生硬感；
     主题重绘替换 SVG 时会重放一次，等效一次轻量交叉淡化 */
  animation: mermaid-fade-in 0.45s var(--ease-out-expo) both;
}

@keyframes mermaid-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.blog-detail__body .katex-display {
  margin: var(--spacing-xl) 0;
  overflow-x: auto;
  overflow-y: hidden;
  padding: var(--spacing-md) 0;
}

.blog-detail__body .katex {
  font-size: 1.1em;
}

.blog-detail__body .math-block {
  margin: var(--spacing-xl) 0;
  padding: var(--spacing-lg) var(--spacing-xl);
  background: var(--color-surface-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  overflow-x: auto;
}

/* RoughNotation 手绘标注：移除 <mark> 默认黄色背景，由 SVG 覆盖 */
.blog-detail__body mark[data-rn] {
  background: transparent;
  color: inherit;
  border-radius: 2px;
}

/* ============ Mobile（正文内容部分） ============ */
@media (max-width: 768px) {
  .blog-detail__body {
    /* 小屏正文基准字号：16px 在 390 宽下每行约 22 字，是中文长文最舒服的区间 */
    font-size: max(16px, var(--reading-font-size, 16px));
  }

  .blog-detail__body h2 {
    font-size: var(--font-size-lg);
    margin-top: var(--spacing-2xl);
    scroll-margin-top: var(--article-topbar-clearance, 74px);
  }

  .blog-detail__body h3 {
    font-size: var(--font-size-base);
    margin-top: var(--spacing-xl);
    scroll-margin-top: var(--article-topbar-clearance, 74px);
  }

  .blog-detail__body pre {
    overflow-x: auto;
    max-width: 100%;
    /* 横向滚动区的两端渐隐：小屏上代码块几乎必然溢出，
        渐隐比硬切更容易看出"这里可以横滑" */
    -webkit-mask-image: var(--edge-fade-x);
    mask-image: var(--edge-fade-x);
  }

  .blog-detail__body .article-table-scroll {
    -webkit-mask-image: var(--edge-fade-x);
    mask-image: var(--edge-fade-x);
  }

  /* 图表按自然尺寸渲染后窄屏必然溢出：收紧卡片留白把宽度让给图，
     并沿用与代码块/表格相同的两端渐隐——比硬切更容易看出「这里可以横滑」。
     渐隐只作用于外层 24px 带，居中且放得下的窄图不会被误伤。 */
  .blog-detail__body .mermaid {
    margin: var(--spacing-lg) 0;
    padding: var(--spacing-md);
  }

  .blog-detail__body .mermaid__scroll {
    -webkit-mask-image: var(--edge-fade-x);
    mask-image: var(--edge-fade-x);
  }

  /* 窄屏图表布局被过渡时长污染：design-tokens.css 的移动端块里有一条
     `* { transition-duration: 0.3s !important }`，而 transition-property 的初始值是
     all——于是每个元素都在过渡包括 width/height 在内的全部属性。mermaid 量标签尺寸时
     读到的正是过渡中间态，同一条流程图在 ≤768px 下会被排成 4~6 倍宽（实测 390px 视口
     4125px、700px 视口 9464px，而 769px 起只有 1679px）。图表节点不需要过渡，
     这里在卡片内部把时长归零即可；卡片本身的主题色过渡不受影响。 */
  .blog-detail__body .mermaid * {
    transition-duration: 0s !important;
  }

  .blog-detail__body img {
    max-width: 100%;
    height: auto;
  }

  /* 首字下沉在小屏会挤压首行，取消 */
  .blog-detail__body p[data-dropcap]::first-letter {
    float: none;
    margin: 0;
    font-size: inherit;
    font-weight: inherit;
    line-height: inherit;
  }

  .blog-detail__body h2::before,
  .blog-detail__body blockquote::before {
    display: none;
  }

  /* 标题锚点在触屏上按下即触发，给足热区 */
  .blog-detail__body .heading-anchor {
    padding: 0 0.5em;
    font-size: 0.72em;
  }
}

/* ============ Dark Mode: 博客内容反色优化 ============ */
/*
 * 主题选择器统一用 [data-theme="dark"]（AGENTS 约定；theme store 在同一函数里
 * 恒同步设置 .dark-theme class 与 data-theme 属性，见 stores/theme.ts:101-102）。
 */

/* 深色模式下：白底图片反色（hue-rotate 保持彩色不失真），排除照片(data-no-invert)。
   transition 放基态：进出悬停两个方向都有过渡（原先只在 :hover 上，移出瞬间会跳变）。 */
[data-theme="dark"] .blog-detail__body img:not([data-no-invert]) {
  filter: invert(0.92) hue-rotate(180deg) brightness(0.95) contrast(0.95);
  transition: filter 0.3s ease;
}

[data-theme="dark"] .blog-detail__body img:not([data-no-invert]):hover {
  filter: none;
}

/* Mermaid 会按主题重新渲染，深色页面不再出现突兀的白色孤岛。 */
[data-theme="dark"] .blog-detail__body .mermaid {
  background:
    radial-gradient(circle at 15% 10%, rgba(255, 179, 105, 0.1), transparent 36%),
    linear-gradient(145deg, #211a16, #17120f);
  border-color: rgba(255, 179, 105, 0.2);
  color: var(--public-on-image-text);
  box-shadow:
    inset 0 1px 0 var(--surface-card-highlight),
    0 14px 34px var(--public-on-image-shadow);
}

[data-theme="dark"] .blog-detail__body .mermaid svg {
  filter: none;
}

[data-theme="dark"] .blog-detail__body .mermaid svg .edgeLabel {
  background-color: #241f1a;
}

/* 深色模式：代码块周围 pre 背景与硬编码 #282c34 统一 */
[data-theme="dark"] .blog-detail__body pre:not(.hljs) {
  background: var(--color-surface-3);
}

/* 深色模式：行内 code 背景与文字对比度增强 */
[data-theme="dark"] .blog-detail__body code:not(.hljs code) {
  background: rgba(255, 179, 105, 0.12);
  color: var(--color-primary-light);
}

/* 深色模式：blockquote 引用块微调 */
[data-theme="dark"] .blog-detail__body blockquote {
  background: rgba(var(--color-primary-rgb), 0.05);
}

/* ============ 滚动条（页内滚动容器） ============ */
/*
 * 全局滚动条（main.css）是 10px 主题色渐变滑块 + 实色轨道，用在正文里的
 * 代码块/图表容器上会盖住卡片表面、显得笨重。这里统一收敛为 6px 细滚动条：
 * 轨道全透明融入卡片，滑块静息低调、悬停点亮为强调色；Firefox 走
 * scrollbar-width/scrollbar-color。
 */
.blog-detail__body pre,
.blog-detail__body .mermaid__scroll,
.blog-detail__body .katex-display,
.blog-detail__body .math-block {
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--text-dim) 42%, transparent) transparent;
}

.blog-detail__body pre::-webkit-scrollbar,
.blog-detail__body .mermaid__scroll::-webkit-scrollbar,
.blog-detail__body .katex-display::-webkit-scrollbar,
.blog-detail__body .math-block::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.blog-detail__body pre::-webkit-scrollbar-track,
.blog-detail__body .mermaid__scroll::-webkit-scrollbar-track,
.blog-detail__body .katex-display::-webkit-scrollbar-track,
.blog-detail__body .math-block::-webkit-scrollbar-track {
  background: transparent;
}

.blog-detail__body pre::-webkit-scrollbar-thumb,
.blog-detail__body .mermaid__scroll::-webkit-scrollbar-thumb,
.blog-detail__body .katex-display::-webkit-scrollbar-thumb,
.blog-detail__body .math-block::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--text-dim) 42%, transparent);
  border-radius: 999px;
}

.blog-detail__body pre::-webkit-scrollbar-thumb:hover,
.blog-detail__body .mermaid__scroll::-webkit-scrollbar-thumb:hover,
.blog-detail__body .katex-display::-webkit-scrollbar-thumb:hover,
.blog-detail__body .math-block::-webkit-scrollbar-thumb:hover {
  background: color-mix(in srgb, var(--accent) 55%, transparent);
}

/* 页面级滚动条仅在博客详情在场时收敛（:has 自限定，离开本页即恢复全局样式） */
html:has(.blog-detail) {
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--color-primary) 42%, transparent) transparent;
}

html:has(.blog-detail)::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

html:has(.blog-detail)::-webkit-scrollbar-track {
  background: transparent;
}

html:has(.blog-detail)::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--color-primary) 40%, transparent);
  border: 0;
  border-radius: 999px;
}

html:has(.blog-detail)::-webkit-scrollbar-thumb:hover {
  background: color-mix(in srgb, var(--color-primary) 65%, transparent);
}

@media (prefers-reduced-motion: reduce) {
  .blog-detail__body .mermaid svg {
    animation: none;
  }
}
</style>
