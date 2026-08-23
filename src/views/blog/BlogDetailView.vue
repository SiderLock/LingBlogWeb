<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useToast } from 'primevue/usetoast';
import { storeToRefs } from 'pinia';
import MarkdownIt from 'markdown-it';
import DOMPurify from 'dompurify';
import { ArrowLeft, ArrowRight, Calendar, Clock, FileText, List } from '@lucide/vue';
import { isCoverTransitionActive, useViewTransition } from '@/composables/useViewTransition';
import ScrollProgress from '../../components/common/ScrollProgress.vue';
import ReadingPod from '../../components/blog/ReadingPod.vue';
import PageDecorations from '../../components/common/PageDecorations.vue';
import { api } from '../../services/api';
import type { BlogPostPayload } from '../../types/models';
import { useAppStore } from '../../stores/app';
import { useThemeStore } from '../../stores/theme';
import { setPageMeta } from '../../services/seo';
import { useFocusMode } from '../../composables/useFocusMode';
import { useRoughNotation } from '../../composables/useRoughNotation';
import { getSafeLinkAttributes, normalizeUrl } from '../../utils/url';
import { makeMarkdownLinkInert } from '../../utils/markdownLinks';
import { useMotionLifecycle } from '../../composables/useMotionLifecycle';

type HighlightCore = typeof import('highlight.js/lib/core').default;
type HighlightLanguage = 'javascript' | 'typescript' | 'python' | 'java' | 'css' | 'xml';

let highlighter: HighlightCore | null = null;

const highlightLanguageLoaders: Record<HighlightLanguage, () => Promise<{ default: Parameters<HighlightCore['registerLanguage']>[1] }>> = {
  javascript: () => import('highlight.js/lib/languages/javascript'),
  typescript: () => import('highlight.js/lib/languages/typescript'),
  python: () => import('highlight.js/lib/languages/python'),
  java: () => import('highlight.js/lib/languages/java'),
  css: () => import('highlight.js/lib/languages/css'),
  xml: () => import('highlight.js/lib/languages/xml'),
};

const highlightLanguageAliases: Record<string, HighlightLanguage> = {
  javascript: 'javascript', js: 'javascript', jsx: 'javascript',
  typescript: 'typescript', ts: 'typescript', tsx: 'typescript',
  python: 'python', py: 'python',
  java: 'java', css: 'css',
  xml: 'xml', html: 'xml', vue: 'xml',
};

const route = useRoute();
const router = useRouter();
const toast = useToast();
const appStore = useAppStore();
const themeStore = useThemeStore();
const { publishedPosts } = storeToRefs(appStore);
const { isDark } = storeToRefs(themeStore);
const { navigateWithTransition } = useViewTransition(router);
const motionLifecycle = useMotionLifecycle();
motionLifecycle.start();
const slug = computed(() => route.params.slug as string);
const post = ref<BlogPostPayload | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);
const tocItems = ref<Array<{ id: string; text: string; level: number }>>([]);
const activeSectionId = ref('');
let copyButtonCleanup: (() => void) | undefined;
const copyResetTimers = new Set<number>();
let disposed = false;

// 阅读进度：单一被动 scroll 管线，滚动时才申请一帧。
const scrollProgress = ref(0);

// 聚焦模式（延迟绑定）
const { isFocused, rebind: rebindFocusMode } = useFocusMode();

// IntersectionObserver 引用
let activeSectionObserver: IntersectionObserver | undefined;
// TOC 指示器
const tocIndicatorRef = ref<HTMLElement | null>(null);

// RoughNotation 手绘标注（IntersectionObserver 驱动）
const articleRef = ref<HTMLElement | null>(null);
const { setup: setupRoughNotation, cleanup: cleanupRoughNotation } = useRoughNotation(articleRef);

let scrollEffectsRafId: number | null = null;
let pageResizeObserver: ResizeObserver | undefined;
let scrollRange = 0;
let postLoadGeneration = 0;
let mermaidModulePromise: Promise<typeof import('mermaid')> | undefined;
let mermaidRenderGeneration = 0;
let mermaidThemeRerenderTimer: number | undefined;
let mermaidVisibilityObserver: IntersectionObserver | undefined;
const mermaidFrameResolvers = new Map<number, (active: boolean) => void>();

const markdown: MarkdownIt = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
  highlight: function (str: string, lang: string): string {
    // Mermaid: output container for post-render processing (not hljs)
    if (lang === 'mermaid') {
      return `<div class="mermaid">${markdown.utils.escapeHtml(str)}</div>`;
    }
    if (lang && highlighter?.getLanguage(lang)) {
      try {
        const highlighted = highlighter.highlight(str, { language: lang }).value;
        return `<div class="code-block-wrapper">
  <div class="code-block-header">
    <div class="code-dots"><span class="dot dot--red"></span><span class="dot dot--yellow"></span><span class="dot dot--green"></span></div>
    <span class="code-lang">${lang}</span>
    <button class="copy-code-btn" data-code="${encodeURIComponent(str)}">复制</button>
  </div>
  <pre class="hljs"><code class="hljs language-${lang}">${highlighted}</code></pre>
</div>`;
      } catch {
        // 忽略错误
      }
    }
    return `<pre class="hljs"><code>${markdown.utils.escapeHtml(str)}</code></pre>`;
  },
});

// KaTeX 数学公式支持 — 按需动态加载
// 检测到内容含 $...$ 或 $$...$$ 时才拉取 katex 插件 + CSS（约 280KB）
let katexLoaded = false;
let katexLoadPromise: Promise<void> | null = null;

function hasMathContent(content: string): boolean {
  // 匹配 $...$ 或 $$...$$（排除 \$ 转义）
  return /(?<!\\)\$\$?.+?(?<!\\)\$\$?/m.test(content);
}

