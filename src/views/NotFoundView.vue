<script setup lang="ts">
import SiteTopBar from '../components/layout/SiteTopBar.vue';
import PageDecorations from '../components/common/PageDecorations.vue';
import ModernButton from '../components/ui/ModernButton.vue';
</script>

<template>
  <div class="not-found">
    <PageDecorations />
    <SiteTopBar />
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
  min-height: 100vh;
  gap: var(--spacing-xl);
  text-align: center;
  padding: var(--spacing-2xl);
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
</style>
