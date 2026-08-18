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
          <span class="friend-section__eyebrow">network</span>
          <h2>{{ props.copy.title }}</h2>
          <p>{{ props.copy.intro }}</p>
        </div>
        <span class="friend-section__node" aria-hidden="true"><i></i><i></i><i></i></span>
      </div>

      <!-- 胶囊矩阵 -->
      <div v-if="friendSpotlight.length > 0" class="friend-matrix friend-network" aria-label="友链关系网络">
        <div class="friend-network__terminal" aria-hidden="true">
          <span>&gt; cd ~/friends_network</span>
          <span>{{ String(friendSpotlight.length).padStart(2, '0') }} NODE<span v-if="friendSpotlight.length !== 1">S</span> ONLINE</span>
        </div>
        <div class="friend-grid">
          <FriendCapsule
            v-for="friend in friendSpotlight"
            :key="friend.id"
            class="friend-grid__item"
            :name="friend.name"
            :url="friend.url"
            :description="friend.description"
            :avatar="friend.avatar"
          />
        </div>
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
  color: color-mix(in srgb, var(--accent) 60%, transparent);
}

.terminal-text {
  color: var(--text-muted);
}

.terminal-cursor {
  animation: cursor-blink 1s step-end infinite;
  color: color-mix(in srgb, var(--accent) 70%, transparent);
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
.friend-section__heading p { margin: 0; color: var(--text-muted); font-size: .9rem; }
.friend-section__eyebrow { color: var(--color-primary); font: 600 .74rem/1.2 var(--font-family-mono); letter-spacing: .14em; text-transform: uppercase; }
.friend-section__node { position: relative; display: block; width: 88px; height: 48px; flex: 0 0 auto; opacity: .68; }
.friend-section__node::before, .friend-section__node::after { content: ''; position: absolute; left: 12px; right: 8px; top: 24px; border-top: 1px solid color-mix(in srgb, var(--color-primary) 52%, transparent); transform: rotate(-16deg); transform-origin: left; }
.friend-section__node::after { transform: rotate(17deg); }
.friend-section__node i { position: absolute; width: 9px; height: 9px; border: 1px solid var(--color-primary); border-radius: 50%; background: var(--bg-primary); }
.friend-section__node i:nth-child(1) { left: 0; top: 20px; }.friend-section__node i:nth-child(2) { right: 0; top: 4px; }.friend-section__node i:nth-child(3) { right: 0; bottom: 2px; }
.friend-matrix { gap: 10px; padding-top: 18px; }
.friend-matrix.friend-network {
  position: relative;
  display: block;
  min-height: clamp(220px, 30dvh, 340px);
  padding: 22px;
  border: 1px solid var(--home-liquid-border, var(--border-glass));
  border-radius: 20px;
  background:
    radial-gradient(circle at 72% 42%, color-mix(in srgb, var(--color-mint) 14%, transparent), transparent 34%),
    color-mix(in srgb, var(--public-surface) 52%, transparent);
  box-shadow: inset 0 1px 0 var(--surface-card-highlight);
}
.friend-matrix.friend-network::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image: radial-gradient(circle, color-mix(in srgb, var(--color-mint) 22%, transparent) 1px, transparent 1px);
  background-size: 28px 28px;
  mask-image: radial-gradient(circle at center, black, transparent 78%);
  opacity: .45;
}
.friend-network__terminal {
  position: relative;
  z-index: 2;
  display: flex;
  justify-content: space-between;
  gap: 18px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--home-liquid-border, var(--border-glass));
  color: var(--text-muted);
  font: 600 .8rem/1.2 var(--font-family-mono);
  letter-spacing: .08em;
}
.friend-network__terminal span:last-child { color: var(--color-mint); }
.friend-grid {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-top: 20px;
}
.friend-grid :deep(.capsule) {
  width: 100%;
  min-height: 110px;
  padding: 16px;
  border: 1px solid var(--home-liquid-border, var(--border-glass));
  border-radius: 16px;
  background: color-mix(in srgb, var(--public-surface) 82%, transparent);
  box-shadow: inset 0 1px 0 var(--surface-card-highlight), 0 12px 28px rgba(54, 39, 28, .08);
}
.friend-grid :deep(.capsule:hover) { transform: translateY(-4px) scale(1.01); }
.friend-grid :deep(.capsule__avatar-ring) { width: 48px; height: 48px; }
.friend-grid :deep(.capsule__avatar) { width: 44px; height: 44px; }
.friend-grid :deep(.capsule__desc) {
  white-space: normal;
  overflow: visible;
  text-overflow: clip;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
@media (max-width: 768px) {
  .friend-section__heading { align-items: flex-start; }
  .friend-section__node { transform: scale(.78); transform-origin: top right; }
  .friend-matrix { padding-top: 14px; }
  .friend-matrix.friend-network {
    min-height: 0;
    margin-inline: 0;
    padding: 16px 14px;
    overflow: visible;
    border-radius: 18px;
  }
  .friend-network__terminal { display: none; }
  .friend-grid {
    grid-template-columns: 1fr;
    gap: 10px;
    margin-top: 14px;
  }
  .friend-grid :deep(.capsule) {
    min-height: 76px;
    padding: 12px 14px;
  }
}

@media (min-width: 769px) {
  .friend-matrix.friend-network {
    min-height: clamp(280px, 40dvh, 460px);
  }
}
</style>