async function ensureKatexLoaded() {
  if (katexLoaded) return;
  if (katexLoadPromise) return katexLoadPromise;

  katexLoadPromise = (async () => {
    try {
      const [katexPluginModule] = await Promise.all([
        import('@traptitech/markdown-it-katex'),
        import('katex/dist/katex.min.css'),
      ]);
      markdown.use(katexPluginModule.default, {
        blockClass: 'math-block',
        throwOnError: false,
        errorColor: '#cc0000',
      });
      katexLoaded = true;
    } catch (err) {
      console.error('[blog] KaTeX 动态加载失败:', err);
    } finally {
      katexLoadPromise = null;
    }
  })();

  return katexLoadPromise;
}

function findHighlightLanguages(content: string): HighlightLanguage[] {
  const languages = new Set<HighlightLanguage>();
  const fencePattern = /^```([^\s`]+).*$/gm;
  for (const match of content.matchAll(fencePattern)) {
    const language = highlightLanguageAliases[match[1]?.toLowerCase() ?? ''];
    if (language) languages.add(language);
  }
  return [...languages];
}

async function ensureHighlightLanguages(content: string) {
  const languages = findHighlightLanguages(content);
  if (languages.length === 0) return;

  try {
    const [{ default: core }] = await Promise.all([
      import('highlight.js/lib/core'),
      import('highlight.js/styles/atom-one-dark.css'),
    ]);
    highlighter = core;
    await Promise.all(languages.map(async (language) => {
      if (highlighter?.getLanguage(language)) return;
      const module = await highlightLanguageLoaders[language]();
      highlighter?.registerLanguage(language, module.default);
    }));
  } catch (err) {
    console.error('[blog] 代码高亮动态加载失败:', err);
  }
}

const defaultLinkOpen = markdown.renderer.rules.link_open;
markdown.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  const normalized = normalizeUrl(token.attrGet('href'));
  if (!normalized) {
    // Keep the authored text visible while making unsafe destinations inert.
    makeMarkdownLinkInert(tokens, idx);
  } else {
    token.attrSet('href', normalized.href);
    const attributes = getSafeLinkAttributes(normalized.href);
    if (attributes.target) {
      token.attrSet('target', attributes.target);
      token.attrSet('rel', attributes.rel ?? 'noopener noreferrer');
      token.attrSet('data-external-link', 'true');
      const linkText = tokens[idx + 1]?.type === 'text'
        ? tokens[idx + 1]?.content.trim()
        : '';
      token.attrSet('aria-label', `${linkText || '外部链接'}（在新窗口打开）`);
    }
  }
  return defaultLinkOpen ? defaultLinkOpen(tokens, idx, options, env, self) : self.renderToken(tokens, idx, options);
};

const defaultImageRender = markdown.renderer.rules.image;
markdown.renderer.rules.image = (tokens, idx, options, env, self) => {
  tokens[idx]?.attrSet('loading', 'lazy');
  tokens[idx]?.attrSet('decoding', 'async');
  return defaultImageRender
    ? defaultImageRender(tokens, idx, options, env, self)
    : self.renderToken(tokens, idx, options);
};

const renderedContent = computed(() => {
  if (!post.value) {
    return '';
  }
  return DOMPurify.sanitize(markdown.render(post.value.content), {
    ADD_ATTR: ['target', 'rel', 'aria-label', 'aria-disabled', 'tabindex', 'data-code', 'data-external-link', 'data-link-invalid', 'style', 'data-rn'],
  });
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
  if (!post.value) {
    return [];
  }
  const tags = new Set(post.value.tags);
  return sortedPosts.value
    .filter((item) => item.slug !== post.value?.slug && item.tags.some((tag) => tags.has(tag)))
    .slice(0, 3);
});

async function loadPost() {
  if (disposed) return;
  const generation = ++postLoadGeneration;
  loading.value = true;
  error.value = null;
  try {
    if (!appStore.posts.length) {
      await appStore.refreshPosts();
    }
    const payload = await api.fetchPost(slug.value);
    await Promise.all([
      hasMathContent(payload.content) ? ensureKatexLoaded() : Promise.resolve(),
      ensureHighlightLanguages(payload.content),
    ]);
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
  } catch (err) {
    if (disposed || generation !== postLoadGeneration) return;
    console.error('[blog] load detail failed', err);
    error.value = '未找到对应文章，可能已被删除。';
  } finally {
    if (generation === postLoadGeneration) loading.value = false;
  }
}

/**
 * 动态加载 mermaid 并渲染 .mermaid 容器。
 * - 首次渲染：处理文章里所有未处理的图。
 * - 主题切换重绘：只重绘当前视口内的图，其余滚动接近时再画，图表之间让出主线程。
 */
