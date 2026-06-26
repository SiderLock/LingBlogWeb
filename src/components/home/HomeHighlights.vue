<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import FriendCapsule from './FriendCapsule.vue';
import type { ProfileInfo } from '../../types/models';

interface Props {
  profile: ProfileInfo | null;
}

const props = defineProps<Props>();
const isMobile = ref(false);

const friendSpotlight = computed(() => {
  const limit = isMobile.value ? 3 : 6;
  return props.profile?.friendLinks?.slice(0, limit) ?? [];
});

onMounted(() => {
  isMobile.value = window.matchMedia('(max-width: 768px)').matches;
});
</script>

<template>
  <section class="highlights">
    <!-- 友链区域：终端式引导 + 微光胶囊矩阵 -->
    <article class="friend-section">
      <!-- 终端式引导标识 -->
      <div class="friend-section__terminal">
        <span class="terminal-prompt">></span>
        <span class="terminal-text">cd ~/friends_network</span>
        <span class="terminal-cursor">_</span>
      </div>

      <!-- 胶囊矩阵 -->
      <div v-if="friendSpotlight.length > 0" class="friend-matrix">
        <FriendCapsule
          v-for="friend in friendSpotlight"
          :key="friend.id"
          :name="friend.name"
          :url="friend.url"
          :description="friend.description"
          :avatar="friend.avatar"
        />
      </div>
      <p v-else class="friend-empty">
        在管理后台添加友链。
      </p>
    </article>
  </section>
</template>

<style scoped>
.highlights {
  display: grid;
  gap: var(--spacing-2xl);
  margin: var(--spacing-2xl) 0;
}

/* ===== 友链区域：终端式引导 + 微光胶囊矩阵 ===== */
.friend-section {
  padding: var(--spacing-lg);
  border-radius: var(--radius-lg);
}

.friend-section__terminal {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: var(--spacing-lg);
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.4);
}

.terminal-prompt {
  color: rgba(255, 180, 50, 0.6);
}

.terminal-text {
  color: rgba(255, 255, 255, 0.4);
}

.terminal-cursor {
  animation: cursor-blink 1s step-end infinite;
  color: rgba(255, 180, 50, 0.7);
}

@keyframes cursor-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

/* 胶囊矩阵：Flex Wrap 错落排布 */
.friend-matrix {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}

/* 聚光灯效应：悬浮时其他胶囊变暗 */
.friend-matrix:hover > :deep(.capsule:not(:hover)) {
  opacity: 0.3;
  filter: blur(1px);
  transform: scale(0.98);
}

.friend-empty {
  padding: 2rem 1rem;
  text-align: center;
  color: var(--color-text-secondary);
  font-size: 0.95rem;
}
</style>
