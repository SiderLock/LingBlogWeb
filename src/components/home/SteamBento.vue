<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import AppIcon from '../common/AppIcon.vue';

type SteamStatus = 'playing' | 'online' | 'offline';

interface GameInfo {
  name: string;
  playtime: number;
  capsuleUrl: string;
}

interface SteamApiResponse {
  status: SteamStatus;
  gameInfo: GameInfo | null;
  lastSeen: string | null;
}

const status = ref<SteamStatus>('offline');
const gameInfo = ref<GameInfo | null>(null);
const lastSeen = ref<string>('');
let pollTimer: number | null = null;

async function fetchSteamStatus() {
  try {
    const res = await fetch('/api/steam-status');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: SteamApiResponse = await res.json();
    status.value = data.status;
    gameInfo.value = data.gameInfo;
    lastSeen.value = data.lastSeen ?? '';
  } catch {
    status.value = 'offline';
    gameInfo.value = null;
  }
}

onMounted(() => {
  fetchSteamStatus();
  pollTimer = window.setInterval(fetchSteamStatus, 60000);
});

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer);
});

const bentoBgStyle = computed(() => {
  if (status.value === 'playing' && gameInfo.value?.capsuleUrl) {
    return {
      backgroundImage: `url(${gameInfo.value.capsuleUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    };
  }
  return {};
});
</script>

<template>
  <div class="steam-bento-card" :class="`is-${status}`">
    
    <div v-if="status === 'playing'" class="bento-dynamic-bg" :style="bentoBgStyle"></div>
    <div class="bento-glass-overlay"></div>

    <div class="bento-content">
      <div class="bento-header">
        <div class="header-left">
          <AppIcon name="gamepad-2" :size="18" class="steam-icon" />
          <span class="status-text">
            {{ status === 'playing' ? 'In-Game' : status === 'online' ? 'Online' : 'Offline' }}
          </span>
        </div>
        <div class="live-indicator"></div>
      </div>

      <div class="bento-body">
        
        <template v-if="status === 'playing' && gameInfo">
          <div class="game-info">
            <h4 class="game-name">{{ gameInfo.name }}</h4>
            <span class="game-meta">Playing now · {{ gameInfo.playtime }} hrs</span>
          </div>
          <div class="audio-bars">
            <div class="bar"></div><div class="bar"></div><div class="bar"></div><div class="bar"></div>
          </div>
        </template>

        <template v-else-if="status === 'online' && gameInfo">
          <div class="game-info">
            <span class="game-meta-label">Recently Played</span>
            <h4 class="game-name">{{ gameInfo.name }}</h4>
          </div>
        </template>

        <template v-else>
          <div class="offline-info">
            <span class="sleep-kaomoji">( -_ - ) . z Z</span>
            <span class="last-seen">Last seen: {{ lastSeen }}</span>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* === 基础毛玻璃卡片 === */
.steam-bento-card {
  position: relative;
  width: 280px;
  height: 110px;
  border-radius: 20px;
  background: rgba(20, 20, 25, 0.4);
  border: 1px solid rgba(255, 255, 255, 0.08);
  overflow: hidden;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
  transition: all 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
  cursor: default;
}
.steam-bento-card:hover {
  transform: translateY(-4px) scale(1.02);
  border-color: rgba(255, 255, 255, 0.15);
}

/* === 动态背景遮罩 === */
.bento-dynamic-bg {
  position: absolute;
  inset: -10px; /* 稍微放大避免模糊边缘漏黑 */
  filter: blur(20px) saturate(150%);
  opacity: 0.6;
  z-index: 0;
  transition: opacity 0.8s ease;
}
.bento-glass-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(10, 10, 15, 0.6), rgba(10, 10, 15, 0.9));
  z-index: 1;
}

.bento-content {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 100%;
  padding: 14px 18px;
}

/* === 头部状态栏 === */
.bento-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}
.steam-icon {
  color: rgba(255, 255, 255, 0.8);
}
.status-text {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: uppercase;
}

/* 状态灯色彩绑定 */
.live-indicator {
  width: 8px; height: 8px; border-radius: 50%;
  transition: all 0.4s ease;
}
.is-playing .live-indicator { background: #5cff5c; box-shadow: 0 0 10px #5cff5c; animation: pulse-green 2s infinite; }
.is-playing .status-text { color: #5cff5c; }

.is-online .live-indicator { background: #00aeff; box-shadow: 0 0 10px #00aeff; animation: pulse-blue 3s infinite; }
.is-online .status-text { color: #00aeff; }

.is-offline .live-indicator { background: rgba(255,255,255,0.2); }
.is-offline .status-text { color: rgba(255,255,255,0.4); }

@keyframes pulse-green {
  0%, 100% { transform: scale(0.9); opacity: 0.8; }
  50% { transform: scale(1.1); opacity: 1; box-shadow: 0 0 15px #5cff5c; }
}
@keyframes pulse-blue {
  0%, 100% { transform: scale(0.9); opacity: 0.6; }
  50% { transform: scale(1.1); opacity: 1; box-shadow: 0 0 12px #00aeff; }
}

/* === 主体信息区 === */
.bento-body {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
}
.game-info {
  display: flex;
  flex-direction: column;
}
.game-name {
  margin: 0 0 4px;
  font-size: 1.05rem;
  font-weight: 800;
  color: #fff;
  letter-spacing: -0.2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 180px;
}
.game-meta { font-size: 0.75rem; color: rgba(255, 255, 255, 0.7); }
.game-meta-label { font-size: 0.7rem; color: rgba(255, 255, 255, 0.5); margin-bottom: 2px; text-transform: uppercase; }

/* 正在游玩的频谱动效 */
.audio-bars { display: flex; gap: 3px; align-items: flex-end; height: 16px; margin-bottom: 2px; }
.bar { width: 3px; background: #5cff5c; border-radius: 2px; animation: bounce 1s infinite alternate; }
.bar:nth-child(1) { height: 60%; animation-delay: 0.1s; }
.bar:nth-child(2) { height: 100%; animation-delay: 0.3s; }
.bar:nth-child(3) { height: 40%; animation-delay: 0.2s; }
.bar:nth-child(4) { height: 80%; animation-delay: 0.4s; }
@keyframes bounce { to { height: 20%; } }

/* 离线状态 */
.offline-info { display: flex; flex-direction: column; gap: 4px; }
.sleep-kaomoji { font-family: monospace; color: rgba(255,255,255,0.6); font-size: 0.9rem; }
.last-seen { font-size: 0.75rem; color: rgba(255,255,255,0.3); font-family: 'JetBrains Mono', monospace; }

/* 移动端响应式 */
@media (max-width: 768px) {
  .steam-bento-card {
    width: 100%;
    max-width: 320px;
    height: 100px;
  }
  
  .game-name {
    max-width: 150px;
    font-size: 0.95rem;
  }
}
</style>