async function renderMermaidDiagrams(options: { rerenderOnly?: boolean } = {}) {
  if (disposed || !motionLifecycle.documentVisible.value) return;
  const rerenderOnly = options.rerenderOnly ?? false;
  const selector = rerenderOnly
    ? '.mermaid[data-mermaid-source], .mermaid:not([data-processed])'
    : '.mermaid:not([data-processed])';
  const candidates = articleRef.value?.querySelectorAll<HTMLElement>(selector);
  if (!candidates?.length) return;

  const generation = ++mermaidRenderGeneration;
  mermaidVisibilityObserver?.disconnect();
  mermaidVisibilityObserver = undefined;

  const elements = [...candidates];
  elements.forEach((element) => {
    const source = element.dataset.mermaidSource || element.textContent?.trim() || '';
    element.dataset.mermaidSource = source;
  });

  let renderQueue = elements;
  if (rerenderOnly) {
    // 视口中心最近的图优先；只立即重绘当前视口内的图，
    // 其余交给 IntersectionObserver 在接近视口时再画，避免切换瞬间重绘整篇文章。
    const viewportMiddle = window.innerHeight / 2;
    elements.sort((a, b) => {
      const rectA = a.getBoundingClientRect();
      const rectB = b.getBoundingClientRect();
      return Math.abs(rectA.top + rectA.height / 2 - viewportMiddle)
        - Math.abs(rectB.top + rectB.height / 2 - viewportMiddle);
    });
    renderQueue = elements.filter((element) => {
      const rect = element.getBoundingClientRect();
      return rect.bottom >= 0 && rect.top <= window.innerHeight;
    });
  }

  mermaidModulePromise ??= import('mermaid');
  const { default: mermaid } = await mermaidModulePromise;
  if (disposed || generation !== mermaidRenderGeneration) return;
  const dark = isDark.value;

  mermaid.initialize({
    startOnLoad: false,
    theme: 'base',
    darkMode: dark,
    securityLevel: 'strict',
    themeVariables: dark ? {
      background: '#1a1612',
      primaryColor: '#3d342b',
      primaryTextColor: '#fff4e8',
      primaryBorderColor: '#ffb369',
      lineColor: '#d8b48e',
      secondaryColor: '#332820',
      tertiaryColor: '#27211d',
      textColor: '#fff4e8',
      mainBkg: '#2e2822',
      nodeBorder: '#ffb369',
      clusterBkg: '#241f1a',
      clusterBorder: '#705540',
      edgeLabelBackground: '#241f1a',
      fontFamily: 'Inter, HarmonyOS Sans SC, sans-serif',
    } : {
      background: '#fffcf8',
      primaryColor: '#fff0df',
      primaryTextColor: '#3d2f28',
      primaryBorderColor: '#e67e22',
      lineColor: '#806757',
      secondaryColor: '#f5e7f7',
      tertiaryColor: '#e8f5fb',
      textColor: '#3d2f28',
      mainBkg: '#fff8f0',
      nodeBorder: '#e67e22',
      clusterBkg: '#fff4e6',
      clusterBorder: '#d7b89f',
      edgeLabelBackground: '#fffcf8',
      fontFamily: 'Inter, HarmonyOS Sans SC, sans-serif',
    },
  });

  for (const element of renderQueue) {
    if (disposed || generation !== mermaidRenderGeneration) return; // 期间主题再次切换，放弃本轮
    element.dataset.mermaidTheme = dark ? 'dark' : 'light';
    if (rerenderOnly) {
      element.removeAttribute('data-processed');
      element.textContent = element.dataset.mermaidSource || '';
    }
    try {
      await mermaid.run({ nodes: [element], suppressErrors: true });
      if (disposed || !motionLifecycle.documentVisible.value || generation !== mermaidRenderGeneration) return;
      element.setAttribute('data-processed', 'true');
    } catch (err) {
      if (disposed || generation !== mermaidRenderGeneration) return;
      console.error('[blog] mermaid render failed', err);
    }
    // 图表之间插入一帧，避免连续重绘多个图表时长时间阻塞主线程
    if (renderQueue.length > 1 && !(await nextFrame(generation))) return;
  }

  if (disposed || !motionLifecycle.documentVisible.value || generation !== mermaidRenderGeneration) return;

  if (rerenderOnly) {
    const deferred = elements.filter((element) => !renderQueue.includes(element));
    if (deferred.length) {
      mermaidVisibilityObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const target = entry.target as HTMLElement;
            mermaidVisibilityObserver?.unobserve(target);
            void renderSingleMermaid(target, dark, mermaid, generation);
          }
        },
        { rootMargin: '120% 0px 120% 0px' },
      );
      deferred.forEach((element) => mermaidVisibilityObserver?.observe(element));
    }
  }
  refreshScrollMetrics();
}

async function renderSingleMermaid(
  element: HTMLElement,
  dark: boolean,
  mermaid: typeof import('mermaid').default,
  generation: number,
) {
  if (disposed || !motionLifecycle.documentVisible.value || generation !== mermaidRenderGeneration) return;
  element.dataset.mermaidTheme = dark ? 'dark' : 'light';
  element.removeAttribute('data-processed');
  element.textContent = element.dataset.mermaidSource || '';
  try {
    await mermaid.run({ nodes: [element], suppressErrors: true });
    if (disposed || !motionLifecycle.documentVisible.value || generation !== mermaidRenderGeneration) return;
    element.setAttribute('data-processed', 'true');
    refreshScrollMetrics();
  } catch (err) {
    if (disposed || generation !== mermaidRenderGeneration) return;
    console.error('[blog] mermaid render failed', err);
  }
}

function nextFrame(generation: number): Promise<boolean> {
  return new Promise((resolve) => {
    const frameId = window.requestAnimationFrame(() => {
      mermaidFrameResolvers.delete(frameId);
      resolve(!disposed && generation === mermaidRenderGeneration);
    });
    mermaidFrameResolvers.set(frameId, resolve);
  });
}

function cancelMermaidFrames() {
  mermaidFrameResolvers.forEach((resolve, frameId) => {
    window.cancelAnimationFrame(frameId);
    resolve(false);
  });
  mermaidFrameResolvers.clear();
}

// 主题切换时延后重绘：等待主题转场结束再渲染，且用防抖合并连续切换。
function scheduleMermaidThemeRerender() {
  if (disposed || !motionLifecycle.documentVisible.value) return;
  if (mermaidThemeRerenderTimer !== undefined) {
    window.clearTimeout(mermaidThemeRerenderTimer);
  }
  mermaidThemeRerenderTimer = window.setTimeout(() => {
    mermaidThemeRerenderTimer = undefined;
    if (!disposed && motionLifecycle.documentVisible.value) void renderMermaidDiagrams({ rerenderOnly: true });
  }, 120);
}

function scrollToHeading(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const offset = 80;
  const top = el.getBoundingClientRect().top + window.scrollY - offset;
  scrollToPosition(top);
}

