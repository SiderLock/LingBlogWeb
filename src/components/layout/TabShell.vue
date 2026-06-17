<script setup lang="ts">
import { ref, watch, onUnmounted, provide } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import TabBar from './TabBar.vue'

export type TabId = 'home' | 'blog' | 'timeline'

const TAB_KEY = Symbol('activeTab') as InjectionKey<Ref<TabId>>

import type { InjectionKey, Ref } from 'vue'

const route = useRoute()
const router = useRouter()

const activeTab = ref<TabId>('home')
const isTransitioning = ref(false)

let blurTimeout: ReturnType<typeof setTimeout> | undefined

provide(TAB_KEY, activeTab)

function resolveTab(path: string): TabId {
  if (path === '/') return 'home'
  if (path === '/blog' || path.startsWith('/blog/')) return 'blog'
  if (path === '/timeline') return 'timeline'
  return 'home'
}

function syncTabFromRoute(): void {
  activeTab.value = resolveTab(route.path)
}

syncTabFromRoute()

watch(() => route.path, syncTabFromRoute, { immediate: true })

function handleTabChange(tab: string): void {
  const routeMap: Record<TabId, string> = {
    home: '/',
    blog: '/blog',
    timeline: '/timeline',
  }
  const target = routeMap[tab as TabId]
  if (target && route.path !== target) {
    router.replace(target)
  }
}

watch(activeTab, (newTab, oldTab) => {
  if (newTab !== oldTab) {
    handleTabChange(newTab)
  }
})

function onBeforeLeave(): void {
  isTransitioning.value = true
  if (blurTimeout) clearTimeout(blurTimeout)
}

function onAfterLeave(): void {
  blurTimeout = setTimeout(() => {
    isTransitioning.value = false
  }, 300)
}

onUnmounted(() => {
  if (blurTimeout) clearTimeout(blurTimeout)
})
</script>

<template>
  <div class="tab-shell">
    <div class="tab-shell__content">
      <div
        v-if="isTransitioning"
        class="tab-shell__blur-overlay"
      ></div>
      <Transition
        name="tab-slide"
        mode="out-in"
        @before-leave="onBeforeLeave"
        @after-leave="onAfterLeave"
      >
        <div
          v-if="activeTab === 'home'"
          key="home"
          class="tab-shell__panel"
        >
          <slot name="home"></slot>
        </div>
        <div
          v-else-if="activeTab === 'blog'"
          key="blog"
          class="tab-shell__panel"
        >
          <slot name="blog"></slot>
        </div>
        <div
          v-else-if="activeTab === 'timeline'"
          key="timeline"
          class="tab-shell__panel"
        >
          <slot name="timeline"></slot>
        </div>
      </Transition>
    </div>
    <TabBar :active-tab="activeTab" @update:active-tab="handleTabChange" />
  </div>
</template>

<style scoped>
.tab-shell {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  min-height: 100dvh;
}

.tab-shell__content {
  flex: 1;
  position: relative;
  overflow: hidden;
}

.tab-shell__panel {
  width: 100%;
}

.tab-shell__blur-overlay {
  position: absolute;
  inset: 0;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  z-index: 1;
  pointer-events: none;
  animation: overlay-fade 300ms ease-out forwards;
}

@keyframes overlay-fade {
  0% { opacity: 1; }
  100% { opacity: 0; }
}

.tab-slide-enter-active {
  animation: tab-slide-in 300ms cubic-bezier(0.25, 0.1, 0.25, 1);
}

.tab-slide-leave-active {
  animation: tab-slide-out 200ms cubic-bezier(0.4, 0, 1, 1);
}

@keyframes tab-slide-in {
  0% {
    opacity: 0;
    transform: translateY(24px);
  }
  100% {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes tab-slide-out {
  0% {
    opacity: 1;
    transform: translateY(0);
  }
  100% {
    opacity: 0;
    transform: translateY(-16px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .tab-slide-enter-active,
  .tab-slide-leave-active {
    animation-duration: 0.01ms !important;
  }
  .tab-shell__blur-overlay {
    display: none;
  }
}
</style>
