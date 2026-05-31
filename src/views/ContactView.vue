<script setup lang="ts">
import { computed, onMounted } from 'vue';
import Card from 'primevue/card';
import { useAppStore } from '../stores/app';
import AppIcon from '../components/common/AppIcon.vue';
import SiteTopBar from '../components/layout/SiteTopBar.vue';
import PageDecorations from '../components/common/PageDecorations.vue';
import { setPageMeta } from '../services/seo';

const store = useAppStore();

const profile = computed(() => store.profile);
const config = computed(() => store.config);

const contactMethods = computed(() => {
  if (!profile.value?.contacts) return [];
  return profile.value.contacts;
});

function openContact(url: string) {
  window.open(url, '_blank', 'noopener');
}

onMounted(() => {
  setPageMeta({
    title: '联系我',
    description: '通过 GitHub、Bilibili、微博、QQ、Email 等方式联系翎巡。',
    type: 'website',
  });
  store.bootstrap();
});
</script>

<template>
  <div class="contact-view">
    <PageDecorations />
    <div class="contact-view__background"></div>
    
    <div class="contact-view__content">
      <SiteTopBar />
      
      <main class="contact-view__main">
        <div class="contact-view__header">
          <h1 class="contact-view__title">
            <AppIcon name="mail" :size="32" />
            联系我
          </h1>
          <p class="contact-view__subtitle">
            {{ config?.siteTitle }} 期待与您交流
          </p>
        </div>

        <div class="contact-view__grid">
          <!-- 联系方式 -->
          <Card class="contact-methods">
            <template #title>
              <h3 class="methods-title">
                <AppIcon name="phone" :size="20" />
                联系方式
              </h3>
            </template>
            <template #content>
              <div class="methods-list">
                <div
                  v-for="contact in contactMethods"
                  :key="contact.label"
                  class="method-item"
                  @click="openContact(contact.url)"
                >
                  <div class="method-icon">
                    <i :class="contact.icon"></i>
                  </div>
                  <div class="method-info">
                    <strong>{{ contact.label }}</strong>
                    <span>{{ contact.url }}</span>
                  </div>
                  <AppIcon name="arrow-right" :size="16" class="method-arrow" />
                </div>
              </div>
            </template>
          </Card>

          <!-- 关于我 -->
          <Card class="quick-info">
            <template #title>
              <h3 class="info-title">
                <AppIcon name="info" :size="20" />
                关于我
              </h3>
            </template>
            <template #content>
              <div class="info-content">
                <p v-if="profile?.bio">{{ profile.bio }}</p>
                <p v-else>欢迎来到我的个人网站，期待与您交流！</p>
              </div>
            </template>
          </Card>
        </div>
      </main>
    </div>
  </div>
</template>

<style scoped>
.contact-view {
  position: relative;
  min-height: 100vh;
  overflow-x: hidden;
}

.contact-view__background {
  position: fixed;
  inset: 0;
  z-index: -2;
  background:
    radial-gradient(ellipse 80% 50% at 50% -20%, rgba(245, 158, 66, 0.15), transparent),
    radial-gradient(ellipse 60% 50% at 100% 50%, rgba(255, 138, 128, 0.1), transparent),
    radial-gradient(ellipse 60% 50% at 0% 50%, rgba(206, 147, 216, 0.08), transparent),
    linear-gradient(135deg, var(--color-bg-primary) 0%, var(--color-bg-secondary) 50%, var(--color-bg-tertiary) 100%);
  background-attachment: fixed;
}

.contact-view__content {
  position: relative;
  z-index: 1;
  padding-bottom: var(--spacing-4xl);
}

.contact-view__main {
  max-width: 1200px;
  margin: 0 auto;
  padding: var(--spacing-3xl);
}

.contact-view__header {
  text-align: center;
  margin-bottom: var(--spacing-4xl);
  animation: fade-slide-down 0.8s ease-out;
}