function scrollToPosition(top: number) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top, behavior: reducedMotion ? 'auto' : 'smooth' });
}

/**
 * 设置活跃章节高亮 — IntersectionObserver 追踪当前可视区域的标题
 */
function setupActiveSectionTracking() {
  activeSectionObserver?.disconnect();
  activeSectionObserver = undefined;

  if (!tocItems.value.length) return;

  const headingEls = tocItems.value
    .map((item) => document.getElementById(item.id))
    .filter((el): el is HTMLElement => el !== null);

  if (!headingEls.length) return;

  activeSectionObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);

      if (visible.length > 0) {
        activeSectionId.value = visible[0].target.id;
      }
    },
    {
      rootMargin: '-80px 0px -70% 0px',
      threshold: 0,
    },
  );

  headingEls.forEach((el) => activeSectionObserver!.observe(el));
}

/**
 * 更新 TOC 弹簧指示器位置 - 基于当前活跃章节
 */
function updateTocIndicator() {
  if (disposed) return;
  const indicator = tocIndicatorRef.value;
  if (!indicator) return;
  const nav = indicator.parentElement;
  if (!nav) return;
  const activeLink = nav.querySelector<HTMLElement>(
    `a[href="#${activeSectionId.value}"]`,
  );
  if (!activeLink) return;
  indicator.style.transform = `translate3d(0, ${activeLink.offsetTop}px, 0)`;
  indicator.style.height = `${activeLink.offsetHeight}px`;
  indicator.style.opacity = '1';
}

function prepareArticleContent() {
  copyButtonCleanup?.();
  copyButtonCleanup = undefined;

  const article = articleRef.value;
  if (!article) {
    tocItems.value = [];
    return;
  }

  // 延迟绑定聚焦模式
  rebindFocusMode('.article-content');

  // 生成 TOC
  const headings = Array.from(article.querySelectorAll<HTMLHeadingElement>('h2, h3'));
  tocItems.value = headings.map((heading, index) => {
    const id = heading.id || `section-${index + 1}`;
    heading.id = id;
    return {
      id,
      text: heading.textContent?.trim() || `章节 ${index + 1}`,
      level: Number(heading.tagName.slice(1)),
    };
  });

  // 懒加载文章内图片
  article.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    img.loading = 'lazy';
    img.decoding = 'async';
  });

  // 复制按钮事件
  const handleCopyClick = async (event: Event) => {
    const target = event.target as Element | null;
    const button = target?.closest<HTMLButtonElement>('.copy-code-btn');
    if (!button || !article.contains(button)) {
      return;
    }

    const code = decodeURIComponent(button.dataset.code || '');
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
      const timer = window.setTimeout(() => {
        copyResetTimers.delete(timer);
        button.textContent = '复制';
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
  };

  article.addEventListener('click', handleCopyClick);
  copyButtonCleanup = () => article.removeEventListener('click', handleCopyClick);

  // 活跃章节追踪
  setupActiveSectionTracking();

  // TOC 指示器初始定位
  nextTick(updateTocIndicator);

  // 内容进入 DOM 后渲染 mermaid 图表
  void renderMermaidDiagrams();

  // 手绘标注：扫描 [data-rn] 元素，进入视口时绘制
  articleRef.value = article as HTMLElement;
  void setupRoughNotation();
}

function openPost(targetSlug: string) {
  navigateWithTransition({ name: 'BlogDetail', params: { slug: targetSlug } });
}

function goBack() {
  navigateWithTransition({ name: 'BlogList' });
}

function handleResize() {
  refreshScrollMetrics();
  requestScrollEffectsUpdate();
  updateTocIndicator();
}

function refreshScrollMetrics() {
  scrollRange = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
}

function updateScrollEffects() {
  scrollEffectsRafId = null;
  const currentY = window.scrollY;
  const progress = scrollRange > 0 ? Math.min(1, Math.max(0, currentY / scrollRange)) : 0;
  if (Math.abs(scrollProgress.value - progress) > 0.005 || progress === 0 || progress === 1) {
    scrollProgress.value = progress;
  }

  // TOC 首尾锚定：视口贴住文章顶部/底部时，IntersectionObserver 的判定带内
  // 往往没有任何标题，活跃章节会停留在旧值——表现为「目录高亮和当前阅读
  // 位置不匹配」。这两个边界情形由滚动位置直接归位，中段仍交给 IO 追踪。
  if (tocItems.value.length) {
    const atTop = currentY <= 4;
    const atBottom = window.innerHeight + currentY >= document.documentElement.scrollHeight - 4;
    if (atTop) {
      const firstId = tocItems.value[0].id;
      if (activeSectionId.value !== firstId) activeSectionId.value = firstId;
    } else if (atBottom) {
      const lastId = tocItems.value[tocItems.value.length - 1].id;
      if (activeSectionId.value !== lastId) activeSectionId.value = lastId;
    }
  }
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
  pageResizeObserver = new ResizeObserver(refreshScrollMetrics);
  pageResizeObserver.observe(document.body);
  refreshScrollMetrics();
  updateScrollEffects();
});

onUnmounted(() => {
  disposed = true;
  postLoadGeneration += 1;
  copyButtonCleanup?.();
  copyResetTimers.forEach(timer => window.clearTimeout(timer));
  copyResetTimers.clear();
  activeSectionObserver?.disconnect();
  cleanupRoughNotation();
  if (mermaidThemeRerenderTimer !== undefined) {
    window.clearTimeout(mermaidThemeRerenderTimer);
    mermaidThemeRerenderTimer = undefined;
  }
  mermaidVisibilityObserver?.disconnect();
  mermaidVisibilityObserver = undefined;
  mermaidRenderGeneration += 1;
  cancelMermaidFrames();
  window.removeEventListener('scroll', requestScrollEffectsUpdate);
  window.removeEventListener('resize', handleResize);
  pageResizeObserver?.disconnect();
  pageResizeObserver = undefined;
  if (scrollEffectsRafId !== null) cancelAnimationFrame(scrollEffectsRafId);
  scrollEffectsRafId = null;
  motionLifecycle.stop();
});

