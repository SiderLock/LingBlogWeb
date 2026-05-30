<template>
  <div class="not-found">
    <h1>404</h1>
    <p>迷失在星际航线？页面不存在或已被迁移。</p>
    <RouterLink to="/" class="not-found__link">返回首页</RouterLink>
  </div>
</template>

<style scoped>
.not-found {
  min-height: 100vh;
  display: grid;
  place-items: center;
  gap: 1rem;
  text-align: center;
}

.not-found h1 {
  font-size: clamp(4rem, 12vw, 8rem);
  margin: 0;
}

.not-found__link {
  margin-top: 1rem;
  padding: 0.75rem 1.75rem;
  border-radius: 999px;
  background: var(--gradient-hero);
  color: #0f172a;
  font-weight: 600;
  letter-spacing: 0.1em;
}
</style>
