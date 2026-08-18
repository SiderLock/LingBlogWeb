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

function networkAnchor(index: number, total: number) {
  if (total === 1) return { x: 76, y: 50 };
  const angle = (-90 + (360 * index) / Math.max(total, 1)) * (Math.PI / 180);
  return {
    x: 50 + Math.cos(angle) * 37,
    y: 50 + Math.sin(angle) * 37,
  };
}

function networkNodeStyle(index: number, total: number) {
  const anchor = networkAnchor(index, total);
  return { '--node-x': `${anchor.x}%`, '--node-y': `${anchor.y}%` };
}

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
          <span class="friend-section__eyebrow">network / 04</span>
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
        <svg class="friend-network__lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line
            v-for="(friend, index) in friendSpotlight"
            :key="`line-${friend.id}`"
            x1="50"
            y1="50"
            :x2="networkAnchor(index, friendSpotlight.length).x"
            :y2="networkAnchor(index, friendSpotlight.length).y"
          />
        </svg>
        <span class="friend-network__hub" aria-hidden="true">ME</span>
        <FriendCapsule
          v-for="(friend, index) in friendSpotlight"
          :key="friend.id"
          class="friend-network__node"
          :style="networkNodeStyle(index, friendSpotlight.length)"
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
.friend-matrix.friend-network { position: relative; display: block; min-height: clamp(280px, 38vh, 390px); padding: 24px 0 0; }
.friend-matrix.friend-network {
  min-height: clamp(330px, 43vh, 420px);
  overflow: hidden;
  padding: 23px;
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
  mask-image: radial-gradient(circle at 68% 50%, black, transparent 78%);
  opacity: .5;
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
  font: 600 .74rem/1.2 var(--font-family-mono);
  letter-spacing: .08em;
}
.friend-network__terminal span:last-child { color: var(--color-mint); }
.friend-network__lines { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.friend-network__lines line { stroke: color-mix(in srgb, var(--color-primary) 34%, transparent); stroke-width: .35; stroke-dasharray: 1.4 1.6; vector-effect: non-scaling-stroke; }
.friend-network__hub { position: absolute; left: 50%; top: 50%; display: grid; place-items: center; width: 62px; height: 62px; border: 1px solid color-mix(in srgb, var(--color-primary) 48%, transparent); border-radius: 50%; background: color-mix(in srgb, var(--bg-glass-strong) 82%, transparent); color: var(--color-primary); font: 600 .72rem/1 var(--font-family-mono); letter-spacing: .12em; transform: translate(-50%, -50%); box-shadow: 0 0 0 8px color-mix(in srgb, var(--color-primary) 6%, transparent); }
.friend-network :deep(.friend-network__node) { position: absolute; left: var(--node-x); top: var(--node-y); width: min(210px, 29%); min-width: 150px; transform: translate(-50%, -50%); }
.friend-network :deep(.friend-network__node) {
  z-index: 3;
  width: min(250px, 32%);
  min-width: 190px;
}
.friend-network :deep(.capsule) {
  min-height: 96px;
  padding: 14px 16px;
  border: 1px solid var(--home-liquid-border, var(--border-glass));
  border-radius: 15px;
  background: color-mix(in srgb, var(--public-surface) 82%, transparent);
  box-shadow: inset 0 1px 0 var(--surface-card-highlight), 0 12px 28px rgba(54, 39, 28, .08);
}
.friend-network :deep(.friend-network__node:hover) { transform: translate(-50%, -54%) scale(1.02); }
@media (max-width: 768px) {
  .friend-section__heading { align-items: flex-start; }
  .friend-section__node { transform: scale(.78); transform-origin: top right; }
  .friend-matrix { padding-top: 14px; }
  .friend-matrix.friend-network {
    display: flex;
    min-height: 0;
    margin-inline: -8px;
    padding: 14px 8px 10px;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    overflow-x: auto;
    overscroll-behavior-inline: contain;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
  }
  .friend-matrix.friend-network::-webkit-scrollbar { display: none; }
  .friend-network__lines, .friend-network__hub { display: none; }
  .friend-network__terminal { display: none; }
  .friend-network :deep(.friend-network__node) {
    position: relative;
    inset: auto;
    flex: 0 0 min(82vw, 260px);
    width: min(82vw, 260px);
    min-width: min(82vw, 260px);
    transform: none;
    scroll-snap-align: start;
  }
  .friend-network :deep(.friend-network__node:hover) { transform: translateY(-2px); }
}

@media (min-width: 769px) {
  .friend-matrix.friend-network {
    min-height: clamp(420px, 58dvh, 620px);
  }

  .friend-network :deep(.friend-network__node) {
    width: min(320px, 32%);
    min-width: 220px;
  }
}
</style>