watch(motionLifecycle.documentVisible, (visible) => {
  if (disposed) return;
  if (!visible) {
    if (mermaidThemeRerenderTimer !== undefined) {
      window.clearTimeout(mermaidThemeRerenderTimer);
      mermaidThemeRerenderTimer = undefined;
    }
    mermaidVisibilityObserver?.disconnect();
    mermaidVisibilityObserver = undefined;
    mermaidRenderGeneration += 1;
    cancelMermaidFrames();
    return;
  }
  if (post.value) void renderMermaidDiagrams({ rerenderOnly: true });
});

watch(slug, () => {
  void loadPost();
});

// TOC 弹簧指示器：活跃章节变化时滑动到新位置
watch(activeSectionId, () => {
  nextTick(updateTocIndicator);
});

// 主题切换：等转场结束后再重绘 mermaid；无转场（长页面瞬时切换）时立即调度。
watch(
  [isDark, () => themeStore.isThemeTransitioning],
  ([, transitioning]) => {
    if (transitioning) return;
    scheduleMermaidThemeRerender();
  },
);
</script>

<template>
  <div class="blog-detail" :class="{ 'blog-detail--focused': isFocused }">
    <PageDecorations />
    <ScrollProgress :progress="scrollProgress" />

    <main class="blog-detail__layout">
      <!-- Desktop TOC sidebar -->
      <aside class="blog-detail__sidebar">
        <nav v-if="tocItems.length" class="blog-detail__toc-sidebar" aria-label="文章目录">
          <strong class="blog-detail__toc-title">目录</strong>
          <div class="toc-indicator" ref="tocIndicatorRef"></div>
          <a
            v-for="item in tocItems"
            :key="item.id"
            :href="`#${item.id}`"
            class="toc-link"
            :class="[
              `toc-link--level-${item.level}`,
              { 'toc-link--active': activeSectionId === item.id }
            ]"
            @click.prevent="scrollToHeading(item.id)"
          >
            {{ item.text }}
          </a>
        </nav>
      </aside>

      <!-- Article column -->
      <div class="blog-detail__main">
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
                <span>{{ new Date(post.createdAt).toLocaleDateString() }}</span>
              </div>
            </div>
          </div>

          <!-- Article -->
          <Transition name="fade-slide" appear>
            <section
              class="blog-detail__article"
              style="backdrop-filter: none; -webkit-backdrop-filter: none;"
            >
              <header class="blog-detail__header">
                <div class="blog-detail__meta-bar">
                  <span class="meta-item">
                    <Calendar :size="15" />
                    <span>{{ new Date(post.createdAt).toLocaleDateString() }}</span>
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

              <article ref="articleRef" class="blog-detail__body article-content" v-html="renderedContent" v-memo="[renderedContent]"></article>

              <footer class="blog-detail__footer">
                <!-- Post navigation -->
                <div v-if="previousPost || nextPost" class="post-nav">
                  <button
                    v-if="previousPost"
                    type="button"
                    class="post-nav__item"
                    @click="openPost(previousPost.slug)"
                  >
                    <span class="post-nav__label">
                      <ArrowLeft :size="14" />
                      上一篇
                    </span>
                    <strong class="post-nav__title">{{ previousPost.title }}</strong>
                  </button>
                  <button
                    v-if="nextPost"
                    type="button"
                    class="post-nav__item post-nav__item--next"
                    @click="openPost(nextPost.slug)"
                  >
                    <span class="post-nav__label">
                      下一篇
                      <ArrowRight :size="14" />
                    </span>
                    <strong class="post-nav__title">{{ nextPost.title }}</strong>
                  </button>
                </div>

                <!-- Related posts -->
                <section v-if="relatedPosts.length" class="related-posts" aria-label="相关文章">
                  <h2 class="related-posts__heading">相关文章</h2>
                  <div class="related-posts__grid">
                    <button
                      v-for="item in relatedPosts"
                      :key="item.slug"
                      type="button"
                      class="related-posts__card"
                      @click="openPost(item.slug)"
                    >
                      <div class="related-posts__info">
                        <span class="related-posts__title">{{ item.title }}</span>
                        <small class="related-posts__summary">{{ item.summary }}</small>
                      </div>
                      <ArrowRight :size="16" class="related-posts__arrow" />
                    </button>
                  </div>
                </section>
              </footer>
            </section>
          </Transition>
        </template>

        <!-- Error -->
        <section v-else-if="error" class="blog-detail__error">
          <p>{{ error }}</p>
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
  </div>
</template>

<style scoped>
/* ============ Layout ============ */
.blog-detail {
  position: relative;
}

.blog-detail__layout {
  display: flex;
  gap: var(--spacing-lg);
  margin: 0 auto;
  max-width: min(1400px, 100%);
  padding: clamp(72px, 7vw, 96px) max(16px, 4vw) var(--spacing-4xl);
}

/* Desktop TOC sidebar */
.blog-detail__sidebar {
  flex: 0 0 180px;
  position: sticky;
  top: 80px;
  align-self: start;
  display: none;
}

@media (min-width: 900px) {
  .blog-detail__sidebar {
    display: block;
  }
}

.blog-detail__toc-sidebar {
  display: grid;
  gap: var(--spacing-xs);
  padding: var(--spacing-lg) var(--spacing-md);
  background: var(--public-surface, var(--surface-card-bg));
  border: 1px solid var(--public-border, var(--surface-card-border));
  border-radius: var(--surface-card-radius);
  box-shadow: var(--surface-card-shadow);
  max-height: calc(100vh - 140px);
  overflow-y: auto;
  position: relative;
}

