<script setup lang="ts">
import type { ProfileInfo } from '../../types/models';
import { useSpotlight } from '../../composables/useSpotlight';

interface Props {
  profile: ProfileInfo | null;
}

const props = defineProps<Props>();

const { mouseX, mouseY, isHovering, onMouseMove, onMouseEnter, onMouseLeave } = useSpotlight();

function handleTagSpotlight(e: MouseEvent) {
  const el = e.currentTarget as HTMLElement;
  onMouseMove(e, el);
  el.style.setProperty('--mouse-x', mouseX.value);
  el.style.setProperty('--mouse-y', mouseY.value);
  el.style.setProperty('--spotlight-opacity', isHovering.value ? '1' : '0');
}
</script>

<template>
  <div class="profile-panel" v-if="props.profile">

    <!-- 头像 -->
    <div class="profile-panel__avatar">
      <img v-if="props.profile.avatar" :src="props.profile.avatar" :alt="props.profile.displayName" />
      <span v-else class="avatar-fallback">{{ props.profile.displayName?.charAt(0) }}</span>
    </div>

    <!-- 名称信息 -->
    <div class="profile-panel__name">
      <h2 class="profile-panel__username">{{ props.profile.displayName }}</h2>
      <p class="profile-panel__title">{{ props.profile.title }}</p>
      <p v-if="props.profile.email" class="profile-panel__email">{{ props.profile.email }}</p>
    </div>

    <!-- 标签卡片网格 -->
    <div v-if="props.profile.tags && props.profile.tags.length > 0" class="profile-panel__tags">
      <div
        v-for="(tag, index) in props.profile.tags"
        :key="index"
        class="tag-card spotlight-card"
        @mousemove="handleTagSpotlight"
        @mouseenter="onMouseEnter"
        @mouseleave="onMouseLeave"
      >
        <span class="tag-card__number">{{ index + 1 }}</span>
        <div class="tag-card__info">
          <span class="tag-card__title">{{ tag.title }}</span>
          <span class="tag-card__subtitle">{{ tag.subtitle }}</span>
        </div>
      </div>
    </div>

    <!-- 个人简介 -->
    <div v-if="props.profile.bio" class="profile-panel__bio">
      <p>{{ props.profile.bio }}</p>
    </div>

    <!-- 技术栈 -->
    <div v-if="props.profile.techStack && props.profile.techStack.length > 0" class="profile-panel__tech">
      <span class="tech-label">技术栈</span>
      <div class="tech-tags">
        <span v-for="tech in props.profile.techStack" :key="tech" class="tech-tag">
          {{ tech }}
        </span>
      </div>
    </div>

  </div>
</template>

<style scoped>
.profile-panel {
  width: 100%;
  max-width: 960px;
  display: flex;
  flex-direction: column;
  gap: 28px;
}

/* 头像 */
.profile-panel__avatar {
  width: 96px;
  height: 96px;
  border-radius: 50%;
  overflow: hidden;
  flex-shrink: 0;
  border: 3px solid rgba(255, 255, 255, 0.1);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
}

.profile-panel__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.avatar-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background: rgba(255, 255, 255, 0.08);
  font-size: 32px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.8);
}

/* 名称信息 */
.profile-panel__name {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.profile-panel__username {
  font-size: 28px;
  font-weight: 800;
  color: #fff;
  margin: 0;
  line-height: 1.2;
}

.profile-panel__title {
  font-size: 14px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.4);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  margin: 0;
}

.profile-panel__email {
  font-family: 'JetBrains Mono', monospace;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.45);
  margin: 2px 0 0;
}

/* 标签卡片网格 */
.profile-panel__tags {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}

.tag-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 12px;
  transition: all 0.3s var(--ease-jelly);
  cursor: default;
}

.tag-card:hover {
  background: rgba(255, 180, 50, 0.06);
  border-color: rgba(255, 180, 50, 0.15);
  transform: translateY(-2px);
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
  font-weight: 700;
  color: rgba(255, 255, 255, 0.7);
  flex-shrink: 0;
  font-family: 'JetBrains Mono', monospace;
}

.tag-card:hover .tag-card__number {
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
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tag-card__subtitle {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.4);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 个人简介 */
.profile-panel__bio {
  padding: 16px 20px;
  border-left: 3px solid rgba(255, 180, 50, 0.35);
  background: rgba(255, 255, 255, 0.02);
  border-radius: 0 8px 8px 0;
}

.profile-panel__bio p {
  font-style: italic;
  font-size: 15px;
  line-height: 1.7;
  color: rgba(255, 255, 255, 0.65);
  margin: 0;
}

/* 技术栈 */
.profile-panel__tech {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.tech-label {
  font-size: 13px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.5);
}

.tech-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tech-tag {
  display: inline-block;
  padding: 5px 14px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.6);
  transition: all 0.2s var(--ease-jelly);
}

.tech-tag:hover {
  background: rgba(255, 180, 50, 0.1);
  border-color: rgba(255, 180, 50, 0.2);
  color: rgba(255, 180, 50, 0.9);
}

/* 移动端：标签网格改为 2 列 */
@media (max-width: 768px) {
  .profile-panel {
    max-width: 100%;
    gap: 20px;
  }

  .profile-panel__username {
    font-size: 24px;
  }

  .profile-panel__tags {
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
  }

  .tag-card {
    padding: 12px;
  }
}
</style>
