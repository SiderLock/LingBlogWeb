<script setup lang="ts">
import { computed } from 'vue';
import { RouterView, useRoute } from 'vue-router';
import Toast from 'primevue/toast';
import ConfirmDialog from 'primevue/confirmdialog';
import TabShell from './components/layout/TabShell.vue';
import HomeView from './views/HomeView.vue';
import BlogListView from './views/blog/BlogListView.vue';
import TimelineView from './views/TimelineView.vue';

const route = useRoute();

const isTabRoute = computed(() => {
  const tab = route.meta.tab;
  return tab === 'home' || tab === 'blog' || tab === 'timeline';
});
</script>

<template>
  <TabShell v-if="isTabRoute">
    <template #home>
      <HomeView />
    </template>
    <template #blog>
      <BlogListView />
    </template>
    <template #timeline>
      <TimelineView />
    </template>
  </TabShell>

  <RouterView v-else v-slot="{ Component, route: r }">
    <Transition
      :name="typeof r.meta.transition === 'string' ? r.meta.transition : 'page-fade'"
      mode="out-in"
    >
      <component :is="Component" :key="r.path" />
    </Transition>
  </RouterView>

  <Toast position="top-right" />
  <ConfirmDialog />
</template>

<style>
/* 非 Tab 路由的页面过渡动画（博客详情、管理后台） */
.page-fade-enter-active {
  animation: page-fade-in 0.4s cubic-bezier(0.25, 0.1, 0.25, 1);
  position: relative;
  z-index: 1;
}

.page-fade-leave-active {
  animation: page-fade-out 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  position: relative;
  z-index: 0;
}

@keyframes page-fade-in {
  0% {
    opacity: 0;
    transform: translateY(12px);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}

@keyframes page-fade-out {
  0% {
    opacity: 1;
    transform: none;
  }
  100% {
    opacity: 0;
    transform: translateY(-8px);
  }
}

/* 滑动过渡 */
.page-slide-enter-active {
  animation: page-slide-in 0.45s cubic-bezier(0.25, 0.1, 0.25, 1);
}

.page-slide-leave-active {
  animation: page-slide-out 0.35s cubic-bezier(0.4, 0, 0.2, 1);
}

@keyframes page-slide-in {
  0% {
    opacity: 0;
    transform: translateX(30px);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}

@keyframes page-slide-out {
  0% {
    opacity: 1;
    transform: none;
  }
  100% {
    opacity: 0;
    transform: translateX(-30px);
  }
}

/* 缩放过渡 */
.page-scale-enter-active {
  animation: page-scale-in 0.4s cubic-bezier(0.68, -0.3, 0.265, 1.3);
}

.page-scale-leave-active {
  animation: page-scale-out 0.3s cubic-bezier(0.4, 0, 1, 1);
}

@keyframes page-scale-in {
  0% {
    opacity: 0;
    transform: scale(0.9);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}

@keyframes page-scale-out {
  0% {
    opacity: 1;
    transform: none;
  }
  100% {
    opacity: 0;
    transform: scale(1.05);
  }
}

/* 移动端优化 */
@media (max-width: 768px) {
  .page-fade-enter-active,
  .page-slide-enter-active,
  .page-scale-enter-active {
    animation-duration: 0.3s;
  }

  .page-fade-leave-active,
  .page-slide-leave-active,
  .page-scale-leave-active {
    animation-duration: 0.25s;
  }
}
</style>