.blog-detail__toc-title {
  color: var(--text-main);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  text-transform: uppercase;
  letter-spacing: var(--letter-spacing-wider);
  margin-bottom: var(--spacing-xs);
}

.toc-link {
  color: var(--text-muted);
  text-decoration: none;
  line-height: var(--line-height-relaxed);
  font-size: var(--font-size-sm);
  padding: 3px 0 3px 10px;
  border-left: 2px solid transparent;
  transition: color var(--transition-fast), border-color var(--transition-fast), transform var(--transition-fast);
}

.toc-link:hover {
  color: var(--accent);
  transform: translateX(2px);
}

/* 弹簧曲线指示器：CSS 合成层驱动，静止时没有 JS 帧循环 */
.toc-indicator {
  position: absolute;
  left: 0;
  top: 0;
  width: 2px;
  height: 0;
  opacity: 0;
  background: var(--accent);
  border-radius: 0 1px 1px 0;
  pointer-events: none;
  z-index: 1;
  transition:
    transform 420ms var(--ease-spring),
    height 420ms var(--ease-spring),
    opacity var(--transition-fast);
}

.toc-link--active {
  color: var(--accent);
  font-weight: var(--font-weight-semibold);
}

.toc-link--level-3 {
  padding-left: 24px;
  font-size: var(--font-size-xs);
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
}

.blog-hero__overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, color-mix(in srgb, var(--public-on-image-shadow) 25%, transparent) 0%, var(--public-on-image-shadow) 100%);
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
  background: var(--surface-card-bg-strong);
  box-shadow: var(--surface-card-shadow);
  /* 注意：这里刻意不加 content-visibility: auto。
     跳过屏外渲染时标题的几何位置是估算值，会导致
     目录点击跳转落点漂移、IntersectionObserver 高亮章节与实际阅读位置错位、
     以及移动端长文滚动中反复 relayout 带来的顿挫感——三者都指向同一根因。
     正文性能由 v-memo（跳过 vnode diff）+ 图片懒加载承担。 */
}

.blog-detail__article::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 3px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-accent));
  opacity: 0.6;
}

/* ============ Header / Meta Bar ============ */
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
  color: var(--accent);
  padding: 2px 10px;
  transition: all var(--transition-normal);
}

.meta-tag:hover {
  background: rgba(var(--color-primary-rgb), 0.18);
  border-color: rgba(var(--color-primary-rgb), 0.4);
  transform: translateY(-1px);
}

.blog-detail__summary {
  margin: 0;
  color: var(--color-text-secondary);
  line-height: var(--line-height-relaxed);
  font-size: var(--font-size-lg);
  padding: var(--spacing-lg) var(--spacing-xl);
  background: var(--color-surface-2);
  border-left: 4px solid var(--color-primary);
  border-radius: var(--radius-md);
  position: relative;
  overflow: hidden;
  transition: all var(--transition-normal);
}

.blog-detail__summary::before {
  content: '';
  position: absolute;
  top: 0;
  left: -100%;
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, transparent, rgba(var(--color-primary-rgb), 0.05), transparent);
  transition: left 0.6s;
}

.blog-detail__summary:hover {
  box-shadow: var(--shadow-sm);
}

.blog-detail__summary:hover::before {
  left: 100%;
}

/* ============ Article Body ============ */
.blog-detail__body {
  font-size: var(--reading-font-size, var(--font-size-base));
  line-height: var(--reading-line-height, var(--line-height-relaxed));
}

.blog-detail__body :deep(p) {
  line-height: var(--reading-line-height, 1.85);
  color: var(--color-text-secondary);
  margin: var(--spacing-lg) 0;
  transition: color var(--transition-fast);
}

.blog-detail__body :deep(a) {
  color: var(--public-link, var(--accent));
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 3px;
  transition: color var(--transition-fast), background-color var(--transition-fast), text-decoration-thickness var(--transition-fast);
}

.blog-detail__body :deep(a:hover) {
  color: var(--public-link-hover, var(--color-primary));
  text-decoration-thickness: 2px;
  background: color-mix(in srgb, var(--accent) 10%, transparent);
}

.blog-detail__body :deep(a:focus-visible) {
  outline: 2px solid var(--public-focus-ring, var(--accent));
  outline-offset: 3px;
  border-radius: 2px;
  color: var(--color-text);
  background: color-mix(in srgb, var(--accent) 12%, transparent);
}

.blog-detail__body :deep(a[data-external-link]::after) {
  content: ' ↗';
  display: inline-block;
  font-size: 0.8em;
  text-decoration: none;
}

.blog-detail__body :deep(a[data-link-invalid]) {
  color: var(--color-text-tertiary);
  cursor: not-allowed;
  text-decoration-style: dashed;
}

.blog-detail__body :deep(h2),
.blog-detail__body :deep(h3),
.blog-detail__body :deep(h4) {
  margin-top: var(--spacing-3xl);
  margin-bottom: var(--spacing-md);
  color: var(--color-text);
  font-weight: var(--font-weight-semibold);
  font-family: var(--font-family-display-serif);
  transition: all var(--transition-normal);
  position: relative;
}

.blog-detail__body :deep(h2) {
  font-size: var(--font-size-2xl);
  padding-bottom: var(--spacing-sm);
  border-bottom: 2px solid var(--color-border);
}

.blog-detail__body :deep(h2::before) {
  content: '';
  position: absolute;
  bottom: -2px;
  left: 0;
  width: 0;
  height: 2px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-accent));
  transition: width 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}

.blog-detail__body :deep(h3) {
  font-size: var(--font-size-xl);
}

.blog-detail__body :deep(h4) {
  font-size: var(--font-size-lg);
}

