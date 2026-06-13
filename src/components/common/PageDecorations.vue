<script setup lang="ts">
// 页面装饰动效组件
</script>

<template>
  <div class="page-decorations" aria-hidden="true">
    <div class="page-decorations__wash"></div>
    <div class="page-decorations__grain"></div>
  </div>
</template>

<style scoped>
.page-decorations {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: -999;
  overflow: hidden;
}

.page-decorations__wash,
.page-decorations__grain {
  position: absolute;
  inset: 0;
}

.page-decorations__wash {
  background:
    linear-gradient(120deg, rgba(var(--color-primary-rgb), 0.08), transparent 32%),
    linear-gradient(240deg, rgba(var(--color-secondary-rgb), 0.06), transparent 38%),
    linear-gradient(180deg, transparent, rgba(var(--color-accent-rgb), 0.04));
}

.page-decorations__grain {
  opacity: 0.04;
  background-image:
    linear-gradient(rgba(var(--color-text-primary-rgb, 61, 47, 40), 0.18) 1px, transparent 1px),
    linear-gradient(90deg, rgba(var(--color-text-primary-rgb, 61, 47, 40), 0.18) 1px, transparent 1px);
  background-size: 64px 64px;
  mask-image: linear-gradient(180deg, transparent 0%, black 18%, black 82%, transparent 100%);
  -webkit-mask-image: linear-gradient(180deg, transparent 0%, black 18%, black 82%, transparent 100%);
}

/* 移动端优化 */
@media (max-width: 768px) {
  .page-decorations__grain {
    background-size: 80px 80px;
    opacity: 0.025;
  }
}
</style>
