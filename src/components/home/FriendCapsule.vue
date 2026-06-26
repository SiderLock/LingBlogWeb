<script setup lang="ts">
import { useSpotlight } from '../../composables/useSpotlight';

interface Props {
  name: string;
  url: string;
  description?: string;
  avatar?: string;
}

const props = defineProps<Props>();

const { mouseX, mouseY, isHovering, onMouseMove, onMouseEnter, onMouseLeave } = useSpotlight();

function getInitial(name: string): string {
  return name.trim().slice(0, 1).toUpperCase() || 'F';
}

function handleClick() {
  window.open(props.url, '_blank', 'noopener,noreferrer');
}

function handleMouseMove(e: MouseEvent) {
  const el = e.currentTarget as HTMLElement;
  onMouseMove(e, el);
  el.style.setProperty('--mouse-x', mouseX.value);
  el.style.setProperty('--mouse-y', mouseY.value);
  el.style.setProperty('--spotlight-opacity', isHovering.value ? '1' : '0');
}
</script>

<template>
  <button class="capsule spotlight-card" type="button" @click="handleClick" @mousemove="handleMouseMove" @mouseenter="onMouseEnter" @mouseleave="onMouseLeave">
    <!-- 双环引力头像 -->
    <div class="capsule__avatar-ring">
      <div class="capsule__avatar">
        <img v-if="avatar" :src="avatar" :alt="name" />
        <span v-else class="capsule__avatar-fallback">{{ getInitial(name) }}</span>
      </div>
    </div>

    <!-- 信息中枢 -->
    <div class="capsule__info">
      <strong class="capsule__name">{{ name }}</strong>
      <span class="capsule__desc">{{ description ?? url }}</span>
    </div>

    <!-- 隐藏的跃迁向量 -->
    <span class="capsule__arrow" aria-hidden="true">↗</span>
  </button>
</template>

<style scoped>
.capsule {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  border: none;
  cursor: pointer;
  position: relative;
  overflow: hidden;

  /* 光学玻璃底座 */
  background: rgba(255, 255, 255, 0.02);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 999px;

  /* 果冻悬浮 */
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
  transform: translateY(0) scale(1);
}

/* 果冻级空间悬浮 */
.capsule:hover {
  transform: translateY(-4px) scale(1.02);
  border-color: rgba(255, 180, 50, 0.5);
  box-shadow: 0 8px 24px rgba(255, 180, 50, 0.15);
}

/* 双环引力头像 */
.capsule__avatar-ring {
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  padding: 2px;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.15), rgba(255, 255, 255, 0.05));
  display: flex;
  align-items: center;
  justify-content: center;
}

.capsule__avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.08);
}

.capsule__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.capsule__avatar-fallback {
  font-size: 16px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.8);
}

/* 信息中枢 */
.capsule__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.capsule__name {
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.95);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin: 0;
}

.capsule__desc {
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.4);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 隐藏的跃迁向量 */
.capsule__arrow {
  flex-shrink: 0;
  font-size: 14px;
  color: rgba(255, 180, 50, 0);
  transform: translate(-4px, 4px);
  transition: all 0.3s var(--ease-jelly);
}

/* 箭头突进 */
.capsule:hover .capsule__arrow {
  color: rgba(255, 180, 50, 0.9);
  transform: translate(0, 0);
  text-shadow: 0 0 8px rgba(255, 180, 50, 0.5);
}
</style>