.blog-detail__body :deep(pre) {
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

.blog-detail__body :deep(code) {
  background: var(--color-surface-2);
  padding: 0.2em 0.4em;
  border-radius: var(--radius-sm);
  font-family: var(--font-family-mono);
  font-size: 0.9em;
  transition: all var(--transition-fast);
}

.blog-detail__body :deep(pre code) {
  background: none;
  padding: 0;
}

.blog-detail__body :deep(blockquote) {
  border-left: 4px solid var(--color-primary);
  padding-left: var(--spacing-lg);
  margin: var(--spacing-xl) 0;
  color: var(--color-text-secondary);
  font-style: italic;
  font-family: var(--font-family-display-serif);
  transition: all var(--transition-normal);
  position: relative;
}

.blog-detail__body :deep(blockquote::before) {
  content: '"';
  position: absolute;
  top: -10px;
  left: var(--spacing-md);
  font-size: 3rem;
  color: var(--color-primary);
  opacity: 0.2;
  transition: opacity var(--transition-normal);
}

.blog-detail__body :deep(blockquote:hover) {
  border-left-width: 6px;
  padding-left: calc(var(--spacing-lg) - 2px);
  background: rgba(var(--color-primary-rgb), 0.03);
}

.blog-detail__body :deep(blockquote:hover::before) {
  opacity: 0.4;
}

.blog-detail__body :deep(ul),
.blog-detail__body :deep(ol) {
  padding-left: var(--spacing-2xl);
  margin: var(--spacing-lg) 0;
}

.blog-detail__body :deep(li) {
  margin: var(--spacing-sm) 0;
  line-height: var(--reading-line-height, var(--line-height-relaxed));
  transition: all var(--transition-fast);
  position: relative;
}

.blog-detail__body :deep(li::marker) {
  color: var(--color-primary);
}

/* ============ Code Blocks (Terminal Style) ============ */
.blog-detail__body :deep(.code-block-wrapper) {
  border-radius: 12px;
  overflow: hidden;
  margin: 1.5em 0;
  box-shadow: var(--shadow-md);
}

.blog-detail__body :deep(.code-block-header) {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 16px;
  background: var(--bg-glass-strong);
  border-bottom: 1px solid var(--border-glass);
}

.blog-detail__body :deep(.code-dots) {
  display: flex;
  gap: 6px;
}

.blog-detail__body :deep(.code-dots .dot) {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.blog-detail__body :deep(.dot--red) { background: #ff5f57; }
.blog-detail__body :deep(.dot--yellow) { background: #febc2e; }
.blog-detail__body :deep(.dot--green) { background: #28c840; }

.blog-detail__body :deep(.code-lang) {
  font-family: var(--font-family-mono);
  font-size: 12px;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 1px;
}

.blog-detail__body :deep(.code-block-header .copy-code-btn) {
  margin-left: auto;
  background: none;
  border: none;
  cursor: pointer;
  color: var(--text-dim);
  font-size: 12px;
  transition: color var(--transition-fast);
  display: flex;
  align-items: center;
  gap: 4px;
}

.blog-detail__body :deep(.code-block-header .copy-code-btn:hover) {
  color: var(--accent);
}

.blog-detail__body :deep(.code-block-wrapper pre.hljs) {
  margin: 0;
  border-radius: 0;
  border: none;
}

.blog-detail__body :deep(.code-block-wrapper pre.hljs code) {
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
.dark-theme .blog-detail__body :deep(pre.hljs),
:global([data-theme="dark"] .blog-detail__body pre.hljs) {
  box-shadow: var(--shadow-md);
}

/* ============ Mermaid / Math ============ */
.blog-detail__body :deep(.mermaid) {
  display: flex;
  justify-content: center;
  align-items: center;
  margin: var(--spacing-xl) 0;
  padding: var(--spacing-xl);
  position: relative;
  isolation: isolate;
  background:
    radial-gradient(circle at 15% 10%, rgba(var(--color-primary-rgb), 0.08), transparent 34%),
    var(--color-surface-2);
  border: 1px solid var(--color-border-medium);
  border-radius: var(--radius-lg);
  overflow-x: auto;
  min-height: 80px;
  box-shadow: inset 0 1px 0 var(--surface-card-highlight), var(--shadow-sm);
  transition:
    background-color 0.35s var(--ease-standard),
    border-color 0.35s var(--ease-standard),
    box-shadow 0.35s var(--ease-standard);
}

.blog-detail__body :deep(.mermaid svg) {
  max-width: 100%;
  height: auto;
  overflow: visible;
}

.blog-detail__body :deep(.katex-display) {
  margin: var(--spacing-xl) 0;
  overflow-x: auto;
  overflow-y: hidden;
  padding: var(--spacing-md) 0;
}

.blog-detail__body :deep(.katex) {
  font-size: 1.1em;
}

.blog-detail__body :deep(.math-block) {
  margin: var(--spacing-xl) 0;
  padding: var(--spacing-lg) var(--spacing-xl);
  background: var(--color-surface-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  overflow-x: auto;
}

/* RoughNotation 手绘标注：移除 <mark> 默认黄色背景，由 SVG 覆盖 */
.blog-detail__body :deep(mark[data-rn]) {
  background: transparent;
  color: inherit;
  border-radius: 2px;
}

/* ============ Footer: Post Nav + Related Posts ============ */
.blog-detail__footer {
  display: grid;
  gap: var(--spacing-2xl);
}

.post-nav {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: var(--spacing-lg);
}

.post-nav__item {
  display: grid;
  gap: var(--spacing-xs);
  padding: var(--spacing-lg) var(--spacing-xl);
  border: 1px solid var(--surface-card-border);
  border-radius: var(--surface-card-radius);
  background: var(--surface-card-bg);
  box-shadow: inset 0 1px 0 var(--surface-card-highlight);
  color: var(--text-main);
  cursor: pointer;
  text-align: left;
  transition: border-color var(--transition-normal), box-shadow var(--transition-normal), transform var(--transition-normal);
}

.post-nav__item--next {
  text-align: right;
}

.post-nav__label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--text-dim);
  font-size: var(--font-size-sm);
}

.post-nav__title {
  font-size: var(--font-size-base);
  line-height: var(--line-height-snug);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.post-nav__item:hover {
  border-color: var(--surface-card-border-hover);
  box-shadow: var(--surface-card-shadow-hover);
  transform: translateY(-3px);
}

/* Related posts */
.related-posts__heading {
  margin: 0 0 var(--spacing-md);
  color: var(--text-main);
  font-size: var(--font-size-xl);
}

.related-posts__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: var(--spacing-md);
}

.related-posts__card {
  display: flex;
  align-items: flex-start;
  gap: var(--spacing-sm);
  padding: var(--spacing-lg);
  border: 1px solid var(--surface-card-border);
  border-radius: var(--surface-card-radius);
  background: var(--surface-card-bg);
  box-shadow: inset 0 1px 0 var(--surface-card-highlight);
  color: var(--text-main);
  cursor: pointer;
  text-align: left;
  transition: border-color var(--transition-normal), box-shadow var(--transition-normal), transform var(--transition-normal);
}

.related-posts__info {
  display: grid;
  gap: var(--spacing-xs);
  flex: 1;
  min-width: 0;
}

.related-posts__title {
  font-weight: var(--font-weight-semibold);
  font-size: var(--font-size-base);
  line-height: var(--line-height-snug);
}

.related-posts__summary {
  color: var(--text-muted);
  line-height: var(--reading-line-height, var(--line-height-relaxed));
  font-size: var(--font-size-sm);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.related-posts__arrow {
  flex-shrink: 0;
  color: var(--text-dim);
  transition: all var(--transition-fast);
  margin-top: 2px;
}

.related-posts__card:hover {
  border-color: var(--surface-card-border-hover);
  box-shadow: var(--surface-card-shadow-hover);
  transform: translateY(-3px);
}

.related-posts__card:hover .related-posts__arrow {
  color: var(--accent);
  transform: translateX(4px);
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

/* ============ Mobile ============ */
@media (max-width: 1023px) {
  .blog-detail__layout {
    padding: var(--spacing-md) var(--spacing-md) var(--spacing-2xl);
    gap: var(--spacing-lg);
  }
}

@media (max-width: 768px) {
  .blog-detail__layout {
    padding: var(--spacing-lg) var(--spacing-md) var(--spacing-2xl);
  }

  .blog-detail__article {
    padding: var(--spacing-lg);
  }

  .blog-hero {
    height: 240px;
    border-radius: var(--radius-lg);
  }

  .blog-hero__content {
    padding: var(--spacing-lg);
  }

  .blog-detail__meta-bar {
    gap: var(--spacing-sm);
  }

  .meta-item {
    font-size: var(--font-size-xs);
  }

  .blog-detail__body :deep(h2) {
    font-size: var(--font-size-lg);
  }

  .blog-detail__body :deep(h3) {
    font-size: var(--font-size-base);
  }

  .blog-detail__body :deep(pre) {
    overflow-x: auto;
    max-width: 100%;
  }

  .blog-detail__body :deep(img) {
    max-width: 100%;
    height: auto;
  }

  .blog-detail__article::before {
    animation: none;
    background: linear-gradient(90deg, var(--color-primary), var(--color-secondary));
  }

  .blog-detail__body :deep(h2::before),
  .blog-detail__body :deep(blockquote::before) {
    display: none;
  }
}

/* ============ Dark Mode: 博客内容反色优化 ============ */
/* 深色模式下：白底图片反色（hue-rotate 保持彩色不失真），排除照片(data-no-invert) */
.dark-theme .blog-detail__body :deep(img:not([data-no-invert])),
:global([data-theme="dark"] .blog-detail__body img:not([data-no-invert])) {
  filter: invert(0.92) hue-rotate(180deg) brightness(0.95) contrast(0.95);
}

.dark-theme .blog-detail__body :deep(img:not([data-no-invert]):hover),
:global([data-theme="dark"] .blog-detail__body img:not([data-no-invert]):hover) {
  filter: none;
  transition: filter 0.3s ease;
}

/* Mermaid 会按主题重新渲染，深色页面不再出现突兀的白色孤岛。 */
:global([data-theme="dark"] .blog-detail__body .mermaid) {
  background:
    radial-gradient(circle at 15% 10%, rgba(255, 179, 105, 0.1), transparent 36%),
    linear-gradient(145deg, #211a16, #17120f);
  border-color: rgba(255, 179, 105, 0.2);
  color: var(--public-on-image-text);
  box-shadow:
    inset 0 1px 0 var(--surface-card-highlight),
    0 14px 34px var(--public-on-image-shadow);
}

:global([data-theme="dark"] .blog-detail__body .mermaid svg) {
  filter: none;
}

:global([data-theme="dark"] .blog-detail__body .mermaid svg .edgeLabel) {
  background-color: #241f1a;
}

/* 深色模式：代码块周围 pre 背景与硬编码 #282c34 统一 */
.dark-theme .blog-detail__body :deep(pre:not(.hljs)),
:global([data-theme="dark"] .blog-detail__body pre:not(.hljs)) {
  background: var(--color-surface-3);
}

/* 深色模式：行内 code 背景与文字对比度增强 */
.dark-theme .blog-detail__body :deep(code:not(.hljs code)),
:global([data-theme="dark"] .blog-detail__body code:not(.hljs code)) {
  background: rgba(255, 179, 105, 0.12);
  color: var(--color-primary-light);
}

/* 深色模式：blockquote 引用块微调 */
.dark-theme .blog-detail__body :deep(blockquote),
:global([data-theme="dark"] .blog-detail__body blockquote) {
  background: rgba(var(--color-primary-rgb), 0.05);
}
</style>
