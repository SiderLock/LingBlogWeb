<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { storeToRefs } from 'pinia';
import Fuse from 'fuse.js';
import InputText from 'primevue/inputtext';
import Tag from 'primevue/tag';
import Button from 'primevue/button';
import Chip from 'primevue/chip';
import Skeleton from 'primevue/skeleton';
import type { BlogPostMeta } from '../../types/models';
import { useAppStore } from '../../stores/app';
import AppIcon from '../../components/common/AppIcon.vue';
import PageDecorations from '../../components/common/PageDecorations.vue';
import SiteTopBar from '../../components/layout/SiteTopBar.vue';
import StatsPanel from '../../components/blog/StatsPanel.vue';
import TagCloud from '../../components/blog/TagCloud.vue';
import ScrollProgress from '../../components/common/ScrollProgress.vue';
import { setPageMeta } from '../../services/seo';

const router = useRouter();
const route = useRoute();
const store = useAppStore();
const { publishedPosts } = storeToRefs(store);

const searchTerm = ref('');
const activeTag = ref<string | null>(null);
const loading = ref(false);

const availableTags = computed(() => {
  const tagSet = new Set<string>();
  publishedPosts.value.forEach((post) => post.tags.forEach((tag) => tagSet.add(tag)));
  return Array.from(tagSet).sort();
});

const tagCounts = computed(() => {
  const counts: Record<string, number> = {};
  publishedPosts.value.forEach((post) => {
    post.tags.forEach((tag) => {
      counts[tag] = (counts[tag] || 0) + 1;
    });
  });
  return counts;
});

const searchIndex = computed(() => new Fuse(publishedPosts.value, {
  keys: [
    { name: 'title', weight: 0.4 },
    { name: 'summary', weight: 0.25 },
    { name: 'tags', weight: 0.2 },
    { name: 'searchText', weight: 0.15 },
  ],
  threshold: 0.35,
  ignoreLocation: true,
}));

const filteredPosts = computed(() => {
  let posts = publishedPosts.value;
  if (activeTag.value) {
    posts = posts.filter((post) => post.tags.includes(activeTag.value!));
  }
  if (searchTerm.value.trim()) {
    const allowedSlugs = new Set(posts.map((post) => post.slug));
    posts = searchIndex.value
      .search(searchTerm.value.trim())
      .map((result) => result.item)
      .filter((post) => allowedSlugs.has(post.slug));
  }
  return [...posts].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
});

// 随机推荐文章（当搜索无结果时）
const recommendedPosts = computed(() => {
  if (filteredPosts.value.length > 0) return [];
  
  const allPosts = [...publishedPosts.value];
  // 随机打乱并取前3篇
  return allPosts
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);
});

function openPost(post: BlogPostMeta) {
  router.push({ name: 'BlogDetail', params: { slug: post.slug } });
}

function syncQueryFilters() {
  searchTerm.value = typeof route.query.search === 'string' ? route.query.search : '';
  activeTag.value = typeof route.query.tag === 'string' ? route.query.tag : null;
}

function setActiveTag(tag: string | null) {
  activeTag.value = tag;
  router.replace({
    name: 'Blog',
    query: {
      ...route.query,
      tag: tag || undefined,
    },
  });
}

function clearFilters() {
  searchTerm.value = '';
  activeTag.value = null;
  router.replace({ name: 'Blog' });
}

onMounted(async () => {
  setPageMeta({
    title: '博客宇宙',
    description: '阅读翎巡的项目日志、技术笔记与生活记录，支持标签与关键词检索。',
    type: 'website',
  });

  // 从路由查询参数获取搜索词或标签筛选
  syncQueryFilters();

  if (!store.posts.length) {
    loading.value = true;
    await store.refreshPosts();
    loading.value = false;
  }
});

watch(
  () => route.query,
  () => {
    syncQueryFilters();
  }
);
</script>

