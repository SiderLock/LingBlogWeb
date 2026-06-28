<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import Button from 'primevue/button';
import Skeleton from 'primevue/skeleton';
import Tag from 'primevue/tag';
import { useToast } from 'primevue/usetoast';
import { storeToRefs } from 'pinia';
import MarkdownIt from 'markdown-it';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import python from 'highlight.js/lib/languages/python';
import java from 'highlight.js/lib/languages/java';
import css from 'highlight.js/lib/languages/css';
import xml from 'highlight.js/lib/languages/xml';
import 'highlight.js/styles/atom-one-dark.css';
import 'katex/dist/katex.min.css';
import katexPlugin from '@traptitech/markdown-it-katex';
import SiteTopBar from '../../components/layout/SiteTopBar.vue';
import ScrollProgress from '../../components/common/ScrollProgress.vue';
import ReadingPod from '../../components/blog/ReadingPod.vue';
import PageDecorations from '../../components/common/PageDecorations.vue';
import AppIcon from '../../components/common/AppIcon.vue';
import { api } from '../../services/api';
import type { BlogPostPayload } from '../../types/models';
import { useAppStore } from '../../stores/app';
import { useThemeStore } from '../../stores/theme';
import { setPageMeta } from '../../services/seo';
import { useFocusMode } from '../../composables/useFocusMode';

// 注册highlight.js语言
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('java', java);
hljs.registerLanguage('css', css);
hljs.registerLanguage('xml', xml);

const route = useRoute();
const router = useRouter();
const toast = useToast();
const appStore = useAppStore();
const themeStore = useThemeStore();
const { publishedPosts } = storeToRefs(appStore);
const slug = computed(() => route.params.slug as string);
const post = ref<BlogPostPayload | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);
const tocItems = ref<Array<{ id: string; text: string; level: number }>>([]);
let copyButtonCleanup: (() => void) | undefined;

// 视差头图
const scrollY = ref(0);
const heroParallaxStyle = computed(() => ({
  transform: `translateY(${scrollY.value * 0.3}px)`,
  opacity: String(Math.max(0, 1 - scrollY.value / 400)),
}));

// 阅读进度
const readingProgress = computed(() => {
  const el = document.documentElement;
  const max = el.scrollHeight - el.clientHeight;
  return max > 0 ? el.scrollTop / max : 0;
});

// 聚焦模式
const { isFocused } = useFocusMode('.article-content');

// 滚动监听回调
let scrollHandler: (() => void) | undefined;

const markdown: MarkdownIt = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
  highlight: function (str: string, lang: string): string {
    // Mermaid: output container for post-render processing (not hljs)
    if (lang === 'mermaid') {
      return `<div class="mermaid">${markdown.utils.escapeHtml(str)}</div>`;
    }
    if (lang && hljs.getLanguage(lang)) {
      try {
        const highlighted = hljs.highlight(str, { language: lang }).value;
        return `<div class="code-block-wrapper">
  <div class="code-block-header">
    <div class="code-dots"><span class="dot dot--red"></span><span class="dot dot--yellow"></span><span class="dot dot--green"></span></div>
    <span class="code-lang">${lang}</span>
    <button class="copy-code-btn" data-code="${encodeURIComponent(str)}">复制</button>
  </div>
  <pre class="hljs"><code class="hljs language-${lang}">${highlighted}</code></pre>
</div>`;
      } catch (__) {
        // 忽略错误
      }
    }
    return `<pre class="hljs"><code>${markdown.utils.escapeHtml(str)}</code></pre>`;
  },
});

// KaTeX 数学公式支持（$...$ 行内, $$...$$ 块级, \begin{matrix} 矩阵等）
markdown.use(katexPlugin, {
  blockClass: 'math-block',
  throwOnError: false,
  errorColor: '#cc0000',
});

const defaultLinkOpen = markdown.renderer.rules.link_open;
markdown.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  token.attrSet('target', '_blank');
  token.attrSet('rel', 'noopener noreferrer');
  return defaultLinkOpen ? defaultLinkOpen(tokens, idx, options, env, self) : self.renderToken(tokens, idx, options);
};

