<script setup lang="ts">
import { computed } from 'vue';
import SiteTopBar from './SiteTopBar.vue';

interface Props {
  title?: string;
  subtitle?: string;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  showTopBar?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const props = withDefaults(defineProps<Props>(), {
  maxWidth: 'xl',
  showTopBar: true,
  padding: 'md',
});

const containerClass = computed(() => {
  const widthMap = {
    sm: 'container-sm',
    md: 'container-md',
    lg: 'container-lg',
    xl: 'container-xl',
    full: 'container-full',
  };
  
  const paddingMap = {
    none: 'padding-none',
    sm: 'padding-sm',
    md: 'padding-md',
    lg: 'padding-lg',
  };
  
  return `${widthMap[props.maxWidth]} ${paddingMap[props.padding]}`;
});
</script>

<template>
  <div class="page-layout">
    <SiteTopBar v-if="showTopBar" />
    
    <main class="page-layout__content">
      <div class="page-layout__container" :class="containerClass">
        <!-- 页面标题区域 -->
        <header v-if="title || $slots.header" class="page-layout__header">
          <slot name="header">
            <h1 v-if="title" class="page-layout__title">{{ title }}</h1>
            <p v-if="subtitle" class="page-layout__subtitle">{{ subtitle }}</p>
          </slot>
        </header>
        
        <!-- 主要内容区域 -->
        <div class="page-layout__main">
          <slot></slot>
        </div>
        
        <!-- 页脚区域 -->
        <footer v-if="$slots.footer" class="page-layout__footer">
          <slot name="footer"></slot>
        </footer>
      </div>
    </main>
  </div>
</template>

<style scoped>
.page-layout {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--gradient-bg-main);
}

.page-layout__content {
  flex: 1;
  position: relative;
  padding-top: var(--spacing-2xl);
  padding-bottom: var(--spacing-4xl);
}

.page-layout__container {
  width: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2xl);
}

.container-sm { max-width: var(--container-sm); }
.container-md { max-width: var(--container-md); }
.container-lg { max-width: var(--container-lg); }
.container-xl { max-width: var(--container-xl); }
.container-full { max-width: 100%; }

.padding-none { padding-left: 0; padding-right: 0; }
.padding-sm { padding-left: var(--spacing-md); padding-right: var(--spacing-md); }
.padding-md { padding-left: var(--spacing-lg); padding-right: var(--spacing-lg); }
.padding-lg { padding-left: var(--spacing-xl); padding-right: var(--spacing-xl); }

.page-layout__header {
  text-align: center;
  animation: fadeInUp 0.6s ease-out;
}

.page-layout__title {
  font-family: var(--font-family-title);
  margin: 0 0 var(--spacing-md) 0;
  font-size: clamp(var(--font-size-3xl), 5vw, var(--font-size-5xl));
  font-weight: 650;
  letter-spacing: 0;
  background: var(--gradient-secondary);
  background-size: 200% auto;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  animation: gradient-shift 5s ease infinite;
}

.page-layout__subtitle {
  font-family: var(--font-family-subtitle);
  margin: 0;
  font-size: var(--font-size-lg);
  color: var(--color-text-secondary);
  max-width: 600px;
  margin: 0 auto;
  line-height: var(--line-height-relaxed);
}

.page-layout__main {
  animation: fadeInUp 0.8s ease-out 0.1s both;
}

.page-layout__footer {
  margin-top: var(--spacing-3xl);
  padding-top: var(--spacing-2xl);
  border-top: 1px solid var(--color-border-light);
  animation: fadeInUp 1s ease-out 0.2s both;
}

@media (max-width: 768px) {
  .page-layout__content {
    padding-top: var(--spacing-xl);
    padding-bottom: var(--spacing-3xl);
  }
  
  .page-layout__container {
    gap: var(--spacing-xl);
  }
}
</style>
