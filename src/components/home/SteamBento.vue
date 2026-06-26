<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import AppIcon from '../common/AppIcon.vue';
import { useSpotlight } from '../../composables/useSpotlight';

const { mouseX, mouseY, isHovering, onMouseMove, onMouseEnter, onMouseLeave } = useSpotlight();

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

function handleMouseMove(e: MouseEvent) {
  const el = e.currentTarget as HTMLElement;
  onMouseMove(e, el);
  el.style.setProperty('--mouse-x', mouseX.value);
  el.style.setProperty('--mouse-y', mouseY.value);
  el.style.setProperty('--spotlight-opacity', isHovering.value ? '1' : '0');
}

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

const statusLabel = computed(() => {
  if (status.value === 'playing') return 'In-Game';
  if (status.value === 'online') return 'Online';
  return 'Offline';
});
</script>

<template>
  <div 
    class="steam-bento-card spotlight-card" 
    :class="`is-${status}`"
    @mousemove="handleMouseMove"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >

    <!-- 游戏中：模糊封面背景 -->
    <div v-if="status === 'playing'" class="bento-dynamic-bg" :style="bentoBgStyle"></div>

    <!-- 玻璃遮罩层 -->
    <div class="bento-glass-overlay"></div>

    <!-- 游戏中：扫描线特效 -->
    <div v-if="status === 'playing'" class="bento-scanline"></div>

    <!-- 在线：涟漪光环 -->
    <div v-if="status === 'online'" class="bento-ripple"></div>
    <div v-if="status === 'online'" class="bento-ripple bento-ripple--2"></div>

    <!-- 底部渐变发光条 -->
    <div class="bento-glow-bar"></div>

    <div class="bento-content">
      <!-- 头部状态栏 -->
      <div class="bento-header">
        <div class="header-left">
          <AppIcon :name="status === 'playing' ? 'gamepad-2' : status === 'online' ? 'wifi' : 'moon'" :size="16" class="steam-icon" />
          <span class="status-text">{{ statusLabel }}</span>
        </div>
        <div class="live-indicator"></div>
      </div>

      <!-- 主体信息区 -->
      <div class="bento-body">

        <!-- 游戏中 -->
        <template v-if="status === 'playing' && gameInfo">
          <div class="game-info">
            <h4 class="game-name">{{ gameInfo.name }}</h4>
            <span class="game-meta">
              <span class="game-meta-dot"></span>
              Playing now · {{ gameInfo.playtime }} hrs
            </span>
          </div>
          <div class="audio-bars">
            <div class="bar" data-animate></div><div class="bar" data-animate></div><div class="bar" data-animate></div><div class="bar" data-animate></div><div class="bar" data-animate></div>
          </div>
        </template>

        <!-- 在线 -->
        <template v-else-if="status === 'online'">
          <div class="game-info">
            <span class="game-meta-label">Steam Status</span>
            <h4 class="game-name">在线中</h4>
            <span class="game-meta-sub">随时可以来找我玩</span>
          </div>
          <div class="online-pulse">
            <AppIcon name="activity" :size="16" class="online-icon" />
          </div>
        </template>

        <!-- 离线 -->
        <template v-else>
          <div class="offline-info">
            <span class="sleep-kaomoji">( -_ - ) . z Z</span>
            <span class="last-seen">{{ lastSeen ? `Last seen: ${lastSeen}` : '当前离线' }}</span>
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
  background: rgba(20, 20, 25, 0.45);
  border: 1px solid rgba(255, 255, 255, 0.08);
  overflow: hidden;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
  transition: all 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
  cursor: default;
}
.steam-bento-card:hover {
  transform: translateY(-4px) scale(1.02);
  border-color: rgba(255, 255, 255, 0.15);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.4);
}

/* === 动态背景遮罩 === */
.bento-dynamic-bg {
  position: absolute;
  inset: -10px;
  filter: blur(20px) saturate(160%);
  opacity: 0.55;
  z-index: 0;
  transition: opacity 0.8s ease;
}

/* 玻璃遮罩 */
.bento-glass-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(10, 10, 15, 0.65), rgba(10, 10, 15, 0.92));
  z-index: 1;
}

/* === 游戏中：扫描线 === */
.bento-scanline {
  position: absolute;
  inset: 0;
  z-index: 1;
  background: linear-gradient(
    180deg,
    transparent 0%,
    rgba(92, 255, 92, 0.04) 50%,
    transparent 100%
  );
  background-size: 100% 8px;
  animation: scanline-move 3s linear infinite;
  pointer-events: none;
}
@keyframes scanline-move {
  0% { background-position: 0 0; }
  100% { background-position: 0 8px; }
}