// 主题版本号 — 变更时触发 renderedContent 重新计算（重渲染 mermaid divs）
const themeVersion = ref(0);

const renderedContent = computed(() => {
  if (!post.value) {
    return '';
  }

  // 依赖 themeVersion：主题切换时强制重新生成 HTML（mermaid divs 恢复原始文本）
  themeVersion.value;

  return DOMPurify.sanitize(markdown.render(post.value.content), {
    ADD_ATTR: ['target', 'rel', 'data-code', 'style'],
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
  loading.value = true;
  error.value = null;
  try {
    if (!appStore.posts.length) {
      await appStore.refreshPosts();
    }
    post.value = await api.fetchPost(slug.value);
    setPageMeta({
      title: post.value.title,
      description: post.value.summary,
      image: post.value.cover,
      type: 'article',
    });
    // 提前关闭 loading，让 article 区域渲染到 DOM，
    // 否则 prepareArticleContent() 查不到 .article-content → mermaid 不渲染
    loading.value = false;
    await nextTick();
    prepareArticleContent();
  } catch (err) {
    console.error('[blog] load detail failed', err);
    error.value = '未找到对应文章，可能已被删除。';
  } finally {
    loading.value = false;
  }
}

/**
 * 动态加载 mermaid 并渲染所有未处理的 .mermaid divs
 * Mermaid 包体积大（~1MB），仅在需要时按需加载
 */
async function renderMermaidDiagrams() {
  const elements = document.querySelectorAll<HTMLElement>('.mermaid:not([data-processed])');
  if (elements.length === 0) return;

  const { default: mermaid } = await import('mermaid');
  const isDarkTheme = document.documentElement.classList.contains('dark-theme');

  mermaid.initialize({
    startOnLoad: false,
    theme: isDarkTheme ? 'dark' : 'default',
    securityLevel: 'strict',
  });

  try {
    await mermaid.run({
      querySelector: '.mermaid:not([data-processed])',
      suppressErrors: true,
    });
    elements.forEach((el) => el.setAttribute('data-processed', 'true'));
  } catch (err) {
    console.error('[blog] mermaid render failed', err);
  }
}

function prepareArticleContent() {
  copyButtonCleanup?.();
  copyButtonCleanup = undefined;

  const article = document.querySelector<HTMLElement>('.article-content');
  if (!article) {
    tocItems.value = [];
    return;
  }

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

  const handleCopyClick = async (event: Event) => {
    const target = event.target as Element | null;
    const button = target?.closest<HTMLButtonElement>('.copy-code-btn');
    if (!button || !article.contains(button)) {
      return;
    }

    const code = decodeURIComponent(button.dataset.code || '');
    try {
      await navigator.clipboard.writeText(code);
      toast.add({
        severity: 'success',
        summary: '复制成功',
        detail: '代码已复制到剪贴板',
        life: 2000,
      });
      button.textContent = '已复制';
      window.setTimeout(() => {
        button.textContent = '复制';
      }, 2000);
    } catch (err) {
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

  // 内容进入 DOM 后渲染 mermaid 图表
  renderMermaidDiagrams();
}

function openPost(slug: string) {
  router.push({ name: 'BlogDetail', params: { slug } });
}

function goBack() {
  router.back();
}

onMounted(() => {
  loadPost();
  scrollHandler = () => {
    scrollY.value = window.scrollY;
  };
  window.addEventListener('scroll', scrollHandler, { passive: true });
});

onUnmounted(() => {
  copyButtonCleanup?.();
  if (scrollHandler) {
    window.removeEventListener('scroll', scrollHandler);
  }
});

watch(slug, () => {
  loadPost();
});

// 主题切换时重渲染 mermaid 图表（themeVersion 触发 renderedContent 重新计算 → v-html 更新 → 新 mermaid divs）
watch(() => themeStore.isDark, () => {
  themeVersion.value++;
  nextTick(() => {
    renderMermaidDiagrams();
  });
});
</script>

<template>
  <div class="blog-detail" :class="{ 'blog-detail--focused': isFocused }">
    <PageDecorations />
    <ScrollProgress />
    <SiteTopBar />
    <main class="blog-detail__content">
      <Button label="返回" text @click="goBack">
        <template #icon>
          <AppIcon name="arrow-left" :size="16" />
        </template>
      </Button>
      <ReadingPod :progress="readingProgress" :toc-items="tocItems" />

      <div class="blog-hero" :style="heroParallaxStyle" v-if="post">
        <div class="blog-hero__overlay"></div>
        <div class="blog-hero__content">
          <h1 class="blog-hero__title">{{ post.title }}</h1>
          <div class="blog-hero__meta">
            <span>{{ new Date(post.createdAt).toLocaleDateString() }}</span>
          </div>
        </div>
      </div>

      <Skeleton v-if="loading" height="260px" :border-radius="'var(--radius-xl)'" />
      <section v-else-if="post" class="blog-detail__article card">
        <header class="blog-detail__header">
          <h1>{{ post.title }}</h1>
          <div class="blog-detail__meta">
            <span>{{ new Date(post.createdAt).toLocaleString() }}</span>
            <span v-if="post.wordCount">{{ post.wordCount }} 字</span>
            <span v-if="post.readingMinutes">约 {{ post.readingMinutes }} 分钟</span>
            <span class="blog-detail__tags">
              <Tag v-for="tag in post.tags" :key="tag" :value="tag" severity="info" rounded />
            </span>
          </div>
          <p class="blog-detail__summary">{{ post.summary }}</p>
          <img v-if="post.cover" :src="post.cover" :alt="post.title" class="blog-detail__cover" />
        </header>
        <nav v-if="tocItems.length" class="blog-detail__toc" aria-label="文章目录">
          <strong>目录</strong>
          <a
            v-for="item in tocItems"
            :key="item.id"
            :href="`#${item.id}`"
            :class="`toc-link toc-link--level-${item.level}`"
          >
            {{ item.text }}
          </a>
        </nav>
        <article class="blog-detail__body article-content" v-html="renderedContent"></article>
        <footer class="blog-detail__footer">
          <div v-if="previousPost || nextPost" class="post-nav">
            <button v-if="previousPost" type="button" class="post-nav__item" @click="openPost(previousPost.slug)">
              <span>上一篇</span>
              <strong>{{ previousPost.title }}</strong>
            </button>
            <button v-if="nextPost" type="button" class="post-nav__item post-nav__item--next" @click="openPost(nextPost.slug)">
              <span>下一篇</span>
              <strong>{{ nextPost.title }}</strong>
            </button>
          </div>
          <section v-if="relatedPosts.length" class="related-posts" aria-label="相关文章">
            <h2>相关文章</h2>
            <button
              v-for="item in relatedPosts"
              :key="item.slug"
              type="button"
              class="related-posts__item"
              @click="openPost(item.slug)"
            >
              <span>{{ item.title }}</span>
              <small>{{ item.summary }}</small>
            </button>
          </section>
        </footer>
      </section>

      <section v-else class="blog-detail__error card">
        <p>{{ error }}</p>
        <Button label="返回列表" @click="router.push({ name: 'Blog' })">
          <template #icon>
            <AppIcon name="list" :size="16" />
          </template>
        </Button>
      </section>
    </main>
  </div>
</template>

<style scoped>
.blog-detail {
  max-width: var(--container-xl);
  margin: 0 auto;
  padding: var(--spacing-md) var(--spacing-xl) var(--spacing-4xl);
  display: grid;
  gap: var(--spacing-xl);
}

.blog-detail__content {
  display: grid;
  gap: var(--spacing-xl);
}

.blog-detail__content > :deep(.p-button) {
  transition: all var(--transition-normal);
  position: relative;
  overflow: hidden;
}

.blog-detail__content > :deep(.p-button::before) {
  content: '';
  position: absolute;
  top: 50%;
  left: 0;
  width: 0;
  height: 100%;
  background: rgba(var(--color-primary-rgb), 0.1);
  transform: translateY(-50%);
  transition: width 0.3s;
}

.blog-detail__content > :deep(.p-button:hover) {
  transform: translateX(-4px);
}

.blog-detail__content > :deep(.p-button:hover::before) {
  width: 100%;
}

.blog-detail__content > :deep(.p-button .pi) {
  transition: transform var(--transition-normal);
}

.blog-detail__content > :deep(.p-button:hover .pi) {
  transform: translateX(-4px);
}

.blog-detail__article {
  padding: var(--spacing-3xl);
  display: grid;
  gap: var(--spacing-2xl);
  position: relative;
  overflow: hidden;
}

.blog-detail__article::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 4px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-secondary), var(--color-accent));
  background-size: 200% 100%;
  animation: gradient-flow 3s ease infinite;
}

@keyframes gradient-flow {
  0%, 100% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
}

.blog-detail__header h1 {
  margin: 0 0 var(--spacing-md);
  font-size: clamp(2rem, 5vw, 3rem);
  font-weight: var(--font-weight-bold);
  color: var(--color-text);
  line-height: var(--line-height-tight);
  transition: color var(--transition-normal);
  position: relative;
  display: inline-block;
}

.blog-detail__header h1::after {
  content: '';
  position: absolute;
  bottom: -8px;
  left: 0;
  width: 0;
  height: 3px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-accent));
  transition: width 0.6s cubic-bezier(0.4, 0, 0.2, 1);
}