<template>
  <div class="blog-list">
    <PageDecorations />
    <ScrollProgress />
    <SiteTopBar />
    <main class="blog-list__content">
      <header class="blog-list__header card">
        <div>
          <h1>博客宇宙</h1>
          <p>探索所有自动生成的文章，支持关键词检索与标签筛选。</p>
        </div>
        <span class="blog-list__counter">{{ filteredPosts.length }} 篇文章</span>
      </header>

      <StatsPanel :posts="publishedPosts" />

      <TagCloud :tags="tagCounts" />

      <section class="blog-list__filters card">
        <span class="p-input-icon-left blog-list__search">
          <AppIcon name="search" :size="16" style="position: absolute; left: 12px; top: 50%; transform: translateY(-50%);" />
          <InputText
            v-model="searchTerm"
            aria-label="搜索标题、摘要或标签"
            placeholder="搜索标题、摘要或标签"
            style="padding-left: 36px;"
          />
        </span>
        <div class="blog-list__tags">
          <Chip
            label="全部"
            :class="{ active: !activeTag }"
            @click="setActiveTag(null)"
          />
          <Chip
            v-for="tag in availableTags"
            :key="tag"
            :label="tag"
            :class="{ active: activeTag === tag }"
            @click="setActiveTag(tag)"
          />
        </div>
      </section>

      <!-- 搜索结果列表 -->
      <section v-if="!loading && filteredPosts.length > 0" class="blog-list__grid">
        <article
          v-for="post in filteredPosts"
          :key="post.slug"
          class="blog-card card"
        >
          <div class="blog-card__header">
            <div>
              <h2>{{ post.title }}</h2>
              <p class="blog-card__date">
                {{ new Date(post.createdAt).toLocaleString() }}
                <span v-if="post.wordCount"> · {{ post.wordCount }} 字</span>
                <span v-if="post.readingMinutes"> · 约 {{ post.readingMinutes }} 分钟</span>
              </p>
            </div>
            <div class="blog-card__tags">
              <Tag v-for="tag in post.tags" :key="tag" severity="info" rounded :value="tag" />
            </div>
          </div>
          <p class="blog-card__summary">{{ post.summary }}</p>
          <div class="blog-card__actions">
            <Button label="阅读全文" icon-pos="right" text @click="openPost(post)">
              <template #icon>
                <AppIcon name="arrow-right" :size="16" />
              </template>
            </Button>
          </div>
        </article>
      </section>

      <!-- 空状态 -->
      <section v-if="!loading && filteredPosts.length === 0" class="blog-list__empty">
        <div class="empty-state card">
          <div class="empty-state__icon">
            <AppIcon name="inbox" :size="48" />
          </div>
          <h3 class="empty-state__title">未找到相关内容</h3>
          <p class="empty-state__message">
            {{ searchTerm ? `没有找到包含 "${searchTerm}" 的文章` : '暂无符合条件的文章' }}
          </p>
          <Button
            v-if="searchTerm || activeTag"
            label="清除筛选"
            outlined
            @click="clearFilters"
          >
            <template #icon>
              <AppIcon name="x" :size="16" />
            </template>
          </Button>
        </div>

        <!-- 推荐内容 -->
        <div v-if="recommendedPosts.length > 0" class="recommended-section">
          <h3 class="recommended-section__title">
            <AppIcon name="sparkles" :size="20" />
            你可能感兴趣的内容
          </h3>
          <div class="blog-list__grid">
            <article
              v-for="post in recommendedPosts"
              :key="post.slug"
              class="blog-card card"
            >
              <div class="blog-card__header">
                <div>
                  <h2>{{ post.title }}</h2>
                  <p class="blog-card__date">
                    {{ new Date(post.createdAt).toLocaleString() }}
                    <span v-if="post.wordCount"> · {{ post.wordCount }} 字</span>
                    <span v-if="post.readingMinutes"> · 约 {{ post.readingMinutes }} 分钟</span>
                  </p>
                </div>
                <div class="blog-card__tags">
                  <Tag v-for="tag in post.tags" :key="tag" severity="info" rounded :value="tag" />
                </div>
              </div>
              <p class="blog-card__summary">{{ post.summary }}</p>
              <div class="blog-card__actions">
                <Button label="阅读全文" icon-pos="right" text @click="openPost(post)">
                  <template #icon>
                    <AppIcon name="arrow-right" :size="16" />
                  </template>
                </Button>
              </div>
            </article>
          </div>
        </div>
      </section>

      <Skeleton v-if="loading" height="210px" :border-radius="'var(--radius-lg)'" />
    </main>
  </div>
