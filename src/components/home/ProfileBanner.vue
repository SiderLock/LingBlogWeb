<script setup lang="ts">
import type { ProfileInfo } from '../../types/models';
import { ref } from 'vue';

interface Props {
  profile: ProfileInfo | null;
}

const props = defineProps<Props>();
const currentTagIndex = ref(-1);
</script>

<template>
  <div class="profile-card" v-if="props.profile">
    <!-- Mac 终端头部 -->
    <div class="profile-card__header">
      <div class="terminal-dots">
        <span class="dot dot--red"></span>
        <span class="dot dot--yellow"></span>
        <span class="dot dot--green"></span>
      </div>
      <span class="terminal-title">About — {{ props.profile.username?.toUpperCase() || 'PROFILE' }}</span>
    </div>

    <!-- 个人信息区 -->
    <div class="profile-card__body">
      <!-- 头像 -->
      <div class="profile-card__avatar">
        <div class="profile-card__avatar-ring">
          <div class="profile-card__avatar-inner">
            <img v-if="props.profile.avatar" :src="props.profile.avatar" :alt="props.profile.displayName" />
            <span v-else class="profile-card__avatar-fallback">{{ props.profile.displayName?.charAt(0) }}</span>
          </div>
        </div>
      </div>

      <!-- 名称信息 -->
      <div class="profile-card__name-section">
        <h2 class="profile-card__username">{{ props.profile.displayName }}</h2>
        <p class="profile-card__displayname">{{ props.profile.title }}</p>
        <p v-if="props.profile.email" class="profile-card__email">{{ props.profile.email }}</p>
      </div>

      <!-- 标签卡片网格 -->
      <div v-if="props.profile.tags && props.profile.tags.length > 0" class="profile-card__tags">
        <div
          v-for="(tag, index) in props.profile.tags"
          :key="index"
          class="tag-card"
          :class="{ 'tag-card--active': currentTagIndex === index }"
          @mouseenter="currentTagIndex = index"
          @mouseleave="currentTagIndex = -1"
        >
          <span class="tag-card__number">{{ index + 1 }}</span>
          <div class="tag-card__info">
            <span class="tag-card__title">{{ tag.title }}</span>
            <span class="tag-card__subtitle">{{ tag.subtitle }}</span>
          </div>
        </div>
      </div>

      <!-- 生物/简介 -->
      <div class="profile-card__bio">
        <p>{{ props.profile.bio }}</p>
      </div>

      <!-- 技术栈标签 -->
      <div v-if="props.profile.techStack && props.profile.techStack.length > 0" class="profile-card__tech">
        <span class="profile-card__tech-label">技术栈</span>
        <div class="profile-card__tech-tags">
          <span v-for="tech in props.profile.techStack" :key="tech" class="tech-tag">
            {{ tech }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.profile-card {
  /* 毛玻璃底座 */
  background: rgba(255, 255, 255, 0.02);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 24px;
  overflow: hidden;
  transition: all 0.3s var(--ease-jelly);
}

.profile-card:hover {
  border-color: rgba(255, 180, 50, 0.3);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
}

/* Mac 终端头部 */
.profile-card__header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.terminal-dots {
  display: flex;
  gap: 6px;
}

.dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}

.dot--red { background: #ff5f57; }
.dot--yellow { background: #febc2e; }
.dot--green { background: #28c840; }

.terminal-title {
  font-family: 'JetBrains Mono', monospace;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.5);
}

/* 身体区 */
.profile-card__body {
  padding: 24px;
}

/* 头像 */
.profile-card__avatar {
  display: flex;
  justify-content: flex-start;
  margin-bottom: 16px;
}

.profile-card__avatar-ring {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  padding: 3px;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.15), rgba(255, 255, 255, 0.05));
  display: flex;
  align-items: center;
  justify-content: center;
}

.profile-card__avatar-inner {
  width: 74px;
  height: 74px;
  border-radius: 50%;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.08);
}

.profile-card__avatar-inner img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.profile-card__avatar-fallback {
  font-size: 28px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.8);
}

/* 名称信息 */
.profile-card__name-section {
  margin-bottom: 24px;
}

.profile-card__username {
  font-size: 20px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.95);
  margin: 0 0 4px;
}

.profile-card__displayname {
  font-size: 13px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.4);
  text-transform: uppercase;
  letter-spacing: 0.1em;
  margin: 0 0 8px;
}

.profile-card__email {
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.5);
  margin: 0;
}

/* 标签卡片网格 */
.profile-card__tags {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 12px;
  margin-bottom: 24px;
}

.tag-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.3s var(--ease-jelly);
}

.tag-card:hover {
  background: rgba(255, 180, 50, 0.08);
  border-color: rgba(255, 180, 50, 0.2);
  transform: translateY(-2px);
}

.tag-card--active {
  background: rgba(255, 180, 50, 0.08);
  border-color: rgba(255, 180, 50, 0.2);
}

.tag-card__number {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.06);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.7);
  flex-shrink: 0;
}

.tag-card--active .tag-card__number {
  background: rgba(255, 180, 50, 0.15);
  color: rgba(255, 180, 50, 0.9);
}

.tag-card__info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.tag-card__title {
  font-size: 13px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tag-card__subtitle {
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.4);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 生物/简介 */
.profile-card__bio {
  margin-bottom: 24px;
  padding: 16px 20px;
  border-left: 3px solid rgba(255, 180, 50, 0.3);
  background: rgba(255, 255, 255, 0.02);
  border-radius: 0 8px 8px 0;
}

.profile-card__bio p {
  font-style: italic;
  font-size: 14px;
  line-height: 1.6;
  color: rgba(255, 255, 255, 0.7);
  margin: 0;
}

/* 技术栈标签 */
.profile-card__tech {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.profile-card__tech-label {
  font-size: 13px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.5);
}

.profile-card__tech-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tech-tag {
  display: inline-block;
  padding: 4px 12px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.6);
  transition: all 0.2s var(--ease-jelly);
}

.tech-tag:hover {
  background: rgba(255, 180, 50, 0.1);
  border-color: rgba(255, 180, 50, 0.2);
  color: rgba(255, 180, 50, 0.9);
}

/* 深色模式 */
:global([data-theme="dark"]) .profile-card {
  background: rgba(255, 255, 255, 0.03);
  border-color: rgba(255, 255, 255, 0.08);
}

:global([data-theme="dark"]) .tag-card {
  background: rgba(255, 255, 255, 0.03);
  border-color: rgba(255, 255, 255, 0.08);
}

:global([data-theme="dark"]) .tech-tag {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.1);
}
</style>