.blog-detail__article:hover .blog-detail__header h1::after {
  width: 100%;
}

.blog-detail__meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-md);
  color: var(--color-text-tertiary);
  font-size: var(--font-size-sm);
  align-items: center;
}

.blog-detail__meta > span {
  transition: color var(--transition-normal);
}

.blog-detail__meta > span:hover {
  color: var(--color-text-secondary);
}

.blog-detail__tags :deep(.p-tag) {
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

.blog-detail__tags :deep(.p-tag:hover) {
  background: rgba(var(--color-primary-rgb), 0.18);
  border-color: rgba(var(--color-primary-rgb), 0.4);
  transform: translateY(-1px);
}

.blog-detail__summary {
  margin: var(--spacing-lg) 0 0;
  color: var(--color-text-secondary);
  line-height: var(--line-height-relaxed);
  font-size: var(--font-size-lg);
  padding: var(--spacing-xl) var(--spacing-2xl);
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

.blog-detail__cover {
  width: 100%;
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border);
  max-height: 420px;
  object-fit: cover;
  box-shadow: var(--shadow-sm);
  transition: all var(--transition-normal);
}

.blog-detail__cover:hover {
  border-color: rgba(var(--color-primary-rgb), 0.3);
}

.blog-detail__body {
  font-size: var(--reading-font-size, var(--font-size-base));
  line-height: var(--reading-line-height, var(--line-height-relaxed));
}

.blog-detail__toc {
  display: grid;
  gap: var(--spacing-sm);
  padding: var(--spacing-lg) var(--spacing-xl);
  background: var(--color-surface-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.blog-detail__toc strong {
  color: var(--color-text);
  font-size: var(--font-size-base);
}

.toc-link {
  color: var(--color-text-secondary);
  text-decoration: none;
  line-height: var(--line-height-relaxed);
  transition: color var(--transition-fast), transform var(--transition-fast);
}

.toc-link:hover {
  color: var(--color-primary);
  transform: translateX(4px);
}

.toc-link--level-3 {
  padding-left: var(--spacing-lg);
  font-size: var(--font-size-sm);
}

.blog-detail__body :deep(p) {
  line-height: var(--reading-line-height, 1.85);
  color: var(--color-text-secondary);
  margin: var(--spacing-lg) 0;
  transition: color var(--transition-fast);
}

.blog-detail__body :deep(h2),
.blog-detail__body :deep(h3),
.blog-detail__body :deep(h4) {
  margin-top: var(--spacing-3xl);
  margin-bottom: var(--spacing-md);
  color: var(--color-text);
  font-weight: var(--font-weight-semibold);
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
  font-family: 'Monaco', 'Menlo', 'Consolas', monospace;
  font-size: var(--font-size-sm);
  transition: all var(--transition-normal);
  position: relative;
}

.blog-detail__body :deep(code) {
  background: var(--color-surface-2);
  padding: 0.2em 0.4em;
  border-radius: var(--radius-sm);
  font-family: 'Monaco', 'Menlo', 'Consolas', monospace;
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

.blog-detail__body :deep(a) {
  color: var(--color-primary);
  text-decoration: none;
  transition: all var(--transition-fast);
  position: relative;
}

.blog-detail__body :deep(a::after) {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  width: 0;
  height: 1px;
  background: var(--color-primary);
  transition: width 0.3s;
}

.blog-detail__body :deep(a:hover) {
  color: var(--color-primary-dark);
}

.blog-detail__body :deep(a:hover::after) {
  width: 100%;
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

/* 代码块增强样式 */
.blog-detail__body :deep(pre.hljs) {
  position: relative;
  margin: var(--spacing-xl) 0;
  border-radius: var(--radius-lg);
  overflow: hidden;
  box-shadow: var(--shadow-md);
  transition: all var(--transition-smooth);
}

.blog-detail__body :deep(.code-header) {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--spacing-sm) var(--spacing-lg);
  background: var(--bg-glass);
  border-bottom: 1px solid var(--border-glass);
  backdrop-filter: blur(10px);
}

.blog-detail__body :deep(.language-label) {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--text-muted);
  font-family: var(--font-family-mono);
  text-transform: uppercase;
  letter-spacing: 1px;
}

.blog-detail__body :deep(.copy-code-btn) {
  display: flex;
  align-items: center;
  gap: var(--spacing-xs);
  padding: var(--spacing-xs) var(--spacing-md);
  background: rgba(var(--color-primary-rgb), 0.12);
  color: var(--accent);
  border: 1px solid rgba(var(--color-primary-rgb), 0.2);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-sm);
  font-family: var(--font-family-mono);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.blog-detail__body :deep(.copy-code-btn:hover) {
  background: rgba(var(--color-primary-rgb), 0.2);
  border-color: rgba(var(--color-primary-rgb), 0.4);
  transform: scale(1.05);
}

.blog-detail__body :deep(.copy-code-btn:active) {
  transform: scale(0.95);
}

.blog-detail__body :deep(pre.hljs code) {
  display: block;
  padding: var(--spacing-lg);
  overflow-x: auto;
  font-family: var(--font-family-mono);
  font-size: 14px;
  line-height: 1.6;
  color: #abb2bf;
  background: #282c34;
}

.blog-detail__footer {
  display: grid;
  gap: var(--spacing-2xl);
}

.post-nav {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: var(--spacing-lg);
}

.post-nav__item,
.related-posts__item {
  border: 1px solid var(--border-glass);
  border-radius: var(--radius-lg);
  background: var(--bg-glass);
  backdrop-filter: blur(12px);
  color: var(--text-main);
  cursor: pointer;
  text-align: left;
  transition: all var(--transition-normal);
}

.post-nav__item {
  display: grid;
  gap: var(--spacing-xs);
  padding: var(--spacing-lg);
}

.post-nav__item--next {
  text-align: right;
}

.post-nav__item span {
  color: var(--text-dim);
  font-size: var(--font-size-sm);
}

.post-nav__item strong {
  font-size: var(--font-size-base);
  line-height: var(--line-height-snug);
}

.related-posts {
  display: grid;
  gap: var(--spacing-md);
}

.related-posts h2 {
  margin: 0;
  color: var(--text-main);
  font-size: var(--font-size-xl);
}

.related-posts__item {
  display: grid;
  gap: var(--spacing-xs);
  padding: var(--spacing-md) var(--spacing-lg);
}

.related-posts__item span {
  font-weight: var(--font-weight-semibold);
}

.related-posts__item small {
  color: var(--text-muted);
  line-height: var(--reading-line-height, var(--line-height-relaxed));
}

.post-nav__item:hover,
.related-posts__item:hover {
  border-color: rgba(var(--color-primary-rgb), 0.35);
  box-shadow: var(--shadow-sm);
  transform: translateY(-2px);
}

/* Mermaid 图表容器 */
.blog-detail__body :deep(.mermaid) {
  display: flex;
  justify-content: center;
  align-items: center;
  margin: var(--spacing-xl) 0;
  padding: var(--spacing-xl);
  background: var(--color-surface-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow-x: auto;
  min-height: 80px;
}

.blog-detail__body :deep(.mermaid svg) {
  max-width: 100%;
  height: auto;
}

/* KaTeX 数学公式 */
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

/* 深色主题代码块适配 */
.dark-theme .blog-detail__body :deep(pre.hljs) {
  box-shadow: 
    var(--shadow-md),
    0 0 20px rgba(var(--color-primary-rgb), 0.1);
}

.blog-detail__error {
  padding: var(--spacing-3xl);
  display: grid;
  gap: var(--spacing-lg);
  text-align: center;
  color: var(--color-text-secondary);
}

/* 视差头图 */
.blog-hero {
  position: relative;
  height: 320px;
  border-radius: var(--radius-xl);
  overflow: hidden;
  background: var(--gradient-sunrise);
  box-shadow: var(--shadow-md);
  will-change: transform, opacity;
}

.blog-hero__overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent 0%, rgba(0, 0, 0, 0.3) 100%);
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
  font-size: var(--font-size-4xl);
  font-weight: var(--font-weight-bold);
  color: #fff;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  line-height: var(--line-height-tight);
}

.blog-hero__meta {
  color: rgba(255, 255, 255, 0.8);
  font-size: var(--font-size-sm);
}

/* 终端级代码块 */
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
  background: var(--bg-glass);
  border-bottom: 1px solid var(--border-glass);
  backdrop-filter: blur(10px);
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

.blog-detail__body :deep(.dot--red) {
  background: #ff5f57;
}

.blog-detail__body :deep(.dot--yellow) {
  background: #febc2e;
}

.blog-detail__body :deep(.dot--green) {
  background: #28c840;
}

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
  color: #abb2bf;
  background: #282c34;
}

@media (max-width: 768px) {
  .blog-detail {
    padding: var(--spacing-lg) var(--spacing-md) var(--spacing-2xl);
  }
  
  .blog-detail__article {
    padding: var(--spacing-lg);
  }
  
  .blog-detail__header h1 {
    font-size: var(--font-size-2xl);
    line-height: var(--line-height-snug);
  }
  
  .blog-detail__body :deep(h1) {
    font-size: var(--font-size-xl);
  }
  
  .blog-detail__body :deep(h2) {
    font-size: var(--font-size-lg);
  }
  
  .blog-detail__body :deep(h3) {
    font-size: var(--font-size-base);
  }
  
  /* 移动端代码块横向滚动 */
  .blog-detail__body :deep(pre) {
    overflow-x: auto;
    max-width: 100%;
  }
  
  /* 移动端图片适配 */
  .blog-detail__body :deep(img) {
    max-width: 100%;
    height: auto;
  }
  
  /* 移动端减少动画复杂度 */
  .blog-detail__article::before {
    animation: none;
    background: linear-gradient(90deg, var(--color-primary), var(--color-secondary));
  }
  
  .blog-detail__content > :deep(.p-button:hover),
  .blog-detail__cover:hover,
  .blog-detail__summary:hover {
    transform: none;
  }
  
  .blog-detail__header h1::after,
  .blog-detail__summary::before,
  .blog-detail__body :deep(h2::before),
  .blog-detail__body :deep(a::after),
  .blog-detail__body :deep(blockquote::before) {
    display: none;
  }
  
  .blog-detail__body :deep(h2:hover),
  .blog-detail__body :deep(h3:hover),
  .blog-detail__body :deep(h4:hover),
  .blog-detail__body :deep(pre:hover),
  .blog-detail__body :deep(li:hover) {
    transform: none;
  }
}
</style>