</template>

<style scoped>
.blog-list {
  max-width: var(--container-xl);
  margin: 0 auto;
  padding: var(--spacing-md) var(--spacing-xl) 80px;
  display: grid;
  gap: var(--spacing-2xl);
}

.blog-list__content {
  display: grid;
  gap: var(--spacing-xl);
}

.blog-list__header,
.blog-list__filters {
  padding: var(--spacing-2xl) var(--spacing-3xl);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--spacing-xl);
  position: relative;
}

.blog-list__header::before,
.blog-list__filters::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 4px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-secondary));
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 0.6s cubic-bezier(0.4, 0, 0.2, 1);
}

.blog-list__header:hover::before,
.blog-list__filters:hover::before {
  transform: scaleX(1);
}

.blog-list__header h1 {
  margin: 0;
  font-size: var(--font-size-3xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-text);
  position: relative;
  display: inline-block;
}

.blog-list__header h1::after {
  content: '';
  position: absolute;
  bottom: -4px;
  left: 0;
  width: 0;
  height: 3px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-accent));
  transition: width 0.5s cubic-bezier(0.4, 0, 0.2, 1);
}

.blog-list__header:hover h1::after {
  width: 100%;
}

.blog-list__header p {
  margin: var(--spacing-xs) 0 0;
  color: var(--color-text-secondary);
  font-size: var(--font-size-base);
  transition: color var(--transition-normal);
}

.blog-list__header:hover p {
  color: var(--color-text);
}

.blog-list__counter {
  font-weight: var(--font-weight-semibold);
  color: var(--color-primary);
  font-size: var(--font-size-lg);
  padding: var(--spacing-sm) var(--spacing-lg);
  background: linear-gradient(135deg, rgba(var(--color-primary-rgb), 0.1), rgba(var(--color-accent-rgb), 0.05));
  border-radius: var(--radius-full);
  transition: all var(--transition-normal);
  border: 1px solid rgba(var(--color-primary-rgb), 0.2);
}

.blog-list__counter:hover {
  transform: scale(1.05);
  box-shadow: 0 4px 12px rgba(var(--color-primary-rgb), 0.15);
}

.blog-list__filters {
  flex-direction: column;
  align-items: stretch;
}

.blog-list__search {
  display: inline-flex;
  align-items: center;
  width: 100%;
  position: relative;
}

.blog-list__search::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  width: 0;
  height: 2px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-accent));
  transition: width 0.4s cubic-bezier(0.4, 0, 0.2, 1);
  pointer-events: none;
}

.blog-list__search:has(.p-inputtext:focus)::after {
  width: 100%;
}

.blog-list__search :deep(.p-inputtext) {
  width: 100%;
  padding: var(--spacing-md) var(--spacing-lg) var(--spacing-md) calc(var(--spacing-3xl) + var(--spacing-xs));
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  color: var(--color-text);
  font-size: var(--font-size-base);
  transition: all var(--transition-normal);
}

.blog-list__search :deep(.p-inputtext:hover) {
  border-color: rgba(var(--color-primary-rgb), 0.3);
  box-shadow: 0 2px 8px rgba(var(--color-primary-rgb), 0.05);
  transform: translateY(-1px);
}

.blog-list__search :deep(.p-inputtext:focus) {
  border-color: var(--color-primary);
  box-shadow: var(--shadow-focus);
  transform: translateY(-2px);
}

.blog-list__filters i {
  font-size: var(--font-size-lg);
  left: var(--spacing-md);
  color: var(--color-text-tertiary);
  transition: all var(--transition-normal);
}