/* === 在线：涟漪光环 === */
.bento-ripple {
  position: absolute;
  top: 18px;
  right: 18px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 2px solid rgba(0, 174, 255, 0.5);
  z-index: 1;
  animation: ripple-expand 2.5s ease-out infinite;
  pointer-events: none;
}
.bento-ripple--2 {
  animation-delay: 1.25s;
}
@keyframes ripple-expand {
  0% { transform: scale(1); opacity: 0.8; }
  100% { transform: scale(4); opacity: 0; }
}

/* === 底部发光条 === */
.bento-glow-bar {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 2px;
  z-index: 3;
  transition: background 0.5s ease, opacity 0.5s ease;
}
.is-playing .bento-glow-bar {
  background: linear-gradient(90deg, transparent, #5cff5c, transparent);
  opacity: 0.7;
  animation: glow-bar-slide 2s ease-in-out infinite;
}
.is-online .bento-glow-bar {
  background: linear-gradient(90deg, transparent, #00aeff, transparent);
  opacity: 0.5;
  animation: glow-bar-slide 3s ease-in-out infinite;
}
.is-offline .bento-glow-bar {
  background: rgba(255, 255, 255, 0.1);
  opacity: 0.3;
}
@keyframes glow-bar-slide {
  0%, 100% { transform: translateX(-30%); }
  50% { transform: translateX(30%); }
}

/* === 状态边框发光 === */
.is-playing { box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3), 0 0 20px rgba(92, 255, 92, 0.08); }
.is-online { box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3), 0 0 20px rgba(0, 174, 255, 0.06); }

/* === 内容区 === */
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
  color: rgba(255, 255, 255, 0.7);
  transition: color 0.4s ease;
}
.is-playing .steam-icon { color: #5cff5c; }
.is-online .steam-icon { color: #00aeff; }

.status-text {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  transition: color 0.4s ease;
}

/* 状态灯 */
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
  50% { transform: scale(1.15); opacity: 1; box-shadow: 0 0 15px #5cff5c, 0 0 4px #5cff5c; }
}
@keyframes pulse-blue {
  0%, 100% { transform: scale(0.9); opacity: 0.6; }
  50% { transform: scale(1.15); opacity: 1; box-shadow: 0 0 12px #00aeff, 0 0 4px #00aeff; }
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
  gap: 2px;
}
.game-name {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 800;
  color: #fff;
  letter-spacing: -0.2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 180px;
}
.game-meta {
  font-size: 0.7rem;
  color: rgba(255, 255, 255, 0.6);
  display: flex;
  align-items: center;
  gap: 5px;
}
.game-meta-dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #5cff5c;
  animation: meta-dot-blink 1.5s ease-in-out infinite;
}
@keyframes meta-dot-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
}
.game-meta-label {
  font-size: 0.6rem;
  color: rgba(255, 255, 255, 0.4);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}
.game-meta-sub {
  font-size: 0.65rem;
  color: rgba(255, 255, 255, 0.35);
}

/* === 游戏中：音频频谱 === */
.audio-bars { display: flex; gap: 2px; align-items: flex-end; height: 18px; margin-bottom: 2px; }
.bar { width: 2.5px; background: #5cff5c; border-radius: 2px; animation: bar-bounce 0.9s infinite alternate; }
.bar:nth-child(1) { height: 40%; animation-delay: 0.0s; }
.bar:nth-child(2) { height: 80%; animation-delay: 0.15s; }
.bar:nth-child(3) { height: 60%; animation-delay: 0.3s; }
.bar:nth-child(4) { height: 100%; animation-delay: 0.1s; }
.bar:nth-child(5) { height: 50%; animation-delay: 0.25s; }
@keyframes bar-bounce { to { height: 15%; } }

/* === 在线：脉冲图标 === */
.online-pulse {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: rgba(0, 174, 255, 0.12);
  border: 1px solid rgba(0, 174, 255, 0.3);
  animation: online-glow 3s ease-in-out infinite;
}
.online-icon {
  color: #00aeff;
  transition: color 0.4s ease;
}
@keyframes online-glow {
  0%, 100% { box-shadow: 0 0 6px rgba(0, 174, 255, 0.2); }
  50% { box-shadow: 0 0 16px rgba(0, 174, 255, 0.4); }
}

/* === 离线状态 === */
.offline-info { display: flex; flex-direction: column; gap: 4px; }
.sleep-kaomoji { font-family: monospace; color: rgba(255,255,255,0.55); font-size: 0.85rem; }
.last-seen { font-size: 0.7rem; color: rgba(255,255,255,0.3); font-family: 'JetBrains Mono', monospace; }

/* === 移动端 === */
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
