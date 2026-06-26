<script setup lang="ts">
import { ref, computed } from 'vue';
import { useRouter } from 'vue-router';
import { useAppStore } from '../../stores/app';
import Fuse from 'fuse.js';
import { setPageMeta } from '../../services/seo';
import SiteTopBar from '../../components/layout/SiteTopBar.vue';

const router = useRouter();
const store = useAppStore();
const searchText = ref('');
const activeTag = ref<string | null>(null);

setPageMeta({
  title: '博客',
  description: '翎巡的博客文章列表',
  type: 'website',
});

const allTags = computed(() => {
  const tags = new Set<string>();
  store.publishedPosts.forEach(p => p.tags.forEach(t => tags.add(t)));
  return Array.from(tags);
});

const fuse = computed(() => new Fuse(store.publishedPosts, {
  keys: ['title', 'summary', 'tags'],
  threshold: 0.3,
}));

const filteredPosts = computed(() => {
  let posts = store.publishedPosts;
  if (activeTag.value) {
    posts = posts.filter(p => p.tags.includes(activeTag.value!));
  }
  if (searchText.value.trim()) {
    const results = fuse.value.search(searchText.value);
    posts = results.map(r => r.item);
    if (activeTag.value) {
      posts = posts.filter(p => p.tags.includes(activeTag.value!));
    }
  }
  return posts;
});

function openPost(slug: string) {
  router.push({ name: 'BlogDetail', params: { slug } });
}

function toggleTag(tag: string) {
  activeTag.value = activeTag.value === tag ? null : tag;
}
</script>

<template>
  <div class="blog-list-view">
    <SiteTopBar />

    <div class="blog-list-container">
      <!-- CMD Finder -->
      <div class="cmd-finder">
        <span class="cmd-finder__prompt">&gt;</span>
        <input
          v-model="searchText"
          class="cmd-finder__input"
          placeholder="Search logs_"
          type="text"
        />
        <span class="cmd-finder__cursor"></span>
      </div>

      <!-- 全息标签胶囊 -->
      <div class="holo-tags" v-if="allTags.length">
        <button
          v-for="tag in allTags"
          :key="tag"
          class="holo-tag"
          :class="{ 'holo-tag--active': activeTag === tag }"
          @click="toggleTag(tag)"
        >
          {{ tag }}
        </button>
      </div>

      <!-- 瀑布流阵列 -->
      <div class="masonry-grid">
        <TransitionGroup name="shuffle">
          <article
            v-for="post in filteredPosts"
            :key="post.slug"
            class="masonry-card spotlight-card"
            @click="openPost(post.slug)"
          >
            <h3 class="masonry-card__title">{{ post.title }}</h3>
            <p class="masonry-card__summary">{{ post.summary }}</p>
            <div class="masonry-card__tags">
              <span v-for="tag in post.tags" :key="tag" class="blog-tag-pill">{{ tag }}</span>
            </div>
            <span class="masonry-card__date">{{ new Date(post.createdAt).toLocaleDateString() }}</span>
          </article>
        </TransitionGroup>
      </div>

      <!-- 空状态 -->
      <div v-if="!filteredPosts.length" class="blog-empty-state">
        <p>> No matching logs found.</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.blog-list-view {
  background: var(--bg-base);
  min-height: 100vh;
  padding: 120px 24px 80px;
}

.blog-list-container {
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 32px;
}

/* CMD Finder — Spotlight 风格搜索框 */
.cmd-finder {
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: 600px;
  width: 100%;
  margin: 0 auto;
  padding: 20px 28px;
  background: var(--bg-glass);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid var(--border-glass);
  border-radius: 20px;
  box-shadow: var(--shadow-glass);
  transition: border-color 0.3s ease, box-shadow 0.3s ease;
}

.cmd-finder:focus-within {
  border-color: var(--accent);
  box-shadow: 0 0 0 4px var(--accent-glow), var(--shadow-glass);
}

.cmd-finder__prompt {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--accent);
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  user-select: none;
}

.cmd-finder__input {
  flex: 1;
  border: none;
  outline: none;
  background: transparent;
  font-size: 1.5rem;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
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

@keyframes cmd-blink {
  0%, 50% { opacity: 1; }
  51%, 100% { opacity: 0; }
}

/* 全息标签胶囊 */
.holo-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: center;
}

.holo-tag {
  padding: 6px 18px;
  border: 1px solid var(--border-glass);
  border-radius: 999px;
  background: var(--bg-glass);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: var(--text-muted);
  font-size: 0.875rem;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  cursor: pointer;
  transition: all 0.3s ease;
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
  color: #fff;
  box-shadow: 0 0 16px var(--accent-glow);
}

/* 瀑布流阵列 */
.masonry-grid {
  columns: 3;
  column-gap: 20px;
}

.masonry-card {
  break-inside: avoid;
  margin-bottom: 20px;
  padding: 24px;
  background: var(--bg-glass);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid var(--border-glass);
  border-radius: 16px;
  box-shadow: var(--shadow-glass);
  cursor: pointer;
  transition: transform 0.3s ease, box-shadow 0.3s ease, border-color 0.3s ease;
  display: block;
}

.masonry-card:hover {
  transform: translateY(-4px);
  border-color: var(--border-glass-hover);
  box-shadow: 0 16px 48px var(--accent-glow), var(--shadow-glass);
}

.masonry-card__title {
  margin: 0 0 8px;
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-main);
  line-height: 1.4;
}

.masonry-card__summary {
  margin: 0 0 16px;
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--text-muted);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.masonry-card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}

.blog-tag-pill {
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--accent-glow);
  color: var(--accent);
  font-size: 0.75rem;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-weight: 500;
}

.masonry-card__date {
  font-size: 0.8125rem;
  color: var(--text-dim);
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
}

/* 空状态 */
.blog-empty-state {
  text-align: center;
  padding: 80px 24px;
  color: var(--text-dim);
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 1rem;
}

/* Shuffle 过渡动画 */
.shuffle-enter-active,
.shuffle-leave-active {
  transition: all 0.4s ease;
}

.shuffle-enter-from,
.shuffle-leave-to {
  opacity: 0;
  transform: translateY(20px) scale(0.95);
}

.shuffle-leave-active {
  position: absolute;
  width: 100%;
}

/* 响应式 */
@media (max-width: 1024px) {
  .masonry-grid {
    columns: 2;
  }
}

@media (max-width: 768px) {
  .blog-list-view {
    padding: 100px 16px 60px;
  }

  .cmd-finder {
    padding: 16px 20px;
  }

  .cmd-finder__input,
  .cmd-finder__prompt {
    font-size: 1.125rem;
  }

  .masonry-grid {
    columns: 1;
  }
}
</style>