.blog-list__search:has(.p-inputtext:focus) i {
  color: var(--color-primary);
  transform: scale(1.1);
}

.blog-list__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-md);
}

.blog-list__tags :deep(.p-chip) {
  cursor: pointer;
  background: var(--color-surface-2);
  border: 1px solid var(--color-border);
  border-radius: clamp(14px, 4vw, 22px);
  transition: all var(--transition-normal);
  padding: var(--spacing-xs) var(--spacing-md);
  position: relative;
  overflow: hidden;
  font-family: var(--font-family-subtitle);
}

.blog-list__tags :deep(.p-chip::before) {
  content: '';
  position: absolute;
  top: 0;
  left: -100%;
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.3), transparent);
  transition: left 0.5s;
}

.blog-list__tags :deep(.p-chip:hover) {
  transform: translateY(-1px);
  border-color: var(--color-primary);
  box-shadow: var(--shadow-sm);
}

.blog-list__tags :deep(.p-chip:hover::before) {
  left: 100%;
}

.blog-list__tags :deep(.p-chip.active) {
  background: var(--color-primary-light);
  border-color: var(--color-primary);
  font-weight: var(--font-weight-medium);
  box-shadow: 0 2px 8px rgba(var(--color-primary-rgb), 0.2);
}

.blog-list__tags :deep(.p-chip.active::before) {
  animation: chip-shimmer 2s linear infinite;
}

@keyframes chip-shimmer {
  0% { left: -100%; }
  100% { left: 100%; }
}

.blog-list__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: var(--spacing-xl);
}

.blog-card {
  padding: var(--spacing-2xl);
  display: grid;
  gap: var(--spacing-lg);
  transition: all var(--transition-normal);
  position: relative;
  overflow: hidden;
}

.blog-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 4px;
  height: 0;
  background: linear-gradient(180deg, var(--color-primary), var(--color-accent));
  transition: height 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}

.blog-card::after {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at top right, rgba(var(--color-primary-rgb), 0.05), transparent 50%);
  opacity: 0;
  transition: opacity var(--transition-normal);
  pointer-events: none;
}

.blog-card:hover {
  box-shadow: var(--shadow-lg), 0 0 0 1px rgba(var(--color-primary-rgb), 0.15);
}

.blog-card:hover::before {
  height: 100%;
}

.blog-card:hover::after {
  opacity: 1;
}

.blog-card__header {
  display: flex;
  justify-content: space-between;
  gap: var(--spacing-md);
}

.blog-card__header h2 {
  margin: 0;
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text);
  transition: all var(--transition-normal);
  position: relative;
  display: inline-block;
}

.blog-card:hover .blog-card__header h2 {
  color: var(--color-primary);
  transform: translateX(4px);
}

.blog-card__date {
  margin: var(--spacing-xs) 0 0;
  color: var(--color-text-tertiary);
  font-size: var(--font-size-sm);
  transition: color var(--transition-normal);
}

.blog-card:hover .blog-card__date {
  color: var(--color-text-secondary);
}

.blog-card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-xs);
  align-items: flex-start;
}

.blog-card__tags :deep(.p-tag) {
  border-radius: clamp(12px, 3.6vw, 18px);
  font-family: var(--font-family-subtitle);
  transition: all var(--transition-normal);
}

.blog-card:hover .blog-card__tags :deep(.p-tag) {
  transform: translateY(-1px);
}

.blog-card__summary {
  margin: 0;
  color: var(--color-text-secondary);
  line-height: var(--line-height-relaxed);
  font-size: var(--font-size-base);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  transition: color var(--transition-normal);
}

.blog-card:hover .blog-card__summary {
  color: var(--color-text);
}

.blog-card__actions {
  display: flex;
  justify-content: flex-end;
  margin-top: var(--spacing-sm);
}

.blog-card__actions :deep(.p-button) {
  transition: all var(--transition-normal);
  position: relative;
}

.blog-card__actions :deep(.p-button .pi) {
  transition: transform var(--transition-normal);
}

.blog-card:hover .blog-card__actions :deep(.p-button .pi) {
  transform: translateX(4px);
}

