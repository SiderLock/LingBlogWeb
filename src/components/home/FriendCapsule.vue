<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useSpotlight } from '../../composables/useSpotlight';
import { getExternalLinkAttrs, normalizeContactLink } from '../../utils/contactLinks';

interface Props {
  name: string;
  url: string;
  description?: string;
  avatar?: string;
}

const props = defineProps<Props>();
const safeHref = computed(() => normalizeContactLink({ label: props.name, icon: 'external-link', url: props.url })?.url ?? '');
const avatarLoaded = ref(false);
const avatarFailed = ref(false);

watch(() => props.avatar, () => {
  avatarLoaded.value = false;
  avatarFailed.value = false;
});

const { mouseX, mouseY, isHovering, onMouseMove, onMouseEnter, onMouseLeave } = useSpotlight();

function getInitial(name: string): string {
  return name.trim().slice(0, 1).toUpperCase() || 'F';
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
  <a v-if="safeHref" class="capsule spotlight-card" data-cursor-label="访问" :href="safeHref" v-bind="getExternalLinkAttrs(safeHref)" :aria-label="`访问 ${name}`" @mousemove="handleMouseMove" @mouseenter="onMouseEnter" @mouseleave="onMouseLeave">
    <!-- 双环引力头像 -->
    <div class="capsule__avatar-ring">
      <div class="capsule__avatar">
        <span class="capsule__avatar-fallback">{{ getInitial(name) }}</span>
        <img
          v-if="avatar && !avatarFailed"
          :src="avatar"
          :alt="name"
          width="40"
          height="40"
          loading="eager"
          decoding="async"
          fetchpriority="low"
          referrerpolicy="no-referrer"
          :class="{ 'is-loaded': avatarLoaded }"
          @load="avatarLoaded = true"
          @error="avatarFailed = true"
        />
      </div>
    </div>

    <!-- 信息中枢 -->
    <div class="capsule__info">
      <strong class="capsule__name">{{ name }}</strong>
      <span class="capsule__desc">{{ description ?? url }}</span>
    </div>

    <!-- 隐藏的跃迁向量 -->
    <span class="capsule__arrow" aria-hidden="true">↗</span>
  </a>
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
  background: var(--bg-glass);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  border: 1px solid var(--border-glass);
  border-radius: 999px;

  /* 果冻悬浮 */
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
  transform: translateY(0) scale(1);
  color: inherit;
  text-decoration: none;
}

/* 果冻级空间悬浮 */
.capsule:hover {
  transform: translateY(-4px) scale(1.02);
  border-color: var(--border-glass-hover);
  box-shadow: var(--shadow-glass);
}

.capsule:focus-visible {
  outline: 2px solid var(--public-focus-ring, var(--color-primary));
  outline-offset: 3px;
  border-color: var(--public-border-hover, var(--border-glass-hover));
}

/* 双环引力头像 */
.capsule__avatar-ring {
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  padding: 2px;
  background: linear-gradient(135deg, var(--border-glass), var(--bg-glass));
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
  background: var(--bg-glass);
  position: relative;
}

.capsule__avatar img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  transition: opacity 0.28s ease;
}

.capsule__avatar img.is-loaded {
  opacity: 1;
}

.capsule__avatar-fallback {
  font-size: 16px;
  font-weight: 700;
  color: var(--text-main);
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
  font-size: 15px;
  font-weight: 600;
  color: var(--text-main);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin: 0;
}

.capsule__desc {
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 12.5px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 隐藏的跃迁向量 */
.capsule__arrow {
  flex-shrink: 0;
  font-size: 14px;
  color: color-mix(in srgb, var(--accent) 0%, transparent);
  transform: translate(-4px, 4px);
  transition: all 0.3s var(--ease-jelly);
}

/* 箭头突进 */
.capsule:hover .capsule__arrow {
  color: color-mix(in srgb, var(--accent) 90%, transparent);
  transform: translate(0, 0);
  text-shadow: 0 0 8px var(--accent-glow);
}

@media (max-width: 768px) {
  .capsule {
    min-height: 56px;
    padding: 8px 14px;
    scroll-snap-align: start;
  }

  .capsule:hover {
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .capsule,
  .capsule__avatar img,
  .capsule__arrow {
    transition: none;
  }
}
</style>
