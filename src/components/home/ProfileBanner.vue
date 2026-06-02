<script setup lang="ts">
import Avatar from 'primevue/avatar';
import Button from 'primevue/button';
import type { ProfileInfo } from '../../types/models';

interface Props {
  profile: ProfileInfo | null;
}

const props = defineProps<Props>();

function openLink(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}
</script>

<template>
  <div class="profile-banner card" v-if="props.profile">
    <div class="profile-banner__left">
      <Avatar :image="props.profile.avatar" shape="circle" size="xlarge" class="profile-banner__avatar" />
      <div class="profile-banner__info">
        <h3 class="profile-banner__name">{{ props.profile.displayName }}</h3>
        <p class="profile-banner__title">{{ props.profile.title }}</p>
        <p class="profile-banner__bio">{{ props.profile.bio }}</p>
      </div>
    </div>
    <div class="profile-banner__right">
      <div class="profile-banner__contacts">
        <Button
          v-for="contact in props.profile.contacts"
          :key="contact.label"
          :icon="contact.icon"
          :label="contact.label"
          text
          rounded
          size="small"
          class="profile-banner__contact-btn"
          @click="openLink(contact.url)"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.profile-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-2xl);
  padding: var(--spacing-2xl) var(--spacing-3xl);
  transition: all var(--transition-smooth);
  position: relative;
  overflow: hidden;
  margin-bottom: var(--spacing-2xl);
  border-radius: var(--radius-xl);
}

.profile-banner::before {
  content: '';
  position: absolute;
  top: 0;
  left: -100%;
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, transparent, rgba(245, 158, 66, 0.08), transparent);
  transition: left 0.8s ease;
}

.profile-banner:hover::before {
  left: 100%;
}

.profile-banner:hover {
  box-shadow: var(--shadow-xl), 0 0 0 1px rgba(245, 158, 66, 0.15);
  transform: translateY(-2px);
  border-color: rgba(245, 158, 66, 0.2);
}

.profile-banner__left {
  display: flex;
  align-items: center;
  gap: var(--spacing-xl);
  flex: 1;
  min-width: 0;
  position: relative;
  z-index: 1;
}

.profile-banner__avatar {
  flex-shrink: 0;
  transition: all var(--transition-smooth);
  border: 3px solid transparent;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.profile-banner:hover .profile-banner__avatar {
  border-color: #f59e42;
  box-shadow: 0 0 20px rgba(245, 158, 66, 0.4);
  transform: rotate(-5deg) scale(1.05);
}

.profile-banner__info {
  flex: 1;
  min-width: 0;
}

.profile-banner__name {
  margin: 0 0 var(--spacing-xs);
  font-size: var(--font-size-2xl);
  font-weight: 700;
  background: linear-gradient(135deg, #f59e42, #ff8a80);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  transition: all var(--transition-smooth);
}

.profile-banner:hover .profile-banner__name {
  transform: translateX(4px);
}

.profile-banner__title {
  margin: 0 0 var(--spacing-sm);
  color: var(--color-text-secondary);
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-medium);
}

.profile-banner__bio {
  margin: 0;
  color: var(--color-text-tertiary);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-relaxed);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.profile-banner__right {
  flex-shrink: 0;
  position: relative;
  z-index: 1;
}

.profile-banner__contacts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-md);
  justify-content: flex-end;
}

.profile-banner__contact-btn {
  transition: all var(--transition-smooth);
  min-height: 40px;
  padding-inline: var(--spacing-md) !important;
}

.profile-banner__contact-btn:hover {
  transform: translateY(-2px) scale(1.05);
  background: rgba(245, 158, 66, 0.12) !important;
  color: #f59e42 !important;
  box-shadow: var(--shadow-sm);
}

/* 深色主题适配 */
:global([data-theme="dark"]) .profile-banner {
  background: linear-gradient(135deg, 
    rgba(36, 31, 26, 0.9), 
    rgba(46, 40, 34, 0.9));
  backdrop-filter: blur(16px) saturate(120%);
  -webkit-backdrop-filter: blur(16px) saturate(120%);
  border: 1px solid rgba(255, 179, 105, 0.2);
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4);
}

:global([data-theme="dark"]) .profile-banner:hover {
  background: linear-gradient(135deg, 
    rgba(46, 40, 34, 0.95), 
    rgba(56, 50, 44, 0.95));
  box-shadow: 
    0 12px 32px rgba(255, 179, 105, 0.15),
    0 0 0 1px rgba(255, 179, 105, 0.25);
  border-color: rgba(255, 179, 105, 0.4);
}

:global([data-theme="dark"]) .profile-banner__name {
  background: linear-gradient(135deg, #ffb369, #ffb3a7);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  text-shadow: 0 2px 4px rgba(0,0,0,0.3);
}

:global([data-theme="dark"]) .profile-banner__title {
  color: rgba(255, 255, 255, 0.9);
}

:global([data-theme="dark"]) .profile-banner__bio {
  color: rgba(255, 255, 255, 0.7);
}

:global([data-theme="dark"]) .profile-banner__contact-btn {
  color: var(--color-text-secondary) !important;
}

:global([data-theme="dark"]) .profile-banner__contact-btn:hover {
  background: rgba(255, 179, 105, 0.15) !important;
  color: var(--color-primary) !important;
  box-shadow: 0 4px 12px rgba(255, 179, 105, 0.2);
}

/* 响应式 */
@media (max-width: 960px) {
  .profile-banner {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--spacing-lg);
    padding: var(--spacing-lg) var(--spacing-xl);
  }

  .profile-banner__left {
    width: 100%;
  }

  .profile-banner__right {
    width: 100%;
  }

  .profile-banner__contacts {
    justify-content: flex-start;
  }
}

@media (max-width: 768px) {
  .profile-banner {
    padding: var(--spacing-lg);
  }

  .profile-banner__left {
    flex-direction: column;
    align-items: center;
    text-align: center;
  }

  .profile-banner__info {
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .profile-banner__contacts {
    justify-content: center;
  }

  .profile-banner__contact-btn {
    min-height: 44px;
  }

  .profile-banner__bio {
    text-align: center;
  }
}
</style>