/* 空状态样式 */
.blog-list__empty {
  display: grid;
  gap: var(--spacing-3xl);
}

.empty-state {
  padding: var(--spacing-4xl) var(--spacing-3xl);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-xl);
  background: linear-gradient(135deg, 
    rgba(var(--color-primary-rgb), 0.03), 
    rgba(var(--color-secondary-rgb), 0.03));
  border: 2px dashed rgba(var(--color-border-rgb), 0.3);
  transition: all var(--transition-normal);
}

.empty-state:hover {
  border-color: rgba(var(--color-primary-rgb), 0.4);
  box-shadow: var(--shadow-md);
}

.empty-state__icon {
  width: 80px;
  height: 80px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, 
    rgba(var(--color-primary-rgb), 0.1), 
    rgba(var(--color-secondary-rgb), 0.1));
  border-radius: 50%;
  margin-bottom: var(--spacing-md);
}

.empty-state__icon i {
  font-size: 2.5rem;
  color: var(--color-text-tertiary);
}

.empty-state__title {
  margin: 0;
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-text);
}

.empty-state__message {
  margin: 0;
  font-size: var(--font-size-lg);
  color: var(--color-text-secondary);
  max-width: 500px;
}

/* 推荐区块样式 */
.recommended-section {
  display: grid;
  gap: var(--spacing-xl);
}

.recommended-section__title {
  margin: 0;
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-text);
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
  justify-content: center;
  padding: var(--spacing-xl);
  background: linear-gradient(135deg, 
    rgba(var(--color-primary-rgb), 0.08), 
    rgba(var(--color-accent-rgb), 0.08));
  border-radius: var(--radius-lg);
  position: relative;
  overflow: hidden;
}

.recommended-section__title::before {
  content: '';
  position: absolute;
  top: 0;
  left: -100%;
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, 
    transparent, 
    rgba(var(--color-primary-rgb), 0.1), 
    transparent);
  animation: shimmer 3s infinite;
}

@keyframes shimmer {
  0% { left: -100%; }
  100% { left: 100%; }
}

.recommended-section__title i {
  font-size: 1.5rem;
  background: linear-gradient(135deg, var(--color-primary), var(--color-accent));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

@media (max-width: 768px) {
  .blog-list {
    padding: var(--spacing-xl) var(--spacing-md) 80px;
  }
  
  .blog-list__header,
  .blog-list__filters {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--spacing-md);
  }
  
  .blog-list__header h1 {
    font-size: var(--font-size-2xl);
  }

  .blog-card__header {
    flex-direction: column;
    align-items: flex-start;
  }
  
  .blog-card__header h2 {
    font-size: var(--font-size-lg);
  }

  .blog-card__actions {
    justify-content: flex-start;
    flex-wrap: wrap;
  }
  
  .blog-list__grid {
    grid-template-columns: 1fr;
    gap: var(--spacing-lg);
  }
  
  .blog-card {
    padding: var(--spacing-lg);
  }
  
  /* 移动端减少动画复杂度 */
  .blog-list__header::before,
  .blog-list__filters::before,
  .blog-list__search::after,
  .blog-list__tags :deep(.p-chip::before),
  .blog-card::before,
  .blog-card::after {
    display: none;
  }
  
  .blog-list__counter:hover,
  .blog-list__search :deep(.p-inputtext:hover),
  .blog-list__tags :deep(.p-chip:hover),
  .blog-card:hover,
  .blog-card:hover .blog-card__header h2 {
    transform: none;
  }

  .blog-list__tags :deep(.p-chip),
  .blog-card__tags :deep(.p-tag) {
    border-radius: clamp(16px, 5.8vw, 24px);
  }
  
  .blog-list__header h1::after,
  .blog-card__header h2::after {
    display: none;
  }
  
  /* 移动端搜索框全宽 */
  .blog-list__search {
    width: 100%;
  }
  
  .blog-list__search :deep(.p-inputtext) {
    width: 100%;
  }
}
</style>
