<script setup lang="ts">
import PageDecorations from '../components/common/PageDecorations.vue';
import ModernButton from '../components/ui/ModernButton.vue';
import { setPageMeta } from '../services/seo';

// 404 也要写标题：否则标签页与分享卡片会沿用上一个路由的标题，
// 或只剩站点名，看不出"这一页不存在"。
setPageMeta({
  title: '页面不存在',
  description: '你访问的页面不存在或已被迁移。',
});
</script>

<template>
  <div class="not-found">
    <PageDecorations />
    <main class="not-found__content">
      <h1 class="not-found__title">404</h1>
      <p class="not-found__desc">迷失在星际航线？页面不存在或已被迁移。</p>
      <RouterLink to="/">
        <ModernButton variant="primary" icon-right="arrow-right">返回首页</ModernButton>
      </RouterLink>
    </main>
  </div>
</template>

<style scoped>
.not-found {
  position: relative;
  min-height: 100vh;
  overflow: hidden;
}

.not-found__content {
  position: relative;
  z-index: 10;
  display: grid;
  place-items: center;
  min-height: min(680px, calc(100dvh - 56px));
  gap: clamp(14px, 2vw, 24px);
  text-align: center;
  padding: clamp(16px, 4vw, 40px) max(16px, 4vw);
}

.not-found__title {
  font-size: clamp(5rem, 14vw, 10rem);
  margin: 0;
  font-weight: var(--font-weight-extrabold);
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  line-height: 1;
  font-family: var(--font-family-display-serif);
}

.not-found__desc {
  margin: 0;
  font-size: var(--font-size-lg);
  color: var(--color-text-secondary);
  max-width: 480px;
  line-height: var(--line-height-relaxed);
}

@media (max-width: 768px) {
  .not-found__title {
    font-size: clamp(4rem, 18vw, 7rem);
  }

  .not-found__desc {
    font-size: var(--font-size-base);
  }
}

@media (max-width: 390px) {
  .not-found__content { min-height: min(560px, calc(100dvh - 48px)); padding-inline: 14px; }
  .not-found__desc { max-width: 32ch; }
}
</style>
