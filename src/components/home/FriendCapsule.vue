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

const { onMouseMove, onMouseEnter, onMouseLeave } = useSpotlight();

function getInitial(name: string): string {
  return name.trim().slice(0, 1).toUpperCase() || 'F';
}
</script>

<template>
  <a v-if="safeHref" class="capsule spotlight-card" data-cursor-label="访问" :href="safeHref" v-bind="getExternalLinkAttrs(safeHref)" :aria-label="`访问 ${name}`" @mousemove="(e) => onMouseMove(e, e.currentTarget as HTMLElement)" @mouseenter="onMouseEnter" @mouseleave="onMouseLeave">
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
  cursor: pointer;
  position: relative;
  overflow: hidden;

  /* 轨内单块胶囊：近不透明实底（卡下水印成空档）+ 棱光描边 */
  border: 1px solid transparent;
  border-radius: 999px;
  background:
    var(--surface-card-face) padding-box,
    linear-gradient(var(--home-liquid-base, #f7f9fc), var(--home-liquid-base, #f7f9fc)) padding-box,
    var(--home-liquid-rim, var(--border-glass)) border-box;
  /* 近不透明实底已足够托住文字；胶囊最多同时铺 60 张，
     常驻 blur 会让桌面 paint 成本陡增。模糊只在悬停时轻开。 */
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  box-shadow: var(--home-liquid-shadow, var(--shadow-glass));

  /* 果冻悬浮 */
  transition:
    transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1),
    scale var(--press-out) var(--ease-spring),
    box-shadow 0.3s ease,
    backdrop-filter 0.3s ease;
  transform: translateY(0) scale(1);
  color: inherit;
  text-decoration: none;
}

/* 沿边折射细环 */
.capsule::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1.5px;
  pointer-events: none;
  background: linear-gradient(
    162deg,
    rgba(255, 255, 255, 0.55) 0%,
    rgba(255, 255, 255, 0.06) 30%,
    transparent 48%,
    rgba(255, 255, 255, 0.32) 100%
  );
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  mask-composite: exclude;
  opacity: 0.9;
}

/* 果冻级空间悬浮 */
.capsule:hover {
  transform: translateY(-4px) scale(1.02);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.85),
    inset 0 -2px 0 rgba(31, 42, 56, 0.06),
    var(--shadow-glass);
}

.capsule:active {
  scale: var(--press-sink-soft);
  transition-duration: var(--press-in);
  transition-timing-function: var(--ease-standard);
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
  object-position: center 28%;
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
