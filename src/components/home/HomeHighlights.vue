<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import FriendCapsule from './FriendCapsule.vue';
import type { ProfileInfo } from '../../types/models';
import type { ResolvedPageCopy } from '../../utils/pageCopy';

interface Props {
  profile: ProfileInfo | null;
  copy: ResolvedPageCopy['friends'];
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
    <!-- 友链区域：轻量关系网络 + 微光胶囊矩阵 -->
    <article class="friend-section">
      <div class="friend-section__heading">
        <div>
          <span class="friend-section__eyebrow">network / 03</span>
          <h2>{{ props.copy.title }}</h2>
          <p>{{ props.copy.intro }}</p>
        </div>
        <span class="friend-section__node" aria-hidden="true"><i></i><i></i><i></i></span>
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
        {{ props.copy.intro }}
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
  color: var(--text-muted);
}

.terminal-prompt {
  color: rgba(255, 180, 50, 0.6);
}

.terminal-text {
  color: var(--text-muted);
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

@media (max-width: 768px) {
  .highlights {
    gap: 0;
    margin: 12px 0;
  }

  .friend-section {
    padding: 10px 8px;
  }

  .friend-section__terminal {
    margin-bottom: 14px;
  }

  .friend-matrix {
    gap: 10px;
  }

  .friend-matrix :deep(.capsule) {
    width: 100%;
  }
}

.friend-section { padding: clamp(8px, 2vw, 20px) 0; }
.friend-section__heading { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; padding-bottom: 18px; border-bottom: 1px solid var(--home-liquid-border, var(--border-glass)); }
.friend-section__heading h2 { margin: 6px 0 4px; font: 700 clamp(1.7rem, 3vw, 2.6rem)/1.1 var(--font-family-display-serif); color: var(--text-main); }
.friend-section__heading p { margin: 0; color: var(--text-muted); font-size: .82rem; }
.friend-section__eyebrow { color: var(--color-primary); font: 600 .67rem/1.2 var(--font-family-mono); letter-spacing: .14em; text-transform: uppercase; }
.friend-section__node { position: relative; display: block; width: 88px; height: 48px; flex: 0 0 auto; opacity: .68; }
.friend-section__node::before, .friend-section__node::after { content: ''; position: absolute; left: 12px; right: 8px; top: 24px; border-top: 1px solid color-mix(in srgb, var(--color-primary) 52%, transparent); transform: rotate(-16deg); transform-origin: left; }
.friend-section__node::after { transform: rotate(17deg); }
.friend-section__node i { position: absolute; width: 9px; height: 9px; border: 1px solid var(--color-primary); border-radius: 50%; background: var(--bg-primary); }
.friend-section__node i:nth-child(1) { left: 0; top: 20px; }.friend-section__node i:nth-child(2) { right: 0; top: 4px; }.friend-section__node i:nth-child(3) { right: 0; bottom: 2px; }
.friend-matrix { gap: 10px; padding-top: 18px; }
@media (max-width: 768px) { .friend-section__heading { align-items: flex-start; }.friend-section__node { transform: scale(.78); transform-origin: top right; }.friend-matrix { padding-top: 14px; } }
</style>