@keyframes fade-slide-down {
  from {
    opacity: 0;
    transform: translateY(-30px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.contact-view__title {
  margin: 0 0 var(--spacing-lg);
  font-size: clamp(2rem, 5vw, 3rem);
  font-weight: var(--font-weight-bold);
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-md);
}

.contact-view__title i {
  font-size: 0.8em;
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.contact-view__subtitle {
  margin: 0;
  font-size: var(--font-size-lg);
  color: var(--color-text-secondary);
}

.contact-view__grid {
  max-width: 800px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2xl);
  animation: fade-slide-up 1s ease-out 0.2s backwards;
}

@keyframes fade-slide-up {
  from {
    opacity: 0;
    transform: translateY(30px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* 联系方式卡片和关于我卡片 */
.contact-methods,
.quick-info {
  transition: all var(--transition-smooth);
}

.contact-methods:hover,
.quick-info:hover {
  box-shadow: var(--shadow-xl);
  transform: translateY(-4px);
}

.methods-title,
.info-title {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  margin: 0;
  font-size: var(--font-size-xl);
  color: var(--color-text);
}

.methods-title i,
.info-title i {
  color: var(--color-primary);
}

.methods-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
}

.method-item {
  display: flex;
  align-items: center;
  gap: var(--spacing-lg);
  padding: var(--spacing-xl);
  background: var(--color-surface-2);
  border-radius: var(--radius-lg);
  cursor: pointer;
  transition: all var(--transition-smooth);
  position: relative;
  overflow: hidden;
}

.method-item::before {
  content: '';
  position: absolute;
  top: 0;
  left: -100%;
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, transparent, rgba(var(--color-primary-rgb), 0.1), transparent);
  transition: left 0.5s ease;
}

.method-item:hover::before {
  left: 100%;
}

.method-item:hover {
  background: linear-gradient(135deg, rgba(var(--color-primary-rgb), 0.08), var(--color-surface-2));
  transform: translateX(8px);
  box-shadow: var(--shadow-md);
}

.method-icon {
  width: 48px;
  height: 48px;
  border-radius: var(--radius-md);
  background: linear-gradient(135deg, var(--color-primary), var(--color-secondary));
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  font-size: 1.5rem;
  flex-shrink: 0;
  transition: all var(--transition-smooth);
}

.method-item:hover .method-icon {
  transform: rotate(5deg) scale(1.1);
  box-shadow: 0 4px 12px rgba(var(--color-primary-rgb), 0.3);
}

.method-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2xs);
  min-width: 0;
}

.method-info strong {
  font-size: var(--font-size-base);
  color: var(--color-text);
}

.method-info span {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.method-arrow {
  color: var(--color-primary);
  transition: transform var(--transition-smooth);
}

.method-item:hover .method-arrow {
  transform: translateX(4px);
}

.info-content p {
  margin: 0;
  line-height: var(--line-height-relaxed);
  color: var(--color-text-secondary);
}

/* 深色主题适配 */
.dark-theme .contact-view__background {
  background:
    radial-gradient(ellipse 80% 50% at 50% -20%, rgba(245, 158, 66, 0.2), transparent),
    radial-gradient(ellipse 60% 50% at 100% 50%, rgba(255, 138, 128, 0.15), transparent),
    radial-gradient(ellipse 60% 50% at 0% 50%, rgba(206, 147, 216, 0.12), transparent),
    linear-gradient(135deg, var(--color-bg-primary) 0%, var(--color-bg-secondary) 50%, var(--color-bg-tertiary) 100%);
}

.dark-theme .method-item {
  background: rgba(255, 255, 255, 0.05);
}

.dark-theme .method-item:hover {
  background: rgba(245, 158, 66, 0.12);
}

.dark-theme .method-info strong {
  color: var(--color-text-primary);
}

.dark-theme .method-info span {
  color: var(--color-text-secondary);
}

.dark-theme .info-content p {
  color: var(--color-text-secondary);
}

/* 响应式 */
@media (max-width: 768px) {
  .contact-view__main {
    padding: var(--spacing-lg);
  }

  .contact-view__header {
    margin-bottom: var(--spacing-3xl);
  }

  .contact-view__title {
    font-size: 2rem;
    flex-direction: column;
    gap: var(--spacing-sm);
  }

  .method-item {
    padding: var(--spacing-md);
  }

  .method-icon {
    width: 40px;
    height: 40px;
    font-size: 1.2rem;
  }
}
</style>
